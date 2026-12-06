# Hack2Skill Submission Helper — PromptWars × VoyageHack 4 Haldia

Submission portal: https://hack2skill.com/event/promptwars-x-voyagehack4haldia/dashboard/submissions/6b013299da0ea3d2a85f15a1

## Form Fields

### 1. Challenges *
Select the **Disaster Control-Room / AI Triage & Action Queue** problem statement in the dropdown:
> *"During floods, cyclones and other disasters, control rooms are flooded with raw citizen messages in Hindi, Bengali (romanized) and English… Build and deploy an AI-powered web app that turns these messages into a ranked, explainable and human-verifiable action queue for a control-room operator working under pressure."*

### 2. Public GitHub Repository Link *
```text
https://github.com/Shibam-coder/Promptwars
```
(All code, 52 automated tests, README, `vercel.json`, Dockerfile, Cloud Run deploy script & GitHub Actions workflows are merged to `main`.)

### 3. Deployed Link - (Cloud run URL) *
> **Field-label note:** Hack2Skill labels this field `(Cloud run URL)`, but its validation only requires an `https://` URL. A permanent **Vercel** production URL (`https://aapdasetu-....vercel.app`) works in this box; if a judge strictly checks for `*.run.app`, deploy Option B below in ~3 minutes and update the field.

**Option A — Vercel (serverless, `bom1` Mumbai, ~2 minutes):**
1. Open this pre-filled import link while logged in as `shibam-coder`:
   https://vercel.com/new/import?s=https://github.com/Shibam-coder/Promptwars&project-name=aapdasetu&env=DATA_DIR,GEMINI_API_KEY&envDefaults=%7B%22DATA_DIR%22%3A%22%2Ftmp%2Faapdasetu%22%7D
   (If Vercel asks to install its GitHub App, grant access to `Shibam-coder/Promptwars` — this also enables auto-deploy on every `git push` to `main`.)
2. Confirm **Framework Preset = Next.js**, **Root Directory = `./`** (leave Build/Output defaults).
3. Environment Variables:
   - `DATA_DIR` = `/tmp/aapdasetu` (**required** on Vercel's read-only filesystem; pre-filled by the link above).
   - `GEMINI_API_KEY` = *(optional)* paste your Gemini key (server-only encrypted env var) to enable live `gemini-2.5-flash`; leave blank to run the built-in deterministic fallback engine.
4. Click **Deploy** (~60–90s). Copy your production URL — `https://aapdasetu.vercel.app` (or `https://aapdasetu-<hash>-shibam-coder.vercel.app`, shown at the top of the Vercel project page under **Domains**) and paste it into the Hack2Skill form.
   - *If the URL asks you to log in to Vercel:* go to **Project → Settings → Deployment Protection** and turn **Vercel Authentication** OFF for Production so judges can open it publicly.

**Option B — Google Cloud Run (`*.run.app`, ~3 minutes in Cloud Shell):**
```bash
git clone https://github.com/Shibam-coder/Promptwars.git && cd Promptwars
export GCP_PROJECT_ID="your-gcp-project-id"
export GEMINI_API_KEY="your-gemini-api-key"   # optional; stored in Secret Manager only
./deploy-cloudrun.sh
```
Paste the printed `https://aapdasetu-...-as.a.run.app` URL into the form.

**Temporary sandbox preview (alive while this Arena session runs):** `https://3000-i03jexhh6g4gd2nooabzy.e2b.app`

### 4. LinkedIn Post *
Post the draft below on LinkedIn (attach 2–3 screenshots of the dashboard, Simulate Night, Verified Map & Trust panel), then paste the **public post URL** starting with `https://www.linkedin.com/posts/...` into the form.

---

## Ready-to-Post LinkedIn Draft

🚨🌊 Built **AapdaSetu (आपदासेतु / আপদাসেতু)** for **PromptWars × VoyageHack 4 Haldia** — an AI-powered, zero-hallucination disaster control-room triage & action queue for coastal West Bengal!

During cyclones and floods, control rooms drown in chaotic Hindi, Bengali (script + romanized) and English messages — code-mixed, full of typos and emojis, missing locations, duplicated across witnesses, plus pranks and spam. Operators lose critical minutes sorting them manually.

AapdaSetu turns that chaos into a ranked, explainable, human-verifiable queue:
✅ **Multilingual Gemini extraction** (single & bulk) with strict JSON-schema + Zod validation: language, location (null if unknown), people, injuries, resources, urgency, confidence & quoted evidence spans — with graceful deterministic fallback + circuit breaker if the AI API fails.
✅ **5-agent versioned pipeline** (Extractor → Prioritizer → Deduper → Planner → Auditor) where every decision is traceable (`agent@version`) on each card.
✅ **Zero-hallucination Auditor:** coordinates come ONLY from a curated WB gazetteer; unknown headcounts stay null; ungrounded claims are stripped, penalized & flagged.
✅ **Safe deduplication:** merges corroborating reports at the same grounded place (≤0.8 km, ≤90 min) — NEVER when location evidence is missing (0 unsafe merges across 2,188 adversarial pairs).
✅ **Human-in-the-loop:** Confirm / Edit / Reject on every card; map plots ONLY operator-verified locations; team & resource plans are suggestions only — NEVER auto-dispatched.
✅ **Security by default:** PII masking (phones, Aadhaar, emails, UPI, names) before storage/AI, prompt-injection blocking, XSS sanitization + nonce CSP (`strict-dynamic`), and zero API keys in client code or repo.
✅ **Bonus built in:** "Simulate Night" cyclone replay (18:00–02:00 IST), live Trust panel on 48 labelled reports (0.0% post-audit hallucination rate, 100% Critical recall in offline drill), English / हिन्दी / বাংলা UI, voice input, mobile-first accessible UI (0 axe WCAG violations) & 52 automated tests.

⚠️ Decision-support prototype — not a real emergency service. For real emergencies call 112 / 1070.

🔗 GitHub: https://github.com/Shibam-coder/Promptwars
🌐 Live Demo: [PASTE CLOUD RUN / LIVE URL HERE]

#PromptWars #VoyageHack4Haldia #Hack2Skill #GoogleGemini #GeminiAI #GoogleCloud #CloudRun #DisasterManagement #ResponsibleAI #AIforGood #NextJS #TypeScript #WestBengal #Haldia #BuildInPublic
