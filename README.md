<div align="center">

<h1>DawaiSaathi</h1>

<p><strong>A mother-tongue voice companion that calls your parent the way family would —<br />and quietly tells you, in English, what actually happened.</strong></p>

<p>
  <img src="https://img.shields.io/badge/Sarvam_Year--End_Hackathon-2026-1D4B3C?style=flat-square" alt="Sarvam Year-End Hackathon 2026" />
  <img src="https://img.shields.io/badge/Indian_Languages-10-B4842F?style=flat-square" alt="10 Indian Languages" />
  <img src="https://img.shields.io/badge/Sarvam_Products-9-1D4B3C?style=flat-square" alt="9 Sarvam AI Products" />
  <img src="https://img.shields.io/badge/Safety_Fuzzer-10%2C000%2F10%2C000_PASS-2E7D5F?style=flat-square" alt="10,000 of 10,000 Safety Fuzzer Pass" />
  <img src="https://img.shields.io/badge/Eval_50-100%25_Red--Flag_Recall-2E7D5F?style=flat-square" alt="100% Red-Flag Recall" />
</p>

<p>
  <a href="#the-two-minutes-that-change-everything">The Story</a> ·
  <a href="#demo-video">Demo Video</a> ·
  <a href="#inside-the-product">Screenshots</a> ·
  <a href="#a-real-two-minute-call">A Real Call</a> ·
  <a href="#why-the-safety-math-stays-out-of-the-llm">Safety Engine</a> ·
  <a href="#run-it-locally">Run Locally</a> ·
  <a href="#honest-limits">Honest Limits</a>
</p>

</div>

---

## Demo video

<p align="center">
  <a href="brag-output/brag.mp4">
    <img src="brag-output/brag.jpg" alt="DawaiSaathi 86-second demo film poster — live split view sync between Kamla Devi's phone and Aarav's English dashboard" width="100%" />
  </a>
  <br />
  <sub><strong>Watch the 86-second product film</strong> — <a href="brag-output/brag.mp4"><code>brag-output/brag.mp4</code></a> · 1920×1080 @ 30 fps · voiced by real Sarvam <code>bulbul:v4-flash</code> (English narrator + Hindi <em>DawaiSaathi Didi</em>) over a custom D-major ambient acoustic score.</sub>
</p>

---

## The two minutes that change everything

> **7:30 am, Guwahati.** Kamla Devi, 68, takes her thyroid tablet with warm water. She shuffles into the kitchen and ten minutes later pours her morning *kadak chai*. Nothing about it feels like a mistake. Her doctor wrote `1-0-0 AC` — wait 45 to 60 minutes. Nobody called to remind her.
>
> **9:00 am, Bengaluru.** Her son Aarav is 2,600 kilometres away, muted in a morning standup. Tonight he will call and ask, *"Maa, dawai le li?"* She will smile and say *"Haan beta."* She does not want to worry him. He still will not know that the chai quietly cut her dose in half, that her strip is down to three tablets, or that this was the second morning she felt dizzy standing up.

Every Indian family living across cities carries that quiet ache: **not a lack of love — a lack of knowing.**

Older parents do not fail at medicines because they are careless. They fail because clinics hand out cryptic handwritten slips, blister strips empty without warning, and nobody can navigate five dropdowns at 7 am when they just want someone kind to speak their language.

**DawaiSaathi closes that distance with a two-minute phone call.** It rings Kamla Devi in the mother tongue she thinks in, asks *one* gentle question at a time, catches the chai rule and the strip mismatch while the conversation is still warm, and quietly writes everything down for Aarav in plain English before she finishes her cup.

---

## Inside the product

Three calm views in one mobile-first PWA — built on warm bone paper, deep evergreen ink, brass highlights, Fraunces display type, and IBM Plex Sans, so it feels like a family home rather than a hospital monitor.

<p align="center">
  <img src="docs/screenshots/split-view.png" alt="DawaiSaathi desktop split view showing Kamla Devi's mobile phone on the left and Aarav's live English family dashboard on the right" width="100%" />
  <br />
  <sub><strong>Desktop Split View</strong> (<code>?view=split</code>) — watch Kamla Devi's phone on the left and Aarav's Family dashboard update live on the right during a call or demo.</sub>
</p>

<table>
  <tr>
    <td width="34%" align="center" valign="top">
      <img src="docs/screenshots/parent-view.png" alt="Parent view with warm greeting, Start live call button, and today's medicines" width="100%" />
      <br />
      <sub><strong>Parent View</strong> — one large call button, plain dose states, refill notice, and a quiet check-in whisper connecting her to Aarav.</sub>
    </td>
    <td width="32%" align="center" valign="top">
      <img src="docs/screenshots/parent-tamil.png" alt="Parent view localized into Tamil" width="100%" />
      <br />
      <sub><strong>10 Indian Languages</strong> — switching the picker localizes the greeting, hero prompt, and live call immediately (Hindi, Assamese, Bengali, Tamil, Marathi, Telugu, Kannada, Gujarati, Malayalam, Punjabi).</sub>
    </td>
    <td width="34%" align="center" valign="top">
      <img src="docs/screenshots/family-dashboard.png" alt="Family dashboard Original soft-cards layout with call summaries, blister strip trays, and clickable 7-day pattern" width="100%" />
      <br />
      <sub><strong>Family Dashboard (Original)</strong> — call summaries in English, blister-strip trays with one shared key, 1-tap WhatsApp chemist refill, clickable 7-day pattern, and a printable A4 doctor handoff brief.</sub>
    </td>
  </tr>
</table>

### What it feels like for Kamla Devi (`Parent` tab)

- **One generous *Start live call* button.** No forms, no logins, no English clutter.
- **Her mother tongue front and centre.** Switching the language picker updates the greeting, prompt, and spoken voice across 10 Indian languages in their own scripts.
- **A calm day at a glance.** Morning, Afternoon, and Night softcards with plain states (`Taken`, `Due now`, `At 9:30 pm`), a gentle daily progress bar, and a red refill note when a strip hits three days left.
- **Two reassuring fallbacks.** **Snap prescription** (camera/PDF with blurry-dose refusal) and **Not feeling well?** (non-diagnostic symptom check that alerts Aarav instantly).
- **Quiet emotional connection.** A whisper at the bottom shows the last check-in and reassures her that Aarav is updated in English.

### What it feels like for Aarav (`Family` tab)

- **Live call in progress.** While she speaks, Aarav sees the English translation of each answer and the safety guidance being given in real time — without needing to interrupt her morning.
- **Call summaries written like family.** Warm, plain English: what she said, what was confirmed, and what the safety engine gently caught.
- **Medicine supply as real blister strips.** Every card shares one key — brass ring for *today's dose*, evergreen dot for *later supply*, dashed circle for *already used*, evergreen check for *taken today*. At ≤3 days left, the refill flag opens alongside a **1-tap WhatsApp message to the local chemist** and a **Refill bought (+strip)** button.
- **7-day pattern that spots silent drift.** Every day is a clickable tile (with a subtle ring on **Today**). Open any day to see adherence, missed doses, how she felt, repeating-symptom callouts, and that day's call summary — browse the whole week with **Previous / Next** buttons or your keyboard `←` / `→` arrows.
- **A printable Doctor handoff brief.** Active verified regimen, food–drug collisions caught, 7-day drift notes, and non-diagnostic boundaries — formatted on white paper for A4, ready for a doctor's desk.
- **Collapsed *Sarvam pipeline & safety gates* slip.** Quiet by default so the dashboard feels peaceful for Aarav; one click opens per-model timings and engine details for judges and engineers.

### Three Family layouts, one switch

The **Original** soft-cards layout is the default experience. The *Family view layout* switcher at the top also lets caregivers view the exact same live household data in two alternate designs (persisted in `localStorage` and shareable by URL):

| Layout | URL | Look & feel |
|---|---|---|
| **Original** *(default)* | `/?view=family` | Warm bone paper with subtle grain, deep evergreen ink, Fraunces + IBM Plex Sans, soft cards, strip trays, and clickable day tiles |
| **The Ledger** | `/?view=family&tpl=ledger` | Warm newsprint, Fraunces + Source Serif 4, rust & ink — reads like a family health journal |
| **Night Watch** | `/?view=family&tpl=night` | Deep pine low-light console, Bricolage Grotesque + IBM Plex, radial care dial and weekly trace |

---

## A real two-minute call

One question at a time. Warm, respectful, never an interrogation. The Hindi guidance below is **verbatim** from a live Sarvam Voice Agents (Samvaad) call placed from this app on **27 December 2026** (137.96 s, 7 mid-call `med_safety_check` tool calls):

```text
DawaiSaathi   नमस्ते माँ! आज सुबह की दवाई ले ली?
Kamla Devi    हाँ बेटा, थायरोनॉर्म ले ली... और उसके तुरंत बाद कड़क चाय पी ली।

   ↳ med_safety_check → deterministic rule: "Chai / Coffee + Thyronorm" (45–60 min gap)

DawaiSaathi   थायरॉइड की गोली लेने के बाद चाय या कॉफ़ी पीने से पहले कृपया
              45 से 60 मिनट तक प्रतीक्षा करें। ... पत्ते में अभी कितनी गोलियाँ बची हैं?
Kamla Devi    पाँच गोली बची है।

   ↳ med_safety_check → strip ledger: expected 2 tablets, heard 5 → possible missed doses

DawaiSaathi   ... मैंने आरव को प्यार से बता दिया है।
```

Notice the tone: **never scolding, never robotic, never accusing a parent of lying.** When Kamla Devi instinctively says *"Haan le li"*, DawaiSaathi warmly checks the physical strip — and gently tells Aarav before the week slips away.

---

## Why the safety math stays out of the LLM

Language models are extraordinary at hearing *"thoda chakkar aa raha hai"* in code-mixed Hindi-English. They should **never** be trusted with a tablet count, a blurry `5` vs `50` mg ink smudge, or an emergency decision.

So DawaiSaathi draws an uncompromising line: **Sarvam listens, understands, and speaks warmly. Every rule, count, refusal, and alert lives in `core/deterministic_engine.js`.**

| Safety check | Deterministic rule | What protects the family |
|---|---|---|
| **Duplicate salt** | Brand → active-salt graph over **40** common Indian brands (`core/drugs_db.json`) | Catches polypharmacy collisions like *Istamet* + *Janumet* (both Sitagliptin + Metformin) before saving |
| **Blurry prescription** | Refuses rows below **85%** OCR confidence (**75%** for non-critical doses) | `REFUSED` badge, reason, and locked Save button until a human verifies the exact dose |
| **Indian food × drug matrix** | **20** everyday Indian rules (`core/food_rules.json`) — kadak chai, milk, dahi, mosambi, karela, methi, coconut water, bananas, fasting | Guidance spoken gently mid-call + conflict chips logged on the Family dashboard |
| **Physical pill-count check** | Exact integer blister-strip ledger (`10`/`15`-tablet packs) | Catches mismatches (*5 left vs 2 expected*) without shaming the parent |
| **Symptom triage & 7-day drift** | Red / Amber / Green matrix over active medicines (`core/triage_rules.json`) | RED → immediate `108` guidance, Family SOS banner, and repeating-symptom detection across days |

A deterministic keyword safety net runs alongside LLM extraction so an explicit *"nahi li"* can never be overruled by a misheard *"yes"*. **Sarvam Prism** (`/v2/systemone`) adds calibrated `noul` confidence signals for adherence and OCR clarity — it informs the engine, never overrides it.

---

## System architecture

```mermaid
flowchart TB
    subgraph Client["Browser — React 19 + Vite PWA"]
        Parent["Parent view<br/>10 localized languages · Start live call"]
        Call["Call screen<br/>Sarvam Voice Agents Web SDK"]
        Family["Family view (Original · Ledger · Night)<br/>+ Desktop Split view (?view=split)"]
    end

    Agent["Sarvam Voice Agent (Samvaad)<br/>platform instructions + API tool"]

    subgraph Server["DawaiSaathi server — zero-dep Node.js (local or Vercel)"]
        Proxy["/api/sarvam-runtime/*<br/>signed session URL proxy (key stays server-side)"]
        Tool["POST /api/agent/tool/check<br/>med_safety_check"]
        Events["POST /api/agent/event<br/>start · message · end"]
        API["REST /api/*<br/>dashboard · call/turn · rx · triage · refill"]
        Engine["core/deterministic_engine.js<br/>40 brands · 20 food rules · strip ledger · triage"]
        State[("Household state (in memory)<br/>medications · call logs · 7-day drift")]
    end

    subgraph SarvamAPI["Sarvam AI APIs (9 products)"]
        Speech["Saaras v4 (ASR) · Bulbul (TTS)"]
        Brain["Sarvam 105B · gemma4 vision/failover · Prism"]
        Docs["Translate · Document AI · Content Studio"]
    end

    Parent -->|REST| API
    Family -->|REST poll| API
    Parent --> Call
    Call -->|signed session URL| Proxy
    Proxy -->|X-API-Key| Agent
    Call <-->|two-way voice| Agent
    Call -->|transcript events| Events
    Agent -->|HTTPS API tool| Tool
    Tool --> Engine
    API --> Engine
    API --> State
    Events --> State
    Tool --> State
    Tool -->|guidance_local · guidance_en · severity · next_slot| Agent
    Server -->|server-side keys only| Speech
    Server --> Brain
    Server --> Docs
```

### Live call lifecycle

1. Parent taps **Start live call**. The browser fetches `/api/voice/agent-config` (public IDs only) and verifies microphone access before opening a billed session.
2. The Web SDK acquires its signed session URL through `/api/sarvam-runtime/*`, where the server attaches `X-API-Key` — keys never reach the browser.
3. On every parent turn, the Samvaad agent invokes **`med_safety_check`** (`POST /api/agent/tool/check`). The deterministic engine returns `guidance_local`, `guidance_en`, `suggested_question_local`, `severity`, `flags`, and `next_slot`.
4. The Family dashboard (or **Split view**) polls `/api/dashboard/state` every 2.5 s so Aarav watches the live English transcript, guidance, and any red alert as it happens.
5. On hang-up, the server translates the transcript to English and writes a single honest call log (never fabricating logs for silent calls). Abandoned sessions expire after 15 minutes.

A REST pipeline (`POST /api/call/turn`) powers the three pre-baked demo scenarios and interactive mic replays with zero Samvaad minutes spent.

---

## 9-product Sarvam AI stack

| Sarvam product | Endpoint / model | Role in DawaiSaathi |
|---|---|---|
| **Voice Agents (Samvaad)** + Web SDK | `@sarvam/voice-agents-sdk/browser` | Real two-way browser call; calls `med_safety_check` mid-conversation |
| **Sarvam 105B** | `/v2/chat/completions` (`sarvam-105b`) | Structured entity extraction, warm replies, prescription parsing |
| **Token Factory / gemma4** | `/v2/chat/completions` (`gemma4`) | Vision reading of prescription photos; automatic 4 s failover if 105B stalls |
| **Saaras v4** | `/speech-to-text` (`saaras:v4`, `codemix`) | Code-mixed Indian speech recognition for REST/demo calls |
| **Bulbul** | `/text-to-speech` (`bulbul:v4-flash`, fallback `bulbul:v3`) | Warm, paced mother-tongue voice replies & cached demos |
| **Sarvam Prism** | `/v2/systemone` (`sarvam-prism`) | Calibrated `noul` confidence gates for adherence & OCR clarity |
| **Translate** | `/translate` (`sarvam-translate:v1`) | English clinical guidance → native script; parent speech → English summaries |
| **Document AI** | `/doc-ai/v1/job/parse` | Handwritten / printed clinic prescription PDF extraction |
| **Content Studio** | `/voices/clone` | Optional consent-gated family voice sample (audio is never stored) |

---

## Run it locally

**Requirements:** Node.js `>= 20.12` (tested on Node 24). Zero root npm dependencies, no Python, no database. Works out of the box **with or without API keys** (offline mode runs the full deterministic safety engine and all 3 pre-baked demos).

### macOS / Linux / Git Bash

```bash
# 1. Install frontend dependencies and build once
npm --prefix frontend install
npm run build

# 2. (Optional) run all offline safety suites + API smoke test
npm run verify

# 3. Start the unified API + PWA server
npm start            # → http://localhost:3000
```

### Windows

- **Easiest:** double-click `start-windows.bat` (installs frontend deps and builds `frontend/dist` automatically if missing, then starts the server on port `3000`).
- **PowerShell:** use `npm.cmd` if script execution policy blocks `npm.ps1`:

```powershell
npm.cmd --prefix frontend install
npm.cmd run build
npm.cmd start        # → http://localhost:3000
```

- **Custom port** (e.g. if `EADDRINUSE` says port `3000` is already busy):

```powershell
$env:PORT=3001; node server/index.js   # PowerShell
```
```bash
PORT=3001 node server/index.js         # macOS / Linux / Bash
```

- **Routes:**
  - **Parent view:** `http://localhost:3000/`
  - **Family view (Original):** `http://localhost:3000/?view=family` *(add `&tpl=ledger` or `&tpl=night` to switch layouts)*
  - **Split view (desktop):** `http://localhost:3000/?view=split`
- **Health check:** `http://localhost:3000/api/health`
- **Tip:** After pulling UI updates, press `Ctrl+Shift+R` (`Cmd+Shift+R` on Mac) once so the browser refreshes any cached PWA assets.

### 60-second zero-credit tour

Open **Demo** in the top bar (or open **Split** view first to watch both screens react together!). All three scenarios run through the real deterministic engine with **no Samvaad call minutes and no LLM/ASR spend**:

1. **Morning call · chai conflict + pill bluff** *(Hindi)* — Thyronorm confirmed, *kadak chai* right after, strip reports 5 left vs 2 expected. Watch the food-conflict chip, pill mismatch, and refill card update live.
2. **Dizzy + skipped meal · red alert** *(Tamil)* — Glycomet-GP taken without breakfast, followed by dizziness and sweating. Watch the RED protocol and Family SOS banner with `tel:108`.
3. **Blurry prescription · OCR refusal** *(Bengali)* — *Istamet* and *Janumet* collide on Sitagliptin + Metformin, while smudged `Thyronorm 5? mcg` is refused until manually verified.

Then open any day in the **7-day adherence pattern**, press `←` / `→` to browse the week, open the **Doctor handoff brief**, mark a refill bought, and expand **Sarvam pipeline & safety gates** at the bottom of the Family dashboard.

---

## What was verified

Reproduce every deterministic result locally with `npm run verify`:

| Suite | Command | Result |
|---|---|---|
| **10,000-case fuzzer** | `node test/fuzzer.mjs` | **10,000 / 10,000 PASS** · **0 safety failures** · caught 2,000 duplicate salts, 2,500 food conflicts, 5,026 pill bluffs, 8,157 OCR refusals, 1,667 red alerts |
| **50-case held-out safety eval** | `node evals/run_eval.mjs` | **50 / 50 PASS** (10/category) · **100%** accuracy · **100%** red-flag recall · **0%** false negatives · Brier `0.0011` |
| **API smoke test** | `node test/smoke.mjs` | **11 / 11** endpoint checks pass |
| **Multi-day journey sim** | `node evals/e2e_simulation.mjs` | **3 / 3 journeys**, 11 turns, **32 assertions** · 100% non-diagnostic compliance · 100% dual-dashboard sync |
| **Production build** | `npm run build` | Vite 6 build clean, zero warnings |
| **Visual & overflow pass** | Playwright (1440 / 1280 / 390 px) | Zero horizontal overflow, zero console/page errors across Parent, Family, Split, Tamil, and Mobile |

**Real live-call verification (27 Dec 2026):** 137.96 s two-way Samvaad call, 7 mid-call `med_safety_check` calls, verbatim Hindi thyroid–chai guidance spoken on turn 6, strip count mismatch caught on turn 7, and end-of-call summary delivered to the Family dashboard via `/api/agent/event`.

---

## Environment variables

Copy `.env.example` to `.env` (or `sarvam.config.local`). Both files are gitignored — **never commit real keys.** Everything is optional: with no keys, the app runs the full deterministic engine and all 3 pre-baked demos offline.

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | — | Server-side key for 105B, gemma4, Saaras v4, Bulbul, Prism, Translate, Document AI, Content Studio |
| `SARVAM_AGENT_KEY` *(alias `SARVAM_AGENTS_KEY`)* | — | Voice Agents key used only by `/api/sarvam-runtime/*` proxy |
| `SARVAM_AGENT_ORG`, `SARVAM_AGENT_WORKSPACE`, `SARVAM_AGENT_APP_ID` | — | Sarvam Voice Agents app coordinates |
| `SARVAM_AGENT_VERSION` | latest committed | Optional pinned agent version |
| `SARVAM_FAILOVER_MS` | `4000` | Timeout before 105B fails over to gemma4 |
| `AGENT_TOOL_SECRET` | — | If set, `/api/agent/tool/check` requires `X-Dawa-Tool-Secret` |
| `MAX_LIVE_CALLS_PER_DAY` / `MAX_LIVE_CALLS_PER_IP` | `200` / `100` | Daily credit protection caps for live REST calls |
| `PORT` | `3000` | Local server port |

For local live calls with Samvaad, expose `localhost:3000` over HTTPS with `cloudflared tunnel --url http://localhost:3000` and point the agent's `med_safety_check` tool at `https://<tunnel-host>/api/agent/tool/check`.

---

## Repository map

```text
dawaisaathi/
├─ core/                          # deterministic safety engine, 40 brands, 20 food rules, triage matrix
├─ server/                        # zero-dep HTTP server, API routes, Sarvam 9-product client, seed household
├─ api/index.js                   # Vercel serverless entrypoint (same handler as server/)
├─ frontend/src/
│  ├─ App.jsx                     # shell, Parent / Family / Split routing, reset confirm, toasts
│  ├─ lib/medStatus.js            # shared dose state, strip slots, date/dose formatting, repeat symptoms
│  └─ components/                 # ParentDashboard, ChildDashboard (Original), FamilyLedger, FamilyNightWatch,
│                                 # FamilyLayoutSwitch, MedicineSupply, SevenDayPattern, FamilyBriefModal,
│                                 # CallScreen, IncomingCallOverlay, PrescriptionConfirmModal, SymptomTriageModal
├─ docs/screenshots/              # README showcase screenshots
├─ test/                          # 10,000-case fuzzer + 11-check API smoke test
├─ evals/                         # 50-case held-out safety eval + 3-journey multi-day simulation
└─ brag-output/                   # product demo video, poster frame & share copy
```

---

## Deploying to Vercel

`vercel.json` builds `frontend/` and routes `/api/*` to `api/index.js`. Set environment variables from `.env.example` in Vercel project settings. Note that household state is in-memory: serverless instances do not share state across cold starts, so local `npm start` gives the fully coherent demo experience; for production multi-household use, back `state` in `server/app.js` with Postgres or KV.

---

## Honest limits

- **Non-diagnostic by design.** DawaiSaathi never diagnoses conditions, alters doses, or advises stopping prescribed medicine. RED alerts escalate to emergency services (`108`) and family; they do not replace a doctor.
- **Curated, readable rules.** Covers 40 common Indian brands and 20 Indian food–drug collisions in inspectable JSON — unrecognized brands are flagged as unverified rather than guessed.
- **Human verification gate.** Blurry scans are refused, not rounded up; a person must confirm doses and resolve duplicate salts before scheduling.
- **Synthetic demo data.** Kamla Devi, Aarav, the chemist number, and the Guwahati address are fictional seed records. No real patient data is stored, and the service worker never caches `/api/*`.
- **Single-household prototype.** There is no login/auth yet; a real deployment needs caregiver auth, persistent storage, and audit logs before handling real prescriptions.

---

<p align="center">
  <em>The hardest part of medicine for an elderly parent is not remembering the tablet.<br />
  It is remembering the forty-five minutes after it.<br />
  And the hardest part for a child in another city is not caring — it is not knowing.</em>
</p>

<p align="center"><strong>DawaiSaathi turns both into a two-minute phone call in the morning,<br />in the language she is most herself in, with every number kept honest by code.</strong></p>
