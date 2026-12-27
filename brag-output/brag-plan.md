# Brag Plan: DawaiSaathi

## What is this app?
DawaiSaathi is a mother-tongue voice medicine companion (PWA) that calls elderly Indian parents in 10 languages, catches Indian food–drug conflicts, blurry prescriptions, duplicate salts, and missed doses using a deterministic safety engine, and updates remote children in plain English.

## The angle
Every Indian family living across cities carries the same quiet ache: not a lack of love, a lack of knowing. Parents say *"Haan beta"* so their children don't worry — and miss the 45-minute chai rule, run out of tablets, or hide two dizzy mornings. DawaiSaathi turns that distance into a warm two-minute phone call in the language she thinks in, backed by deterministic code that never guesses with a dose.

## Hook (first 3 seconds)
**7:30 am, Guwahati** (`Thyronorm 50 mcg · 1-0-0 AC` → morning chai poured 10 minutes later) ↔ **9:00 am, Bengaluru** (*"Maa, dawai le li?"* → *"Haan beta."* — *"Because she never wants to worry him."*)

## Key moments
1. **Parent dignity in 10 languages:** Real polished `ParentDashboard` gliding up, cycling smoothly across Hindi, Tamil (`தமிழ்`), Bengali (`বাংলা`), and Marathi (`मराठी`).
2. **Real voice warmth (Sarvam Bulbul Hindi):** Live dark-pine `CallScreen` with breathing waveform as DawaiSaathi warmly catches *kadak chai* + Thyronorm (45–60 min gap) and gently flags the pill-count mismatch (`5 left vs 2 expected`).
3. **Live Split View sync:** Real desktop Split View showing Kamla Devi's phone and Aarav's Original soft-cards Family dashboard updating together — strip tray, refill flag, and 1-tap WhatsApp chemist refill.
4. **Safety without guessing:** Blurry Rx refused (`5? mcg`, 54% OCR), duplicate salt caught (*Istamet* + *Janumet* → Sitagliptin), 7-day silent drift (`Thu/Fri mild dizziness`), `108` SOS emergency escalation, and Doctor handoff brief.
5. **Verified proof:** `10,000 / 10,000` fuzzer pass (0 safety failures), `50 / 50` held-out eval (`100%` red-flag recall), `9` Sarvam AI products, `10` Indian languages.

## Outro / punchline
*"The hardest part isn't remembering the tablet. It's the forty-five minutes after — and loving from far away."*
**DawaiSaathi** — *Care in her language. Peace of mind in yours.*

## Tone
- Preset: `polished` (with deep Indian household warmth)
- Creative direction: Quiet, cinematic, emotionally resonant product film — intimate morning light, warm bone paper, gentle acoustic score, real Sarvam Hindi voice.
- Interpretation: Unhurried holds so every line lands in the chest, crisp physical card motion, zero hype/SaaS clichés.

## Format & Duration
- Landscape `1920×1080` at `30 fps`
- Target ~56–62s (locked dynamically to exact measured Sarvam Bulbul voiceover clip lengths so zero speech is ever rushed or clipped).

## Visual identity (from source)
- Background: `#F3F0E8` (warm bone paper with subtle grain) & `#06120F` (live call screen)
- Surface cards: `#FDFCF9` (soft bone card, `#E1DBCE` hairline)
- Primary accent: `#1D4B3C` (deep evergreen ink)
- Warm accent: `#B4842F` (brass / amber)
- Alert accent: `#A8432C` (clay / terracotta)
- Display font: `Fraunces`
- Body font: `IBM Plex Sans`
- Mono font: `JetBrains Mono`

## Share copy (draft)
When parents live 2,600 km away, "Haan beta, le li" hides the chai rule, the shrinking strip, and the dizzy mornings. DawaiSaathi calls them in 10 Indian languages, checks every dose with deterministic code, and quietly tells you in English — built on 9 Sarvam AI products for the Sarvam Year-End Hackathon 2026.

## Audio direction
- Voice: **Real Sarvam Bulbul TTS** (`SARVAM_API_KEY`, cheap normal endpoint — ZERO Samvaad voice-agent minutes spent). Warm English narrator + authentic Hindi `DawaiSaathi Didi` voice for Act 3.
- Music: Custom-composed warm D-major ambient acoustic score (tanpura-inspired gentle drone + felt piano/harp arpeggio + soft breathing warmth), ducked smoothly under voiceover.
- SFX: Subtle CC0 Kenney cues from `brag/assets/sfx/` (`drop_001.ogg`, `click_003.ogg`, `impactSoft_medium_001.ogg`, `impactBell_heavy_000.ogg`) softly blended in under the mix.
- Restraint rule: Zero corporate upbeat stock beats, zero harsh chimes, zero overlapping speech.

## Safety / Privacy note
All data shown is synthetic seed household data (`Kamla Devi`, `Aarav Sharma`, `Sharma Medical Hall`, Guwahati address). Zero API keys, tokens, or real patient records appear in any frame, script, or copy.
