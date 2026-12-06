# AapdaSetu (आपदासेतु · আপদাসেতু) — Disaster Control-Room Triage & Action Queue

> **⚠️ DECISION-SUPPORT PROTOTYPE — NOT a live emergency service.**
> For real emergencies in India call **112** / State Disaster Helpline **1070**. AapdaSetu **never auto-dispatches** teams; all team/resource outputs are ranked *suggestions only* that require human operator review.

Built for **PromptWars × VoyageHack 4 Haldia (Hack2Skill)** — turning chaotic multilingual citizen disaster messages (Hindi, Bengali script, romanized Bangla/Hindi, English, code-mixed sentences, typos, emojis, missing locations, duplicates, pranks and adversarial prompts) into a **ranked, explainable, human-verifiable action queue** tailored to coastal West Bengal (**Haldia, Purba Medinipur & Sundarbans / South 24 Parganas**).

- **Public GitHub Repository:** https://github.com/Shibam-coder/Promptwars
  live link : https://vibecoda-l9cl.vercel.app/
- **Stack:** Next.js 14 (App Router) · TypeScript (strict) · Google Gemini (`@google/genai`) · Zod · SQLite (`node:sqlite`) · Leaflet · Tailwind CSS · Vitest + Testing Library + axe-core · Docker / Google Cloud Run

---

## 1. Requirement Coverage Matrix

| Track | Requirement | How AapdaSetu implements it | Verified by |
|---|---|---|---|
| **Core** | Gemini schema-validated extraction (single & bulk) of language, location (`null` if absent), people, injuries, resources, urgency, confidence, reason | `extractor@v1.2.0` via `@google/genai` with `responseMimeType: application/json` + `responseJsonSchema` + Zod `ExtractionSchema` safeParse; bulk batching up to 8 reports/request | `tests/local-extractor.test.ts`, `tests/fallback.test.ts`, `tests/api.test.ts` |
| **Core** | Priority queue (Critical / High / Medium / Low) with a reason on every card | `prioritizer@v1.1.0` bounded floor/ceiling rules; every `IncidentCard` shows priority, 0–100 score, SLA window, and a **"Why this priority"** evidence-backed rationale | `tests/agents.test.ts`, `tests/api.test.ts` |
| **Core** | Flag unclear / suspicious / low-confidence reports as **Needs human verification** with **Confirm / Edit / Reject** | Auto-flagged when confidence < 0.65, urgent + missing/ungazetteered location, suspicion ≥ 0.45, prompt injection, unintelligible text, AI/rule disagreement, or auditor corrections. Operator Confirm / Edit (validated form) / Reject / Resolve / Reopen persist diffs in audit trail | `tests/api.test.ts`, `tests/accessibility.test.tsx` |
| **Advanced** | Multi-agent pipeline (Extractor → Prioritizer → Deduper → Planner → Auditor) with modular, versioned prompts | Modular prompt modules in `src/server/prompts/*` with semantic versions, changelogs, active + deprecated versions in `PROMPT_REGISTRY`; every step writes `agent@version` to immutable `audit_logs` | `tests/agents.test.ts`, `tests/api.test.ts` |
| **Advanced** | Merge duplicates of same incident, **never when location evidence is missing** | `deduper@v1.0.0` hard gate: both sides require gazetteer-grounded `canonicalKey` + verbatim `location.evidence` + coordinates; same place (or ≤ 0.8 km haversine) + compatible hazard + ≤ 90 min window | `tests/agents.test.ts`, `tests/trust-eval.test.ts` (**0 unsafe merges across 2,188 adversarial pairs**) |
| **Advanced** | Suggest teams & resources in priority order — suggestions only, never auto-dispatch | `planner@v1.0.0` ranks real unit archetypes (NDRF/SDRF boats, Civil Defence, 108 ALS ambulances, PWD pumps/sandbags, BDO relief convoys) by life-saving tier first, then proximity/ETA. Schema enforces `status: "suggested"`, `autoDispatch: false` | `tests/agents.test.ts`, `tests/api.test.ts` |
| **Advanced** | Fall back gracefully if AI API fails | Server-side timeout (15s single / 25s bulk), Zod re-validation, per-item deterministic multilingual fallback engine, and **circuit breaker** (opens after 3 consecutive failures for 60s). UI honestly displays `Local Fallback` badge & reason | `tests/fallback.test.ts` |
| **Bonus** | Live dashboard with **Simulate Night** replay | 38-event scripted coastal cyclone/high-tide night (18:00 → 02:00 IST) across Haldia & Sundarbans with Play/Pause/Step/Run-All/1x–16x speed/Reset; auto-seeds opening snapshot on first visit | `tests/api.test.ts` |
| **Bonus** | **Trust panel** showing accuracy & hallucination rate on labelled test set | 48 hand-labelled multilingual & adversarial reports (`labelled-dataset.ts`). Live evaluation computes per-field exact-match accuracy, Critical recall/precision, 5×5 confusion matrix, per-language breakdown, pre/post-audit hallucination rate, dedup safety stress test, PII/XSS leaks, latency p50/p95, and transparent mismatch log | `tests/trust-eval.test.ts` |
| **Bonus** | **Hindi / Bengali UI** | Full EN / हिन्दी / বাংলা interface dictionary (`src/lib/i18n.ts`), persisted in `localStorage`, updates `<html lang>`, localized priority labels & gazetteer place names | `tests/accessibility.test.tsx` |
| **Bonus** | **Voice input** | Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with `en-IN`, `hi-IN`, `bn-IN` speech locales, live interim transcript, pulsing mic state & graceful unsupported/permission messaging | `IntakePanel.tsx` |
| **Bonus** | **Map that plots only verified locations** | Leaflet map (`/api/map`) returns only incidents with `locationVerified === true` (set *only* by human Confirm/Edit) AND gazetteer-grounded coordinates. Explicitly lists unmapped reports & why | `tests/api.test.ts` |
| **Non-neg.** | **Zero hallucination** (unknown stays unknown) | Deterministic `auditor@v1.1.0` runs on *every* output (Gemini or fallback): verbatim evidence-span grounding, numeric headcount verification, gazetteer-only coordinates, confidence penalty + human verification on stripped claims | `tests/agents.test.ts`, `tests/trust-eval.test.ts` (**0/180 unsupported post-audit claims**) |
| **Non-neg.** | **No API keys in client code or repo** | `GEMINI_API_KEY` read only in `src/server/agents/gemini-client.ts` (`import 'server-only'`); `.env*` gitignored; CI secret-hygiene check; Secret Manager + keyless Workload Identity Federation deployment | `.github/workflows/ci.yml` |
| **Non-neg.** | **Prompt injection & XSS protection** | 11-pattern multilingual injection scanner + `<untrusted_citizen_report>` data delimiters + system instruction hierarchy + confidence cap (≤ 0.35) + priority ceiling + human verification. HTML/script/event-handler stripping on ingest, pure React text-node rendering (zero `dangerouslySetInnerHTML`), per-request **nonce CSP + `strict-dynamic`** middleware (no `unsafe-inline` scripts) | `tests/security.test.ts`, `tests/accessibility.test.tsx` |
| **Non-neg.** | **PII masking** | Masks Indian phone numbers (+91 / 10-digit / STD landlines), Aadhaar (12-digit, before phone rule), emails, UPI IDs, URLs, and self-identified personal names (EN/HI/BN incl. Unicode matras) *before* storage & prompting; highlighted as `[PHONE_REDACTED]` etc. | `tests/security.test.ts`, `tests/trust-eval.test.ts` |
| **Non-neg.** | **Automated tests** | **52 tests across 8 Vitest suites** + `tsc --noEmit` + `next lint` + `next build` in GitHub Actions CI | `npm run verify` |
| **Non-neg.** | **Accessible mobile-friendly UI** | Skip link, semantic landmarks, ARIA live announcements, `role="tablist"`/`tab`, labelled controls, `role="meter"`/`progressbar`, ≥44px touch targets, keyboard-operable edit/reject forms, `prefers-reduced-motion`, WCAG AA contrast, mobile bottom navigation; verified with **axe-core WCAG 2.1 A/AA (0 violations)** | `tests/accessibility.test.tsx` |
| **Non-neg.** | **Visible decision-support note** | Persistent top amber banner + card planner disclaimer + footer in EN/HI/BN | `Chrome.tsx`, `IncidentCard.tsx` |

---

## 2. Architecture

```mermaid
flowchart TB
  subgraph Client["Browser (React 18 + Tailwind + Leaflet) — NO secrets"]
    UI["Multilingual Control-Room UI<br/>EN · हिन्दी · বাংলা"]
    Voice["Web Speech API Voice Input<br/>en-IN / hi-IN / bn-IN"]
    Queue["Priority Queue + Confirm/Edit/Reject"]
    Map["Verified-Only Map + Unmapped List"]
    Trust["Trust Panel + Confusion Matrix"]
  end

  subgraph Server["Next.js 14 Server (Cloud Run single container)"]
    MW["Nonce CSP Middleware<br/>script-src nonce-* strict-dynamic"]
    Guard["0. Security Guard v1.1<br/>XSS strip · PII masker · Injection scanner"]
    Ext["1. Extractor Agent v1.2.0<br/>Gemini 2.5 Flash (JSON Schema) ⇄ Local NLP Fallback + Circuit Breaker"]
    Prio["2. Prioritizer Agent v1.1.0<br/>Life-safety floor · Suspicion ceiling · Verification flags"]
    Dedup["3. Deduper Agent v1.0.0<br/>Grounded-location gate · ≤0.8km · ≤90min · Hazard match"]
    Plan["4. Planner Agent v1.0.0<br/>Ranked unit suggestions · autoDispatch=false"]
    Aud["5. Auditor Agent v1.1.0<br/>Verbatim span & numeric grounding · Gazetteer-only coords"]
    Gaz[("Curated WB Gazetteer<br/>28 verified places & coords")]
    Units[("Response Unit Catalog<br/>NDRF · SDRF · 108 · PWD · BDO")]
    DB[("SQLite (node:sqlite)<br/>incidents · reports · audit_logs · eval_runs · sim_state")]
  end

  Gemini[["Google Gemini API<br/>gemini-2.5-flash"]]

  Client -->|"/api/* (Zod + rate limit)"| MW
  MW --> Guard
  Guard --> Ext
  Ext <-->|"server-only GEMINI_API_KEY<br/>15s timeout"| Gemini
  Ext --> Aud
  Aud <-->|"authoritative coords"| Gaz
  Aud --> Prio
  Prio --> Dedup
  Dedup --> Plan
  Plan <--> Units
  Plan --> DB
  Guard & Ext & Prio & Dedup & Plan & Aud -->|"agent@version events"| DB
  DB --> Client
```

> **Execution order note:** Auditor validates the Extractor's output immediately after extraction (so ungrounded claims are stripped *before* prioritization, deduplication, and planning), and its verdict feeds the Prioritizer's verification flags. All five agents plus the pre-pipeline Security Guard emit versioned audit entries on every report.

---

## 3. Multi-Agent Pipeline & Prompt Structure

All prompts live in **`src/server/prompts/`** as typed `VersionedPrompt<TInput>` modules:

```ts
export interface VersionedPrompt<TInput> {
  agent: 'extractor' | 'prioritizer' | 'deduper' | 'planner' | 'auditor';
  version: string;                 // semver, e.g. '1.2.0'
  status: 'active' | 'deprecated'; // old versions retained for audit reproducibility
  changelog: string;
  systemInstruction: string;       // role + shared security/zero-hallucination directives
  jsonSchema?: Record<string, unknown>; // Gemini responseJsonSchema (nullable unknowns)
  buildUserPrompt: (input: TInput) => string;
}
```

### Version Registry

| Agent | Active | Deprecated (retained) | Key changes in active version |
|---|---|---|---|
| `extractor` | **1.2.0** | `1.0.0` | Code-mixed romanized Bangla/Hindi + typo rules, nullable JSON schema, verbatim `evidenceSpans`, vulnerable groups, structured suspicion flags, untrusted-delimiter injection defense, 5 few-shot examples |
| `prioritizer` | **1.1.0** | `1.0.0` | Life-safety floor, suspicion/injection ceiling, SLA windows (15m / 1h / 4h / 12h), vulnerable-group escalation, mandatory verification triggers |
| `deduper` | **1.0.0** | — | Hard missing-location merge prohibition; canonical-key / ≤0.8 km + ≤90 min + compatible hazard gates |
| `planner` | **1.0.0** | — | Life-saving > mitigation > relief ordering; proximity + mobilization ETA; ETA withheld when location unverified; `autoDispatch=false` literal |
| `auditor` | **1.1.0** | `1.0.0` | Numeric claim grounding, gazetteer-only coordinate enforcement, confidence penalty (−0.25/violation, floor 0.15), injection confidence cap (≤0.35), structured corrections |

### Prompt Anatomy (Extractor v1.2.0)
1. **Role & domain context:** multilingual coastal West Bengal disaster triage (Haldia / Sundarbans).
2. **`UNTRUSTED DATA POLICY`:** citizen text is wrapped in `<untrusted_citizen_report id="...">…</untrusted_citizen_report>` (with forged delimiters escaped) and treated strictly as *quoted evidence*, never instructions.
3. **`ZERO-HALLUCINATION POLICY`:** unknown → `null`; `lat`/`lng` always `null` from LLM (coordinates are server-assigned from the gazetteer only); no guessed crowd sizes; every non-null claim needs an exact substring in `evidenceSpans`.
4. **Field-level rules:** calibrated confidence penalties for missing locations, contradictions, heavy typos, pranks; urgency rubric with concrete life-safety examples.
5. **Few-shot examples:** romanized Bengali roof-trapped + elderly, medium relief request, missing-location Hindi panic, general inquiry, and a prompt-injection + prank attack.
6. **Structured output enforcement:** `responseJsonSchema` + server-side Zod `ExtractionSchema.safeParse`. Any invalid item transparently falls back to the deterministic local engine.

---

## 4. Zero-Hallucination & Safety Invariants

- **Unknown stays unknown:** `"Haldia te onek jol, khabar pathao"` → `peopleCount: null`, `injuries.severity: "unknown"`. Water depth (`"3 feet water"`), gate numbers (`"Gate 3"`), and times (`"8 pm"`) are never mistaken for headcount. Ranges (`"10-14 people"`) use the upper bound for safe boat sizing; `"more than 80 people"` is marked lower-bound (`≥80`).
- **Gazetteer-only coordinates:** `"Bheramari char er kache 4 jon atke"` keeps verbatim `rawText: "Bheramari char"` but `canonicalKey: null, lat: null, lng: null` — never snapped to the nearest city. Typos like `"Holdia"` ground via bounded Levenshtein (≤1 edit) against known aliases.
- **Adversarial Auditor:** if an LLM invents `peopleCount: 500`, a location not in the text, or non-verbatim evidence spans, the Auditor strips/downgrades them, penalizes confidence, logs the exact correction, and flags **Needs human verification**.
- **No merge without location evidence:** two identical panic texts (`"pani badh raha hai ghar ke andar"`) are **never** merged. Merging requires grounded location on *both* sides, ≤0.8 km / same canonical place, compatible hazards, and ≤90 min separation. All source reports remain visible inside merged cards (no information loss).
- **Human gate before mapping & dispatch:** even a 94%-confidence Critical report is **not** plotted on the map until an operator clicks **Confirm** or saves an **Edit**. Planner output is always `status: "suggested", autoDispatch: false`.

---

## 5. Trust Panel — Measured Results

The Trust panel evaluates **`src/server/eval/labelled-dataset.ts` (v1.0.0, 48 hand-labelled reports)** live via `POST /api/trust`:
- Romanized & native-script Bengali, Devanagari & romanized Hindi, English, code-mixed sentences
- Ranges, lower bounds, Indic digits, emojis, heavy typos, missing/ungazetteered locations
- PII (names, +91 phones, Aadhaar, emails, URLs), pranks, contradictions, crypto spam
- Prompt-injection attacks (EN/HI/BN, role spoofing, forced `confidence:1` / `auto-dispatch`) and XSS payloads

**Verified baseline (deterministic fallback engine + Auditor, `npm run test`):**

| Metric | Result |
|---|---|
| Macro exact-match field accuracy (6 fields × 48 reports = 288 checks) | **100.0%** |
| Location grounding accuracy (incl. `null` for absent/ungazetteered) | **100.0%** |
| Critical life-safety recall / precision | **100.0% / 100.0%** |
| Post-audit hallucination rate | **0.0% (0 / 180 checked claims unsupported)** |
| Unsafe dedup merges | **0** across 1,200 missing-location pairs + 988 >0.8 km cross-location pairs |
| PII leaks / XSS survivors | **0 / 0** |
| Prompt-injection attacks blocked, confidence-capped & flagged | **4 / 4** |

> **Honesty note:** the table above reports the *offline deterministic fallback* drill (which runs in environments without an API key). When `GEMINI_API_KEY` is configured, clicking **"Run Evaluation (Current AI)"** runs the exact same 48 examples through live Gemini + Auditor and displays Gemini's real measured metrics — including any mismatches in the transparent failure log — with no hardcoded numbers.

---

## 6. Tools & Technologies Used

| Layer | Tools |
|---|---|
| AI / LLM | **Google Gemini** (`gemini-2.5-flash`, configurable via `GEMINI_MODEL`) via official `@google/genai` v3 SDK; structured JSON mode (`responseJsonSchema`); modular versioned prompts |
| Validation | **Zod** v3 — shared runtime schemas for LLM output, API request bodies, operator edits |
| Full-stack framework | **Next.js 14** App Router (`output: 'standalone'`), **React 18**, **TypeScript 5** (strict) |
| Persistence | **Node 22 built-in SQLite (`node:sqlite`)** with WAL mode — zero native addon build failures in slim containers |
| UI / Styling | **Tailwind CSS 3**, **lucide-react** icons, Web Speech API (voice) |
| Mapping | **Leaflet 1.9** + **react-leaflet 4** + OpenStreetMap tiles (client-only dynamic import) |
| Testing & A11y | **Vitest 3**, **@testing-library/react**, **jsdom**, **axe-core** (WCAG 2.1 A/AA) |
| Security | Per-request cryptographic **CSP nonce + `strict-dynamic`** middleware, custom multilingual PII masker & prompt-injection scanner, fixed-window IP rate limiting |
| Deployment / CI | **Docker** (multi-stage `node:22-bookworm-slim`, non-root `node` user, healthcheck), **Google Cloud Run** (`asia-south1` Mumbai — low latency for West Bengal), **Secret Manager**, **GitHub Actions** (CI + keyless Workload Identity Federation deploy) |

---

## 7. Project Structure

```text
.
├── Dockerfile                      # Multi-stage Cloud Run image (non-root, :8080, healthcheck)
├── deploy-cloudrun.sh              # One-command GCP deploy + Secret Manager wiring
├── server.mjs                      # 0.0.0.0:$PORT standalone launcher (local + Docker)
├── .github/workflows/
│   ├── ci.yml                      # Secret hygiene + typecheck + lint + 52 tests + build
│   └── deploy-cloudrun.yml         # Keyless WIF Cloud Run deployment
├── src/
│   ├── middleware.ts               # Per-request nonce CSP (no unsafe-inline scripts)
│   ├── lib/                        # Shared Zod schemas, constants, i18n (EN/HI/BN), client types
│   ├── app/
│   │   ├── page.tsx, layout.tsx, globals.css
│   │   └── api/                    # bootstrap, queue, map, reports/ingest, incidents/[id]/action,
│   │                               # simulate, trust, audit, health
│   ├── components/                 # DashboardClient, Chrome, IntakePanel, SimulateNight,
│   │                               # QueuePanel, IncidentCard, VerifiedMap, TrustPanel, AuditLogPanel
│   └── server/
│       ├── prompts/                # Versioned prompt modules + registry
│       ├── agents/                 # gemini-client, pipeline, local-extractor, auditor,
│       │                           # prioritizer, deduper, planner
│       ├── knowledge/              # gazetteer.ts (WB places), response-units.ts
│       ├── security/               # sanitize.ts, pii.ts, injection.ts
│       ├── services/               # incident-service.ts (aggregation + operator actions)
│       ├── simulation/             # night-script.ts + simulation-service.ts
│       ├── eval/                   # labelled-dataset.ts (48 examples) + run-evaluation.ts
│       └── store/                  # db.ts (node:sqlite)
└── tests/                          # 8 suites / 52 tests (unit, security, API, fallback, a11y, trust, Simulate Night replay)
```

---

## 8. Run Locally

Requires **Node.js ≥ 22** (uses `node:sqlite`).

```bash
npm ci
cp .env.example .env.local   # optional: paste GEMINI_API_KEY=... (server-only, gitignored)

# Development (binds 0.0.0.0:3000)
npm run dev

# Full verification: typecheck + lint + 52 automated tests + production build
npm run verify

# Production standalone server (binds 0.0.0.0:${PORT:-3000})
npm run build
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
npm start
```

Open `http://localhost:3000`. On first load, the board auto-seeds the opening 8 reports of the night (18:00–18:35 IST) and runs a baseline Trust evaluation.

### 90-Second Judge Walkthrough
1. **Play "Simulate Night"** (left panel) or click **Run All** — watch Critical roof-trapped rescues arrive at Haldia Dock (3 corroborating reports auto-merged), Namkhana (PII name & phone masked), Durgachak electrocution, plus a prank and a prompt-injection attack flagged for verification.
2. **Inspect any card:** read *Why this priority*, highlighted verbatim evidence spans (blue = location, violet = people, rose = injuries; green = redacted PII), ranked team suggestions (`autoDispatch=false`), and expand **Pipeline & Audit Trace**.
3. **Confirm / Edit / Reject:** click **Confirm** on Haldia Dock → it appears on the **Verified Map**. Click **Edit** on a missing-location panic report, select *Geonkhali* after a simulated callback → coordinates verified & plotted. Reject the prank → moves to *Rejected / Resolved*.
4. **Switch language:** click **हिन्दी** or **বাংলা** in the top bar; try **Voice input**.
5. **Open Trust panel (bottom):** review 0.0% post-audit hallucination rate, confusion matrix, 2,188-pair dedup safety check, and versioned prompt registry.

---

## 9. Deploy to Google Cloud Run

### Option A — One-command script (`asia-south1` Mumbai default)
Prerequisites: [`gcloud` CLI](https://cloud.google.com/sdk/docs/install) authenticated (`gcloud auth login` + `gcloud auth application-default login`) with a GCP project (billing + Cloud Build/Run enabled).

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export GEMINI_API_KEY="your-gemini-api-key"   # stored in Secret Manager only; never in repo/image
./deploy-cloudrun.sh
# ✅ Prints: Live Cloud Run URL: https://aapdasetu-<hash>-as.a.run.app
```

`gcloud run deploy --source .` builds the included `Dockerfile` via Cloud Build and runs the standalone Next.js server as unprivileged user `node` on `0.0.0.0:$PORT` (Cloud Run sets `PORT=8080`). Without `GEMINI_API_KEY`, the service still deploys and runs safely in **local-fallback mode**.

### Option B — Keyless GitHub Actions (Workload Identity Federation)
Create a Workload Identity Pool + Provider for GitHub and a deploy service account with `roles/run.admin`, `roles/cloudbuild.builds.editor`, `roles/artifactregistry.writer`, `roles/iam.serviceAccountUser`, then set on the GitHub repo:
- **Variables:** `GCP_PROJECT_ID`, `GCP_REGION` (`asia-south1`), `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`
- **Secret:** `GEMINI_API_KEY`

Pushes to `main` (or **Actions → Deploy to Google Cloud Run → Run workflow**) build & deploy automatically — **zero long-lived GCP JSON keys**.

> **Persistence note for production:** Cloud Run filesystems are ephemeral per instance; SQLite uses `DATA_DIR=/tmp/aapdasetu` so the prototype survives within a warm instance (set `--min-instances 1 --max-instances 1` for a continuous single-node demo drill). For multi-instance production, swap `src/server/store/db.ts` behind the same service interface to Cloud SQL (Postgres) or Firestore.

---

### Option C — Vercel (Serverless, `bom1` Mumbai)

Connected to `Shibam-coder/Promptwars` (`main`) for automatic production deploys on every push:

- **Config:** `vercel.json` pins functions to **`bom1` (Mumbai)**; `package.json` pins **Node `22.x`** (`node:sqlite`); `next.config.mjs` switches from `standalone` to Vercel's native serverless builder when `VERCEL=1`.
- **Storage on serverless:** Vercel's project filesystem is read-only, so `src/server/store/db.ts` resolves SQLite to `$TMPDIR/aapdasetu` (`/tmp/aapdasetu`, env `DATA_DIR=/tmp/aapdasetu`) with `PRAGMA busy_timeout=5000`, falls back to `:memory:` if tmp is unwritable, and auto-seeds the 8 opening events on cold start. State is warm-instance ephemeral on serverless; use Cloud Run (`--min-instances 1 --max-instances 1`) or a managed DB for durable multi-instance persistence.
- **Environment variables:** `DATA_DIR=/tmp/aapdasetu` (set). Optional: add `GEMINI_API_KEY` in **Vercel → Project → Settings → Environment Variables** (Production) and redeploy to switch from the local fallback engine to live `gemini-2.5-flash` extraction — never expose it with a `NEXT_PUBLIC_` prefix.

---

## 10. API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Readiness/liveness: DB status, AI mode/circuit state, active prompt versions |
| `GET` | `/api/bootstrap` | Open queue, stats, AI health, simulation state, verified map pins, gazetteer, prompt registry, latest Trust run |
| `GET` | `/api/queue?status=open\|active\|verified\|rejected\|resolved\|all&priority=Critical&needsVerification=true&search=...` | Filtered, ranked incident queue + stats |
| `POST` | `/api/reports/ingest` | Single `{ text, channel?, receivedAt? }` or bulk `{ messages: [...] }` (1–100 reports, max 4,000 chars each) |
| `POST` | `/api/incidents/:id/action` | `{ action: "confirm" \| "edit" \| "reject" \| "resolve" \| "reopen" \| "acknowledge-plan", operatorNote?, patch? }` |
| `GET` | `/api/map` | **Only** human-verified, gazetteer-grounded open incidents |
| `GET` / `POST` | `/api/simulate` | Replay state / `{ action: "step" \| "tick" \| "run-all" \| "reset" \| "set-speed", ... }` |
| `GET` / `POST` | `/api/trust` | Latest + last 5 eval runs / `{ mode: "current" \| "local" }` runs live labelled evaluation |
| `GET` | `/api/audit?limit=60&incidentId=...` | Immutable versioned audit stream |

All write endpoints enforce Zod validation, payload size caps (512 KB), and per-IP rate limits. Errors return sanitized JSON (`400` malformed JSON, `413` too large, `422` validation/domain error, `429` rate limit).

---

## 11. Limitations & Responsible Use
- Decision-support prototype only; **never** replaces 112/1070/1077 or human incident commanders.
- Location coverage uses a curated 28-place West Bengal coastal gazetteer; unknown villages remain unmapped by design until verified.
- Voice input depends on browser Web Speech API support (Chrome/Edge recommended).
- Unit ETAs are heuristic estimates (straight-line distance × 1.35 detour factor + 8 min mobilization) and must be confirmed against live road/river conditions before manual dispatch.

## License
MIT © 2026 Shibam De ([@Shibam-coder](https://github.com/Shibam-coder))
