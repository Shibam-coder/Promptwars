// Production launcher for local runs & Google Cloud Run.
// Loads .env.local / .env (server-only) without overriding real environment variables,
// binds 0.0.0.0 so container / preview proxies can reach the server, and boots the
// Next.js standalone server produced by `next build` (works whether cwd is the repo root
// or the Docker image root where standalone files are copied directly to /app).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

for (const envFile of ['.env', '.env.local']) {
  const full = path.join(root, envFile);
  if (!existsSync(full)) continue;
  const lines = readFileSync(full, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

process.env.HOSTNAME = process.env.HOSTNAME || '0.0.0.0';
process.env.PORT = process.env.PORT || '3000';
process.env.NODE_ENV = 'production';

const candidates = [
  path.join(root, '.next', 'standalone', 'server.js'), // local repo after `npm run build`
  path.join(root, 'server.js'), // Docker runner image (/app/server.js)
];

const standaloneServer = candidates.find(
  (p) => existsSync(p) && existsSync(path.join(path.dirname(p), '.next', 'BUILD_ID')),
);

if (standaloneServer) {
  process.chdir(path.dirname(standaloneServer));
  await import(pathToFileURL(standaloneServer).href);
} else {
  const { default: next } = await import('next');
  const { createServer } = await import('node:http');
  const app = next({ dev: false, dir: root, hostname: process.env.HOSTNAME, port: Number(process.env.PORT) });
  const handle = app.getRequestHandler();
  await app.prepare();
  createServer((req, res) => handle(req, res)).listen(Number(process.env.PORT), process.env.HOSTNAME, () => {
    console.log(`AapdaSetu listening on http://${process.env.HOSTNAME}:${process.env.PORT}`);
  });
}
