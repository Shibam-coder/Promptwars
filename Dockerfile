# syntax=docker/dockerfile:1
# AapdaSetu — production image for Google Cloud Run (single container: Next.js server + API + SQLite)

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build-time has no secrets; Gemini key is injected ONLY at runtime via Secret Manager.
RUN npm run build \
  && cp -r .next/static .next/standalone/.next/static \
  && cp -r public .next/standalone/public \
  && npm prune --omit=dev

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/tmp/aapdasetu

# Copy standalone server output (includes minimal node_modules)
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/server.mjs /app/package.json ./

# Run as unprivileged user (node uid=1000 exists in official image)
USER node
RUN mkdir -p /tmp/aapdasetu

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

# server.mjs binds 0.0.0.0:$PORT and boots .next/standalone/server.js
CMD ["node", "server.mjs"]
