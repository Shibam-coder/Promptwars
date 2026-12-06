import 'server-only';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AuditEntry, DashboardStats, Incident, PriorityLevel, Report } from '@/lib/schema';

const globalStore = globalThis as unknown as {
  __aapdaDbs?: Map<string, DatabaseSync>;
};
const dbCache = (globalStore.__aapdaDbs ??= new Map<string, DatabaseSync>());

function resolveDbPath(): string {
  // Serverless platforms (Vercel) mount the project directory read-only; only /tmp is writable.
  // On cold start each instance re-seeds opening demo events; use Cloud Run + mounted volume /
  // managed SQL for cross-instance durable production persistence.
  const configured = process.env.DATA_DIR?.trim();
  if (configured === ':memory:') return ':memory:';
  const tmpDir = path.join(os.tmpdir(), 'aapdasetu');
  const candidates = configured
    ? [configured, tmpDir]
    : process.env.VERCEL
      ? [tmpDir]
      : ['./.data', tmpDir];

  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true });
      return path.join(dir, 'aapdasetu.db');
    } catch {
      // Read-only or unwritable path — try next candidate, then in-memory SQLite.
    }
  }
  return ':memory:';
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  const existing = dbCache.get(dbPath);
  if (existing) return existing;

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      score INTEGER NOT NULL,
      needs_verification INTEGER NOT NULL,
      location_key TEXT,
      location_verified INTEGER NOT NULL,
      event_time_ms INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status, score DESC);
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      event_time_ms INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL,
      incident_id TEXT,
      report_id TEXT,
      timestamp TEXT NOT NULL,
      agent TEXT NOT NULL,
      version TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      model TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_incident ON audit_logs(incident_id, seq DESC);
    CREATE TABLE IF NOT EXISTS eval_runs (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sim_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      cursor INTEGER NOT NULL DEFAULT 0,
      speed INTEGER NOT NULL DEFAULT 4,
      updated_at TEXT NOT NULL
    );
    INSERT OR IGNORE INTO sim_state (id, cursor, speed, updated_at)
    VALUES (1, 0, 4, '2026-12-06T00:00:00.000Z');
  `);
  dbCache.set(dbPath, db);
  return db;
}

export interface QueueFilters {
  status?: 'active' | 'verified' | 'rejected' | 'resolved' | 'open' | 'all';
  priority?: PriorityLevel | 'all';
  needsVerification?: boolean;
  search?: string;
}

export function upsertIncident(incident: Incident): void {
  const db = getDb();
  const eventTimeMs = Date.parse(incident.simulatedAt ?? incident.lastReportAt);
  db.prepare(
    `INSERT INTO incidents (id, status, priority, score, needs_verification, location_key, location_verified, event_time_ms, updated_at, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       status = excluded.status,
       priority = excluded.priority,
       score = excluded.score,
       needs_verification = excluded.needs_verification,
       location_key = excluded.location_key,
       location_verified = excluded.location_verified,
       event_time_ms = excluded.event_time_ms,
       updated_at = excluded.updated_at,
       data = excluded.data`,
  ).run(
    incident.id,
    incident.status,
    incident.priority,
    incident.score,
    incident.needsHumanVerification ? 1 : 0,
    incident.location.canonicalKey,
    incident.locationVerified ? 1 : 0,
    Number.isFinite(eventTimeMs) ? eventTimeMs : Date.now(),
    incident.updatedAt,
    JSON.stringify(incident),
  );

  const insertReport = db.prepare(
    `INSERT INTO reports (id, incident_id, event_time_ms, data) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET incident_id = excluded.incident_id, data = excluded.data`,
  );
  for (const rep of incident.reports) {
    const t = Date.parse(rep.simulatedAt ?? rep.receivedAt);
    insertReport.run(rep.id, incident.id, Number.isFinite(t) ? t : Date.now(), JSON.stringify(rep));
  }
}

function parseIncidentRow(row: unknown): Incident {
  return JSON.parse((row as { data: string }).data) as Incident;
}

export function getIncidentById(id: string): Incident | null {
  const row = getDb().prepare('SELECT data FROM incidents WHERE id = ?').get(id);
  return row ? parseIncidentRow(row) : null;
}

export function listIncidents(filters: QueueFilters = {}): Incident[] {
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  const status = filters.status ?? 'open';
  if (status === 'open') {
    clauses.push("status IN ('active', 'verified')");
  } else if (status !== 'all') {
    clauses.push('status = ?');
    params.push(status);
  }

  if (filters.priority && filters.priority !== 'all') {
    clauses.push('priority = ?');
    params.push(filters.priority);
  }

  if (filters.needsVerification !== undefined) {
    clauses.push('needs_verification = ?');
    params.push(filters.needsVerification ? 1 : 0);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = getDb()
    .prepare(`SELECT data FROM incidents ${where} ORDER BY score DESC, event_time_ms ASC`)
    .all(...params);

  let incidents = rows.map(parseIncidentRow);
  if (filters.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    incidents = incidents.filter(
      (inc) =>
        inc.title.toLowerCase().includes(q) ||
        inc.reason.toLowerCase().includes(q) ||
        (inc.location.normalizedName ?? '').toLowerCase().includes(q) ||
        inc.reports.some((r) => r.maskedText.toLowerCase().includes(q)),
    );
  }
  return incidents;
}

export function appendAuditEntries(entries: AuditEntry[], incidentId: string | null, reportId: string | null = null): void {
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO audit_logs (id, incident_id, report_id, timestamp, agent, version, action, details, model)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const e of entries) {
    stmt.run(e.id, incidentId, reportId, e.timestamp, e.agent, e.version, e.action, e.details, e.model);
  }
}

export function listAuditLogs(limit = 60, incidentId?: string): Array<AuditEntry & { incidentId: string | null; reportId: string | null }> {
  const safeLimit = Math.max(1, Math.min(200, limit));
  const rows = incidentId
    ? getDb()
        .prepare('SELECT * FROM audit_logs WHERE incident_id = ? ORDER BY seq DESC LIMIT ?')
        .all(incidentId, safeLimit)
    : getDb().prepare('SELECT * FROM audit_logs ORDER BY seq DESC LIMIT ?').all(safeLimit);

  return (rows as any[]).map((r) => ({
    id: r.id,
    incidentId: r.incident_id,
    reportId: r.report_id,
    timestamp: r.timestamp,
    agent: r.agent,
    version: r.version,
    action: r.action,
    details: r.details,
    model: r.model,
    durationMs: null,
  }));
}

export function computeStats(): DashboardStats {
  const all = listIncidents({ status: 'all' });
  const byPriority: Record<PriorityLevel, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  let active = 0;
  let verified = 0;
  let rejected = 0;
  let needsVerification = 0;
  let mappedVerified = 0;
  let unmappedActive = 0;
  let totalReports = 0;
  let duplicatesMerged = 0;
  let piiMasked = 0;
  let hallucinationsCaught = 0;
  let promptInjectionsBlocked = 0;

  for (const inc of all) {
    promptInjectionsBlocked += inc.reports.filter((r) => r.security.injectionDetected).length;
    totalReports += inc.reportCount;
    duplicatesMerged += Math.max(0, inc.reportCount - 1);
    piiMasked += inc.piiMaskedCount;
    hallucinationsCaught += inc.hallucinationsCaught;
    if (inc.status === 'rejected') rejected += 1;
    if (inc.status === 'active' || inc.status === 'verified') {
      active += 1;
      byPriority[inc.priority] += 1;
      if (inc.status === 'verified') verified += 1;
      if (inc.needsHumanVerification) needsVerification += 1;
      if (inc.locationVerified && inc.location.lat !== null) mappedVerified += 1;
      else unmappedActive += 1;
    }
  }

  return {
    total: all.length,
    active,
    verified,
    rejected,
    needsVerification,
    byPriority,
    mappedVerified,
    unmappedActive,
    totalReports,
    duplicatesMerged,
    piiMasked,
    hallucinationsCaught,
    promptInjectionsBlocked,
  };
}

export function listVerifiedMapIncidents(): Incident[] {
  return listIncidents({ status: 'open' }).filter(
    (inc) => inc.locationVerified && inc.location.lat !== null && inc.location.lng !== null,
  );
}

export function resetAllData(): void {
  const db = getDb();
  db.exec('DELETE FROM reports; DELETE FROM audit_logs; DELETE FROM incidents; DELETE FROM eval_runs;');
  db.prepare('UPDATE sim_state SET cursor = 0, updated_at = ? WHERE id = 1').run(new Date().toISOString());
}

export function saveEvalRun(id: string, data: unknown): void {
  getDb()
    .prepare('INSERT INTO eval_runs (id, created_at, data) VALUES (?, ?, ?)')
    .run(id, new Date().toISOString(), JSON.stringify(data));
}

export function getLatestEvalRun<T>(): T | null {
  const row = getDb().prepare('SELECT data FROM eval_runs ORDER BY created_at DESC, rowid DESC LIMIT 1').get() as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as T) : null;
}

export function listEvalRuns<T>(limit = 5): T[] {
  const rows = getDb()
    .prepare('SELECT data FROM eval_runs ORDER BY created_at DESC, rowid DESC LIMIT ?')
    .all(limit) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as T);
}

export function getSimCursor(): { cursor: number; speed: number } {
  const row = getDb().prepare('SELECT cursor, speed FROM sim_state WHERE id = 1').get() as { cursor: number; speed: number };
  return { cursor: row.cursor, speed: row.speed };
}

export function setSimCursor(cursor: number, speed?: number): void {
  if (speed !== undefined) {
    getDb()
      .prepare('UPDATE sim_state SET cursor = ?, speed = ?, updated_at = ? WHERE id = 1')
      .run(cursor, speed, new Date().toISOString());
  } else {
    getDb()
      .prepare('UPDATE sim_state SET cursor = ?, updated_at = ? WHERE id = 1')
      .run(cursor, new Date().toISOString());
  }
}

export function countReports(): number {
  const r = getDb().prepare('SELECT COUNT(*) AS c FROM reports').get() as { c: number };
  return Number(r.c);
}

export type { Report };

export function closeAllDatabases(): void {
  for (const db of dbCache.values()) {
    try {
      db.close();
    } catch {
      // Already closed
    }
  }
  dbCache.clear();
}
