import crypto from 'node:crypto';
import {
  detectDuplicateSalts,
  evaluateOcrConfidenceGate,
  evaluateFoodDrugConflicts,
  reconcileBlisterLedger,
  confirmRefillPurchase,
  buildWhatsAppChemistLink,
  evaluateSymptomTriage,
  generateClinicalHandoffBrief,
  enrichMedication,
} from '../core/deterministic_engine.js';
import {
  SUPPORTED_LANGUAGES,
  hasSarvamKey,
  hasVoiceAgentConfig,
  createPipelineTracker,
  extractStructuredEntities,
  generateConversationalReply,
  transcribeSaaras,
  synthesizeBulbul,
  runPrismGates,
  translateToEnglish,
  translateFromEnglish,
  parsePrescriptionMedia,
  cloneFamilyVoice,
  getVoiceAgentCallUrl,
  getPublicVoiceAgentConfig,
} from './sarvam.js';
import { createInitialHouseholdState, PREBAKED_SCENARIOS } from './scenarios.js';

let state = createInitialHouseholdState();
const ttsCache = new Map();
const agentLocalizeCache = new Map();
const liveCallSessions = new Map();
const AGENT_TOOL_SECRET = () => process.env.AGENT_TOOL_SECRET || '';

const todayKey = () => new Date().toISOString().slice(0, 10);

/** Reset per-day flags (taken_today) when the calendar day rolls over. */
function ensureTodayState() {
  const today = todayKey();
  if (state.day_key !== today) {
    state.day_key = today;
    for (const med of state.medications) med.taken_today = false;
    for (const d of state.drift_timeline || []) d.status = d.status || 'GREEN';
  }
}

// Credit protection guardrail (generous for local testing, configurable for public deploy)
const DAILY_LIVE_CALL_LIMIT = Number(process.env.MAX_LIVE_CALLS_PER_DAY || 200);
const PER_IP_DAILY_LIMIT = Number(process.env.MAX_LIVE_CALLS_PER_IP || 100);
const creditLedger = { day: new Date().toISOString().slice(0, 10), total: 0, byIp: new Map() };

function checkCreditCap(ip, isCachedDemo) {
  if (isCachedDemo || !hasSarvamKey()) return { allowed: true, remaining: DAILY_LIVE_CALL_LIMIT - creditLedger.total };
  const today = new Date().toISOString().slice(0, 10);
  if (creditLedger.day !== today) {
    creditLedger.day = today;
    creditLedger.total = 0;
    creditLedger.byIp.clear();
  }
  const ipCount = creditLedger.byIp.get(ip) || 0;
  if (creditLedger.total >= DAILY_LIVE_CALL_LIMIT || ipCount >= PER_IP_DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }
  creditLedger.total += 1;
  creditLedger.byIp.set(ip, ipCount + 1);
  return { allowed: true, remaining: DAILY_LIVE_CALL_LIMIT - creditLedger.total };
}

// Local heuristic fallback & safety net (supports Romanized Hinglish + Devanagari Hindi!)
function heuristicExtractFromText(text) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const foods = [];
  const foodMap = [
    [/\b(chai|tea|kadak chai|masala chai)\b|चाय/i, 'chai'],
    [/\b(coffee|filter coffee)\b|कॉफ़ी|कॉफी/i, 'coffee'],
    [/\b(milk|doodh)\b|दूध/i, 'milk'],
    [/\b(dahi|curd)\b|दही/i, 'dahi'],
    [/\b(paneer)\b|पनीर/i, 'paneer'],
    [/\b(mosambi|grapefruit|sweet lime)\b|मौसंबी|मुसम्मी/i, 'mosambi'],
    [/\b(karela|bitter gourd)\b|करेला|करेले/i, 'karela'],
    [/\b(methi|fenugreek)\b|मेथी/i, 'methi'],
    [/\b(coconut water|nariyal pani)\b|नारियल पानी/i, 'coconut water'],
    [/\b(banana|kela)\b|केला|केले/i, 'banana'],
    [/\b(palak|saag|spinach)\b|पालक|साग/i, 'palak'],
    [/\b(paratha|achar|pickle)\b|पराठा|अचार/i, 'paratha'],
    [/\b(eno|digene|alcohol)\b|शराब/i, 'alcohol'],
  ];
  for (const [re, label] of foodMap) if (re.test(raw)) foods.push(label);

  const symptoms = [];
  const symptomMap = [
    [/chest pain|chest tightness|seene mein dard|सीने में दर्द/i, 'chest pain'],
    [/slurred speech|bolne mein dikkat/i, 'slurred speech'],
    [/shortness of breath|saans|सांस/i, 'shortness of breath'],
    [/dizzy|dizziness|chakkar|mayakkam|चक्कर/i, 'dizzy'],
    [/sweating|paseena|vervai|पसीना/i, 'sweating'],
    [/dry cough|khansi|खांसी/i, 'dry cough'],
    [/swollen|sujan|सूजन/i, 'swollen'],
    [/muscle pain|dard|दर्द/i, 'muscle pain'],
    [/nausea|stomach pain|pet dard|पेट दर्द/i, 'stomach pain'],
    [/black stool|headache|sir dard|सिर दर्द/i, 'headache'],
  ];
  for (const [re, label] of symptomMap) if (re.test(raw)) symptoms.push(label);

  const skippedMeal = /skip|no breakfast|empty stomach|khali pet|fasting|upvas|vrat|saapdala|khana nahi|खाना नहीं|खाली पेट|उपवास/i.test(raw);
  if (skippedMeal) foods.push('skipped meal');

  const pillMatch = raw.match(/(\d{1,2})\s*(pill|pills|tab|tablets|goli|goliya|bachi|left|remaining|गोली|गोलियाँ|बची)/i);
  const reportedPillCount = pillMatch ? Number(pillMatch[1]) : null;

  return {
    dose_confirmed: detectDoseConfirmation(raw), // true | false | null (not mentioned)
    reported_pill_count: reportedPillCount,
    foods_reported: [...new Set(foods)],
    symptoms_reported: [...new Set(symptoms)],
    skipped_meal: skippedMeal,
    model_used: 'local-deterministic-fallback',
    failover_triggered: false,
  };
}

/** Tri-state dose confirmation: true = clearly said she took it, false = clearly said not/missed, null = not mentioned. */
function detectDoseConfirmation(text) {
  const raw = String(text || '');
  const negative = /(nahi li|nahi liya|nahin li|nahi kha|didn'?t take|did not take|not taken|haven'?t taken|forgot|bhool|missed|chhoot|chhut|नहीं ली|नहीं लिया|नहीं खाई|भूल|छूट|लेना भूल|लेने नहीं|தவறவிட்டேன்|சாப்பிடல|లేదు|తీసుకోలేదు|नाही घेतली|নিই নি|খাই নি)/i;
  if (negative.test(raw)) return false;
  const positive = /(le li|le liya|liya|li li|le chuki|le chuka|kha li|kha liya|took|have taken|already taken|i took|ले ली|ले लिया|ली है|लिया|खा ली|खा लिया|सेवन किया|poten|saapten|kuduthuten|sapiten|khayechi|kheyechi|খেয়েছি|খেয়ে নিয়েছি|घेतली|घेतले|तिने|సేవించాను|తీసుకున్నాను|ಸೇವಿಸಿದ್ದೇನೆ|കഴിച്ചു)/i;
  if (positive.test(raw)) return true;
  return null;
}

// ---------------------------------------------------------------------------
// Sarvam Voice Agents (Samvaad) integration helpers: tool handler + call events
// ---------------------------------------------------------------------------

const LANG_NAME_TO_CODE = {
  hindi: 'hi-IN', tamil: 'ta-IN', bengali: 'bn-IN', marathi: 'mr-IN', telugu: 'te-IN',
  kannada: 'kn-IN', gujarati: 'gu-IN', malayalam: 'ml-IN', punjabi: 'pa-IN', odia: 'od-IN', oriya: 'od-IN',
  assamese: 'as-IN', english: 'en-IN',
};
const CODE_TO_LANG_NAME = {
  'hi-IN': 'Hindi', 'ta-IN': 'Tamil', 'bn-IN': 'Bengali', 'mr-IN': 'Marathi', 'te-IN': 'Telugu',
  'kn-IN': 'Kannada', 'gu-IN': 'Gujarati', 'ml-IN': 'Malayalam', 'pa-IN': 'Punjabi', 'od-IN': 'Odia',
  'as-IN': 'Assamese', 'en-IN': 'English',
};

function resolveLangCode(value, fallback = 'hi-IN') {
  const v = String(value || '').trim();
  if (!v) return fallback;
  if (CODE_TO_LANG_NAME[v]) return v;
  if (LANG_NAME_TO_CODE[v.toLowerCase()]) return LANG_NAME_TO_CODE[v.toLowerCase()];
  // Accept "Tamil (ta-IN)" style or bare codes like "ta"
  const codeHit = v.match(/\b([a-z]{2})-(IN)\b/i);
  if (codeHit) return `${codeHit[1].toLowerCase()}-IN`;
  const nameHit = v.toLowerCase().match(/\b(hindi|tamil|bengali|marathi|telugu|kannada|gujarati|malayalam|punjabi|odia|assamese|english)\b/);
  if (nameHit) return LANG_NAME_TO_CODE[nameHit[1]];
  return fallback;
}

function parseYesNo(value) {
  if (value === true || value === false) return value;
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return null;
  if (/^(not[_ ]?mentioned|unknown|unspecified|none|na|n\/a|null|nil)$/.test(v)) return null;
  if (['yes', 'y', 'true', '1', 'haan', 'han', 'ha', 'ji', 'haan ji', 'took', 'taken'].includes(v)) return true;
  if (['no', 'n', 'false', '0', 'nahi', 'nahin', 'na', 'not yet', 'no not yet'].includes(v)) return false;
  if (/^(yes|true|haan)\b/.test(v)) return true;
  if (/^(no|false|nahi)\b/.test(v)) return false;
  return null;
}

function parsePillNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const m = String(value).replace(/\D+/g, ' ').trim().match(/\d{1,3}/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n >= 0 && n <= 200 ? n : null;
}

function parseNameList(value) {
  if (Array.isArray(value)) return value.map((v) => String(v || '').trim()).filter(Boolean);
  const raw = String(value ?? '').trim();
  if (!raw || /^(none|no|nothing|nil|na|n\/a|kuch nahi|null)$/i.test(raw)) return [];
  return raw
    .split(/[,;/\n]+|\band\b|\baur\b|और|மற்றும்|మరియు|ಮತ್ತು|এবং|आणि|\+|&/i)
    .map((s) => s.replace(/^[\s\-•*]+|[\s.!?]+$/g, '').trim())
    .filter((s) => s.length > 1 && !/^(none|no|nothing|nil|na|n\/a|kuch nahi|null)$/i.test(s))
    .slice(0, 12);
}

const SUGGESTED_QUESTIONS = {
  dose: {
    en: 'Did you take your morning medicine today?',
    hi: 'आज सुबह की दवाई ले ली?',
    ta: 'இன்று காலை மாத்திரை எடுத்துக்கொண்டீர்களா?',
  },
  food: {
    en: 'What did you eat for breakfast? Did you have chai or coffee close to the medicine?',
    hi: 'नाश्ते में आपने क्या खाया? चाय या कॉफ़ी दवाई के आसपास ही पी थी क्या?',
    ta: 'காலை உணவாக என்ன சாப்பிட்டீர்கள்? மாத்திரைக்கு அருகில் தேநீர் அல்லது காபி குடித்தீர்களா?',
  },
  pills: {
    en: 'Roughly how many tablets are left in the strip now?',
    hi: 'पत्ते में अभी कितनी गोलियाँ बची हैं?',
    ta: 'இப்போது ஸ்டிரிப்பில் எத்தனை மாத்திரைகள் மிச்சம் இருக்கின்றன?',
  },
  done: {
    en: 'Thank you, I will update the family. Take care!',
    hi: 'बहुत बढ़िया! मैं परिवार को सब बता देती हूँ। अपना ख्याल रखिए।',
    ta: 'மிக நன்று! குடும்பத்தினருக்கு எல்லாம் சொல்லிவிடுகிறேன். கவனமாக இருங்கள்.',
  },
};

async function localizeForParent(englishText, langCode, { hindi = null, tamil = null } = {}) {
  const text = String(englishText || '').trim();
  if (!text) return '';
  if (langCode === 'en-IN') return text;
  // Prefer a real Sarvam Translate rendering in native script (Devanagari/Tamil/etc.) so the agent's
  // TTS pronounces it naturally; the hand-written Hinglish hints in core rules are only a fallback.
  const key = `${langCode}::${text}`;
  if (agentLocalizeCache.has(key)) return agentLocalizeCache.get(key);
  if (hasSarvamKey()) {
    try {
      const out = await withTimeout(translateFromEnglish(text, langCode, createPipelineTracker()), 3500);
      const clean = String(out || '').trim();
      if (clean && clean !== text) {
        agentLocalizeCache.set(key, clean);
        return clean;
      }
    } catch {
      // fall through to hint / English
    }
  }
  if (langCode === 'hi-IN' && hindi) return hindi;
  if (langCode === 'ta-IN' && tamil) return tamil;
  return text;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function suggestedQuestion(slot, langCode) {
  const entry = SUGGESTED_QUESTIONS[slot] || SUGGESTED_QUESTIONS.done;
  if (langCode === 'hi-IN') return entry.hi;
  if (langCode === 'ta-IN') return entry.ta;
  return localizeForParent(entry.en, langCode);
}

function getOrCreateCallSession(sessionId, langCode = 'hi-IN') {
  const id = String(sessionId || 'default').replace(/[^a-zA-Z0-9_\-:]/g, '').slice(0, 64) || 'default';
  let s = liveCallSessions.get(id);
  if (!s) {
    s = {
      id,
      started_at: new Date().toISOString(),
      language_code: langCode,
      slots: { dose_checked: false, food_checked: false, pills_checked: false },
      transcript: [],
      turns: [],
      dose_confirmed: false,
      reported_pill_count: null,
      expected_pill_count: null,
      pill_discrepancy_flagged: false,
      discrepancy_note: null,
      foods_reported: [],
      food_conflicts: [],
      symptoms_reported: [],
      triage: null,
      adherence_confidence: null,
      guidance_spoken: [],
      metrics: {},
    };
    liveCallSessions.set(id, s);
  }
  if (langCode && langCode !== 'en-IN') s.language_code = langCode;
  return s;
}

function resolveMedicationByName(name) {
  const q = String(name || '').toLowerCase().trim();
  if (!q) return null;
  let best = null;
  let bestLen = 0;
  for (const med of state.medications) {
    const brand = String(med.brand_name || '').toLowerCase();
    const base = brand.split(/[\s-]/)[0];
    if (!base) continue;
    if (q.includes(base) || base.includes(q)) {
      if (base.length > bestLen) { best = med; bestLen = base.length; }
    }
  }
  return best;
}

function buildAgentVariables() {
  ensureTodayState();
  const enriched = state.medications.map(enrichMedication);
  const ruleText = (r) => (r === 'AC' ? 'before food' : r === 'PC' ? 'after food' : r === 'HS' ? 'at bedtime' : 'daily');
  const medsSummary = enriched
    .map((m) => `${m.brand_name} ${m.dose_display || `${m.dose_mg} mg`} — ${ruleText(m.timing_rule)} — usually at ${(m.schedule_times || ['08:00']).join(' and ')} — about ${m.pills_remaining} pills left in the strip`)
    .join('; ');
  return {
    parent_name: state.profile.parent_name || 'Kamla Devi',
    caregiver_name: (state.profile.child_name || 'Aarav').split(' ')[0],
    meds_summary: medsSummary,
    session_id: '',
  };
}

/** POST /api/agent/tool/check — called mid-call by the Sarvam Voice Agents API tool `med_safety_check`. */
async function handleAgentToolCheck(body = {}, headers = {}) {
  if (AGENT_TOOL_SECRET() && String(headers['x-dawa-tool-secret'] || '') !== AGENT_TOOL_SECRET()) {
    return { status: 401, data: { error: 'unauthorized tool call' } };
  }
  ensureTodayState();

  const session = getOrCreateCallSession(body.session_id, resolveLangCode(body.language_code, state.profile.language_code || 'hi-IN'));
  // A mid-call tool hit is proof of an active call — keep the family dashboard live view in sync.
  state.live_call_session = session.id;
  const utterance = String(body.utterance || '').slice(0, 1500);
  const langCode = resolveLangCode(body.language_code || body.language, session.language_code || state.profile.language_code || 'hi-IN');
  const langName = CODE_TO_LANG_NAME[langCode] || 'Hindi';
  const caregiver = (state.profile.child_name || 'Aarav').split(' ')[0];
  const parentShort = (state.profile.parent_name || 'Kamla').split(' ')[0];

  const toolStart = performance.now();
  let prismMs = null;
  const heuristic = heuristicExtractFromText(utterance);
  const doseFromAgent = parseYesNo(body.dose_confirmed);
  const dose = doseFromAgent !== null ? doseFromAgent : heuristic.dose_confirmed; // true | false | null(unknown)
  const doseConfirmed = dose === true;

  const foods = [...new Set([...parseNameList(body.foods), ...(heuristic.foods_reported || [])])].slice(0, 12);
  const skippedMeal = parseYesNo(body.skipped_meal) === true || Boolean(heuristic.skipped_meal);
  if (skippedMeal && !foods.some((f) => /skip|fast|upvas|vrat|empty stomach/i.test(f))) foods.push('skipped meal');
  const symptoms = [...new Set([...parseNameList(body.symptoms), ...(heuristic.symptoms_reported || [])])].slice(0, 12);
  const reportedPillCount = parsePillNumber(body.pill_count) ?? heuristic.reported_pill_count;

  const safetyStart = performance.now();
  const targetMed = resolveMedicationByName(body.medication_name) || resolveMedicationByName(utterance) || state.medications[0];
  const medIdx = state.medications.findIndex((m) => m.medication_id === targetMed.medication_id);
  const newlyTaken = doseConfirmed && !targetMed.taken_today;

  // Idempotent daily ledger: decrement only when this is the first confirmation of the day.
  const ledger = reconcileBlisterLedger(targetMed, {
    doseConfirmed: newlyTaken,
    reportedPillCount: reportedPillCount === null ? null : reportedPillCount,
  });
  if (medIdx >= 0) {
    state.medications[medIdx] = {
      ...ledger.updated_medication,
      taken_today: Boolean(targetMed.taken_today || doseConfirmed),
      taken_at: newlyTaken ? new Date().toISOString() : targetMed.taken_at || null,
    };
  }

  const foodConflicts = evaluateFoodDrugConflicts(foods, state.medications);
  const triage = evaluateSymptomTriage(symptoms, state.medications, {
    skippedMeal,
    driftHistory: state.drift_timeline,
  });
  const safetyMs = performance.now() - safetyStart;

  // Sarvam Prism adherence calibration (real Decisions API call, short timeout, never blocks safety logic)
  let adherence = null;
  if (hasSarvamKey() && utterance) {
    const prismStart = performance.now();
    try {
      const tracker = createPipelineTracker();
      const prism = await withTimeout(
        runPrismGates(
          `Parent said: "${utterance}". Structured read: dose_confirmed=${dose === null ? 'not mentioned' : dose}, foods=${JSON.stringify(foods)}, symptoms=${JSON.stringify(symptoms)}.`,
          {
            adherence: {
              type: 'noul',
              instructions: 'Did the parent clearly confirm taking the medicine without hesitation or contradiction?',
              criteria: { true: 'Clearly confirms taking the medicine', false: 'Denies, hesitates, has not taken, or is ambiguous' },
            },
          },
          tracker
        ),
        1800
      );
      if (typeof prism?.adherence?.noul === 'number') adherence = Number(prism.adherence.noul.toFixed(3));
    } catch {
      // Prism unavailable — deterministic result still stands
    } finally {
      prismMs = performance.now() - prismStart;
    }
  }
  const localizeStart = performance.now();

  // Slot tracking across the call
  const slots = session.slots;
  const doseMentioned = dose !== null || /(davai|dawa|goli|tablet|medicine|thyronorm|glycomet|telma|atorva|दवाई|दवा|गोली|मेडिसिन|மாத்திரை|மருந்து)/i.test(utterance);
  if (dose === true) slots.dose_checked = true;
  else if (dose === false) slots.dose_checked = true; // explicitly not taken — answer given, ask food next
  else if (slots.dose_checked) slots.dose_checked = true;
  if (foods.length > 0 || skippedMeal || /(nashta|breakfast|khaya|khana|chai|tea|coffee|doodh|roti|dosa|idli|rice|water|paani|nothing|kuch nahi|नाश्ता|खाया|चाय|காலை|சாப்பிட)/i.test(utterance)) slots.food_checked = true;
  if (reportedPillCount !== null) slots.pills_checked = true;
  void doseMentioned;

  const nextSlot = !slots.dose_checked ? 'dose' : !slots.food_checked ? 'food' : !slots.pills_checked ? 'pills' : 'done';

  // ---- Compose the exact guidance the agent should convey ----
  const guidanceEnParts = [];
  const guidanceLocalParts = [];
  const severity = triage.triage_level;

  if (severity === 'RED') {
    guidanceEnParts.push(triage.action_en);
    const localRed = await localizeForParent(triage.action_en, langCode, { hindi: triage.action_hi });
    guidanceLocalParts.push(localRed);
  } else {
    if (severity === 'AMBER') {
      guidanceEnParts.push(triage.action_en);
      const localAmber = await localizeForParent(triage.action_en, langCode, { hindi: triage.action_hi });
      guidanceLocalParts.push(localAmber);
    }
    // Food-drug conflicts: primary guidance first (one per unique rule)
    const seenRule = new Set();
    for (const fc of foodConflicts) {
      const k = `${fc.rule_id}::${fc.medication}`;
      if (seenRule.has(k)) continue;
      seenRule.add(k);
      guidanceEnParts.push(`${fc.food_label} with ${fc.medication}: ${fc.guidance_given}`);
      const local = await localizeForParent(fc.guidance_given, langCode, { hindi: fc.guidance_hi });
      guidanceLocalParts.push(local);
    }
    if (ledger.pill_discrepancy_flagged) {
      const en = `The strip has ${ledger.reported_pill_count} pills left, but after today's dose it should have about ${ledger.expected_pill_count}. Some earlier doses may have been missed — I have informed ${caregiver}.`;
      const hi = `पत्ते में ${ledger.reported_pill_count} गोली बची हैं जबकि आज की गोली के बाद लगभग ${ledger.expected_pill_count} होनी चाहिए थीं — शायद कोई गोली छूटी है, मैंने ${caregiver} को बता दिया है।`;
      guidanceEnParts.push(en);
      guidanceLocalParts.push(await localizeForParent(en, langCode, { hindi: hi }));
    }
    if (guidanceLocalParts.length === 0 && dose === false) {
      const en = `No problem — ${targetMed.brand_name} has not been taken yet. Tell me whenever you take it, and I will let ${caregiver} know.`;
      const hi = `कोई बात नहीं माँ, ${targetMed.brand_name} की गोली अभी नहीं ली गई — जब भी लें मुझे बता दीजिएगा, मैं ${caregiver} को बता दूँगी।`;
      guidanceEnParts.push(en);
      guidanceLocalParts.push(await localizeForParent(en, langCode, { hindi: hi }));
    }
  }

  const guidanceEn = guidanceEnParts.join(' ');
  const guidanceLocal = guidanceLocalParts.join(' ');
  const followUpLocal = await suggestedQuestion(nextSlot, langCode);
  const followUpEn = SUGGESTED_QUESTIONS[nextSlot]?.en || SUGGESTED_QUESTIONS.done.en;
  const localizeMs = performance.now() - localizeStart;
  const totalToolMs = performance.now() - toolStart;

  let instruction;
  if (severity === 'RED') {
    instruction = [
      `URGENT RED ALERT (severity=RED).`,
      `Say this now, calmly and firmly, in ${langName}: "${guidanceLocal || guidanceEn}"`,
      `Then tell ${parentShort} that ${caregiver} is being alerted right away and that she should call 108 if she feels worse. Do NOT ask routine questions. Stay on the call, calm and reassuring.`,
    ].join(' ');
  } else {
    const bits = [];
    bits.push(`Tool check complete (not for reading aloud).`);
    bits.push(guidanceLocal
      ? `Safety guidance to convey now, warmly and faithfully in ${langName}: "${guidanceLocal}". Do not add any other medical advice.`
      : `No safety issue on this turn — acknowledge her warmly in ${langName}.`);
    bits.push(`Next step (${nextSlot}): ${nextSlot === 'done' ? 'all check-in points are covered — close the call warmly and say you will update the family.' : `ask: ${followUpEn}`} Suggested ${langName} line: "${followUpLocal}"`);
    instruction = bits.join(' ');
  }

  // ---- Persist session + household state ----
  session.language_code = langCode;
  session.dose_confirmed = session.dose_confirmed || doseConfirmed;
  session.reported_pill_count = ledger.reported_pill_count ?? session.reported_pill_count;
  session.expected_pill_count = ledger.expected_pill_count;
  session.pill_discrepancy_flagged = session.pill_discrepancy_flagged || ledger.pill_discrepancy_flagged;
  session.discrepancy_note = ledger.discrepancy_note || session.discrepancy_note;
  session.foods_reported = [...new Set([...(session.foods_reported || []), ...foods])];
  session.symptoms_reported = [...new Set([...(session.symptoms_reported || []), ...symptoms])];
  session.food_conflicts = foodConflicts.length ? foodConflicts : session.food_conflicts;
  const prevLevel = session.triage?.triage_level;
  if (!session.triage || severity === 'RED' || (severity === 'AMBER' && prevLevel !== 'RED')) {
    session.triage = triage;
  }
  if (typeof adherence === 'number') session.adherence_confidence = adherence;
  if (guidanceEn) session.guidance_spoken.push(guidanceEn);
  session.turns.push({
    ts: new Date().toISOString(),
    utterance,
    language_code: langCode,
    dose_confirmed: dose,
    reported_pill_count: reportedPillCount,
    foods,
    symptoms,
    skipped_meal: skippedMeal,
    severity,
    next_slot: nextSlot,
    adherence,
    guidance_en: guidanceEn,
  });

  const metric = (m, v) => {
    if (!session.metrics[m]) session.metrics[m] = [];
    session.metrics[m].push(Math.max(0.1, v));
  };
  metric('safety_brain_ms', safetyMs);
  metric('tool_check_ms', totalToolMs);
  if (prismMs !== null) metric('prism_gate_ms', prismMs);
  if (localizeMs > 0) metric('localize_ms', localizeMs);
  state.last_pipeline_slip = {
    mode: hasSarvamKey() ? 'live_sarvam_agent' : 'local_demo',
    safety_brain_ms: Math.max(1, Math.round(safetyMs)),
    tool_check_ms: Math.max(1, Math.round(totalToolMs)),
    ...(adherence !== null && prismMs !== null ? { prism_gate_ms: Math.max(1, Math.round(prismMs)) } : {}),
    ...(localizeMs > 0 ? { localize_ms: Math.max(1, Math.round(localizeMs)) } : {}),
  };

  if (severity !== 'GREEN') {
    state.last_triage = triage;
    const todayEntry = state.drift_timeline[state.drift_timeline.length - 1];
    if (todayEntry) {
      todayEntry.status = severity;
      todayEntry.symptoms = [...new Set([...todayEntry.symptoms, ...symptoms])];
      todayEntry.note = guidanceEn || triage.action_en;
    }
  }

  // Zero-cost audit trail: one concise line per agent tool call (no utterance/PII) in the server log.
  try {
    console.log(
      `[med_safety_check] session=${session.id} ts=${new Date().toISOString()} severity=${severity} next=${nextSlot} ` +
        `dose=${dose === null ? 'unknown' : dose} ms=${Math.round(totalToolMs)} calls=${session.turns.length}`
    );
  } catch {
    // logging must never break the tool response
  }

  return {
    status: 200,
    data: {
      severity,
      next_slot: nextSlot,
      guidance_en: guidanceEn,
      guidance_local: guidanceLocal,
      suggested_question_local: followUpLocal,
      flags: {
        food_conflict: foodConflicts.length > 0,
        pill_discrepancy: Boolean(ledger.pill_discrepancy_flagged),
        dose_confirmed: doseConfirmed,
        dose_reported: dose,
        triage_level: severity,
      },
      instruction,
    },
  };
}

/** Finalize a live SDK call into the family dashboard call log (with real English translation). */
async function finalizeCallSession(session) {
  ensureTodayState();
  const transcript = session.transcript || [];
  const userLines = transcript.filter((t) => t.role === 'user' && t.content).map((t) => t.content);
  const botLines = transcript.filter((t) => t.role === 'bot' && t.content).map((t) => t.content);
  if (!session.turns?.length && !userLines.length) {
    // Nothing was said (e.g. mic denied, connect failed): drop the session without writing a fake log.
    liveCallSessions.delete(session.id);
    return null;
  }

  const rawUtterance = userLines.join(' | ').slice(0, 1800);
  let translatedUtterance = '';
  let translateCallMs = null;
  if (rawUtterance && hasSarvamKey()) {
    const tr = createPipelineTracker();
    try {
      translatedUtterance = await translateToEnglish(rawUtterance, session.language_code || 'hi-IN', tr);
      translateCallMs = tr.slip.mayura_translate_ms ?? null;
    } catch {
      translatedUtterance = '';
    }
  }

  const triage = session.triage || evaluateSymptomTriage([], state.medications, { driftHistory: state.drift_timeline });
  const parts = [];
  if (translatedUtterance) parts.push(`Parent said (translated): "${translatedUtterance}".`);
  parts.push(`${state.medications[0]?.brand_name || 'Medicine'} ${session.dose_confirmed ? 'confirmed taken' : 'not confirmed taken'}.`);
  if (session.food_conflicts?.length > 0) {
    const fc = session.food_conflicts[0];
    parts.push(`Food-drug alert: ${fc.food_label} + ${fc.medication} (${fc.guidance_given}).`);
  }
  if (session.pill_discrepancy_flagged) parts.push(session.discrepancy_note || `Pill count discrepancy flagged.`);
  if (triage.triage_level !== 'GREEN') parts.push(`${triage.triage_level} Triage: ${triage.action_en}`);

  // Honest, measured pipeline timings for this call (averages of real tool calls + real summary translation).
  const avgMetric = (arr) => (Array.isArray(arr) && arr.length ? Math.max(1, Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)) : null);
  const startedMs = new Date(session.started_at).getTime();
  const callDurationMs = Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : 0;
  const pipelineSlip = {
    mode: 'live_sarvam_agent',
    call_duration_ms: callDurationMs,
    tool_calls: session.turns?.length || 0,
  };
  for (const key of ['safety_brain_ms', 'prism_gate_ms', 'localize_ms', 'tool_check_ms']) {
    const v = avgMetric(session.metrics?.[key]);
    if (v !== null) pipelineSlip[key] = v;
  }
  if (translateCallMs !== null) pipelineSlip.summary_translate_ms = Math.max(1, Math.round(translateCallMs));

  const logEntry = {
    log_id: `call_log_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    language: session.language_code || 'hi-IN',
    scenario: 'Live voice check-in',
    parent_utterance: rawUtterance || '(no speech captured)',
    parent_utterance_en: translatedUtterance || null,
    assistant_reply: botLines[botLines.length - 1] || '',
    dose_confirmed: Boolean(session.dose_confirmed),
    adherence_confidence: typeof session.adherence_confidence === 'number' ? session.adherence_confidence : null,
    adherence_measured: typeof session.adherence_confidence === 'number',
    reported_pill_count: session.reported_pill_count,
    expected_pill_count: session.expected_pill_count,
    pill_discrepancy_flagged: Boolean(session.pill_discrepancy_flagged),
    foods_reported: session.foods_reported || [],
    food_conflicts_triggered: session.food_conflicts || [],
    symptoms_reported: session.symptoms_reported || [],
    triage_level: triage.triage_level,
    triage_detail: triage,
    english_summary: parts.join(' '),
    transcript: transcript.slice(-60),
    source: 'sarvam_voice_agents_sdk',
    audio_b64: null,
    pipeline_slip: pipelineSlip,
  };
  state.call_logs.unshift(logEntry);
  state.last_pipeline_slip = logEntry.pipeline_slip;
  liveCallSessions.delete(session.id);
  return logEntry;
}

/** POST /api/agent/event — browser-side call lifecycle (start / transcript message / end). */
async function handleAgentEvent(body = {}) {
  ensureTodayState();
  const type = String(body.type || '').toLowerCase();
  const sessionId = body.session_id || 'default';
  if (type === 'start') {
    const s = getOrCreateCallSession(sessionId, resolveLangCode(body.language_code, state.profile.language_code || 'hi-IN'));
    state.live_call_session = s.id;
    return { status: 200, data: { ok: true, session_id: s.id } };
  }
  if (type === 'message') {
    const s = getOrCreateCallSession(sessionId, resolveLangCode(body.language_code, state.profile.language_code || 'hi-IN'));
    const role = body.role === 'user' || body.role === 'USER' ? 'user' : 'bot';
    const content = String(body.content || '').trim().slice(0, 1200);
    if (content) {
      const last = s.transcript[s.transcript.length - 1];
      if (!last || last.role !== role || last.content !== content) {
        s.transcript.push({ role, content, ts: new Date().toISOString() });
      }
    }
    return { status: 200, data: { ok: true } };
  }
  if (type === 'end') {
    const s = liveCallSessions.get(String(sessionId || '').replace(/[^a-zA-Z0-9_\-:]/g, '').slice(0, 64)) || liveCallSessions.get('default');
    if (!s) return { status: 200, data: { ok: true, ended: false } };
    // The browser sends the full SDK transcript on hangup so summaries/translations use the exact dialogue.
    if (Array.isArray(body.transcript)) {
      s.transcript = body.transcript
        .map((t) => ({
          role: t?.role === 'user' || t?.role === 'USER' ? 'user' : 'bot',
          content: String(t?.content || '').trim().slice(0, 1200),
          ts: t?.ts || new Date().toISOString(),
        }))
        .filter((t) => t.content)
        .slice(-80);
    }
    const logEntry = await finalizeCallSession(s);
    state.live_call_session = null;
    return { status: 200, data: { ok: true, ended: Boolean(logEntry), log: logEntry, state: getDashboardPayload() } };
  }
  return { status: 400, data: { error: 'Unknown event type. Use start | message | end.' } };
}

/** Snapshot of the in-progress live SDK call for the family dashboard / call screen. */
function getLiveCallSummary() {
  const id = state.live_call_session;
  if (!id) return { active: false };
  const s = liveCallSessions.get(String(id));
  if (!s) return { active: false };
  const startedMs = new Date(s.started_at).getTime();
  if (Number.isFinite(startedMs) && Date.now() - startedMs > 15 * 60 * 1000) {
    // Abandoned call (tab closed / network dropped): never show it as live forever.
    liveCallSessions.delete(s.id);
    state.live_call_session = null;
    return { active: false };
  }
  const userLines = (s.transcript || []).filter((t) => t.role === 'user');
  const botLines = (s.transcript || []).filter((t) => t.role === 'bot');
  return {
    active: true,
    session_id: s.id,
    started_at: s.started_at,
    language_code: s.language_code,
    last_user_line: userLines[userLines.length - 1]?.content || '',
    last_bot_line: botLines[botLines.length - 1]?.content || '',
    turns: (s.turns || []).slice(-5),
    triage_level: s.triage?.triage_level || 'GREEN',
    foods_reported: s.foods_reported || [],
    symptoms_reported: s.symptoms_reported || [],
    dose_confirmed: Boolean(s.dose_confirmed),
    reported_pill_count: s.reported_pill_count,
    expected_pill_count: s.expected_pill_count,
    pill_discrepancy_flagged: Boolean(s.pill_discrepancy_flagged),
    food_conflicts: (s.food_conflicts || []).slice(-3),
    adherence_confidence: s.adherence_confidence,
  };
}

function getDashboardPayload() {
  ensureTodayState();
  const enrichedMeds = state.medications.map(enrichMedication);
  const duplicateSalts = detectDuplicateSalts(enrichedMeds);
  const whatsappRefill = buildWhatsAppChemistLink(state.profile, enrichedMeds);
  const clinicalBrief = generateClinicalHandoffBrief({ ...state, medications: enrichedMeds });

  return {
    profile: state.profile,
    live_call: getLiveCallSummary(),
    medications: enrichedMeds,
    duplicate_salt_alerts: [...duplicateSalts, ...state.duplicate_salt_alerts],
    drift_timeline: state.drift_timeline,
    call_logs: state.call_logs,
    last_triage: state.last_triage,
    last_pipeline_slip: state.last_pipeline_slip,
    whatsapp_refill: whatsappRefill,
    clinical_brief: clinicalBrief,
    languages: SUPPORTED_LANGUAGES,
    prebaked_scenarios: Object.values(PREBAKED_SCENARIOS).map(({ id, title, badge, language_code }) => ({
      id,
      title,
      badge,
      language_code,
    })),
    system_status: {
      sarvam_live_key: hasSarvamKey(),
      voice_agent_live: hasVoiceAgentConfig(),
      live_credits_remaining: Math.max(0, DAILY_LIVE_CALL_LIMIT - creditLedger.total),
      daily_live_limit: DAILY_LIVE_CALL_LIMIT,
    },
  };
}

export async function handleApiRequest(method, pathname, body = {}, clientIp = '127.0.0.1', headers = {}) {
  // 1. Health check
  if (method === 'GET' && pathname === '/api/health') {
    return {
      status: 200,
      data: { ok: true, app: 'DawaiSaathi', sarvam_live_key: hasSarvamKey(), timestamp: new Date().toISOString() },
    };
  }

  // 2. Dashboard state
  if (method === 'GET' && pathname === '/api/dashboard/state') {
    return { status: 200, data: getDashboardPayload() };
  }

  // 3. Reset demo state
  if (method === 'POST' && pathname === '/api/demo/reset') {
    liveCallSessions.clear();
    state = createInitialHouseholdState();
    return { status: 200, data: { reset: true, state: getDashboardPayload() } };
  }

  // 4. Update profile settings (language, family voice toggle)
  if (method === 'POST' && pathname === '/api/profile/update') {
    if (body.language_code) {
      const lang = SUPPORTED_LANGUAGES.find((l) => l.code === body.language_code);
      if (lang) {
        state.profile.language_code = lang.code;
        state.profile.language_name = lang.name;
      }
    }
    if (typeof body.family_voice_enabled === 'boolean') {
      state.profile.family_voice_enabled = body.family_voice_enabled;
    }
    return { status: 200, data: { profile: state.profile } };
  }

  // 5. POST /api/rx/parse — Document AI / Vision + Prism Blurry-OCR Refusal Gate + Duplicate-Salt Graph
  if (method === 'POST' && pathname === '/api/rx/parse') {
    const tracker = createPipelineTracker();
    const isScenario = body.scenario_id === 'blurry_duplicate_rx';
    const cap = checkCreditCap(clientIp, isScenario);

    let rawItems = [];
    if (isScenario) {
      rawItems = PREBAKED_SCENARIOS.blurry_duplicate_rx.parsed_items;
    } else if (hasSarvamKey() && cap.allowed && (body.image_base64 || body.raw_text)) {
      rawItems = await parsePrescriptionMedia(
        { imageBase64: body.image_base64, mimeType: body.mime_type, rawText: body.raw_text },
        tracker
      );
      // Verify OCR confidence with Sarvam Prism when live (typed noul question)
      try {
        const prism = await runPrismGates(
          `Prescription OCR items: ${JSON.stringify(rawItems)}`,
          {
            ocr_clear: {
              type: 'noul',
              instructions: 'Are all medication names, strengths and dosages on this prescription clearly legible and unambiguous, with no smudged or missing characters?',
              criteria: { true: 'All fields are clear and unambiguous', false: 'Any field is blurry, smudged, incomplete or ambiguous' },
            },
          },
          tracker
        );
        const ocrConfidence = prism?.ocr_clear?.noul;
        if (typeof ocrConfidence === 'number' && ocrConfidence < 0.6) {
          for (const item of rawItems) item.ocr_confidence = Math.min(Number(item.ocr_confidence) || 1, Number(ocrConfidence.toFixed(2)));
        }
      } catch {
        // Deterministic OCR gate still enforces strict refusal below
      }
    } else {
      // Deterministic text parser fallback (works with 0 API key)
      const txt = String(body.raw_text || 'Istamet 50/500, Janumet 50/500, Thyronorm 50 mcg');
      const parts = txt.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
      rawItems = parts.map((p, idx) => ({
        medication_id: `rx_local_${Date.now()}_${idx}`,
        brand_name: p.replace(/\d+.*$/, '').trim() || p,
        dose_display: (p.match(/\d[\d./\s]*(mg|mcg)?/i) || ['50 mg'])[0].trim(),
        dose_mg: parseFloat((p.match(/\d+(\.\d+)?/) || ['50'])[0]),
        schedule_times: ['08:00'],
        ocr_confidence: /\?|blur|unclear|smudg/i.test(p) ? 0.55 : 0.94,
      }));
    }

    const ocrGate = await tracker.measure('safety_brain_ms', () => evaluateOcrConfidenceGate(rawItems));
    const combinedForDupes = [...state.medications, ...ocrGate.items];
    const duplicateSalts = detectDuplicateSalts(combinedForDupes);

    state.last_pipeline_slip = {
      mode: isScenario ? 'cached_demo' : hasSarvamKey() && cap.allowed ? 'live_sarvam' : 'local_demo',
      ...tracker.slip,
    };

    return {
      status: 200,
      data: {
        parsed_items: ocrGate.items,
        any_ocr_blocked: ocrGate.any_blocked,
        blocked_count: ocrGate.blocked_count,
        duplicate_salt_collisions: duplicateSalts,
        raw_note: isScenario ? PREBAKED_SCENARIOS.blurry_duplicate_rx.raw_prescription_note : body.raw_text || 'Uploaded prescription image',
        pipeline_slip: state.last_pipeline_slip,
      },
    };
  }

  // 6. POST /api/rx/confirm — Save user-confirmed and edited medication schedule
  if (method === 'POST' && pathname === '/api/rx/confirm') {
    const confirmed = Array.isArray(body.medications) ? body.medications : [];
    for (const item of confirmed) {
      if (item.skip) continue;
      const clean = enrichMedication({
        ...item,
        medication_id: item.medication_id || `med_${crypto.randomBytes(3).toString('hex')}`,
        verified_by_user: true,
        period: item.period || 'morning',
        schedule_times: item.schedule_times?.length ? item.schedule_times : ['08:00'],
        taken_today: false,
      });
      const existingIdx = state.medications.findIndex((m) => m.brand_name.toLowerCase() === clean.brand_name.toLowerCase());
      if (existingIdx >= 0) state.medications[existingIdx] = { ...state.medications[existingIdx], ...clean };
      else state.medications.push(clean);
    }
    return { status: 200, data: { saved: true, state: getDashboardPayload() } };
  }

  // 7. POST /api/call/turn — Full Voice Check-In Pipeline (Live or Pre-Baked Scenario)
  if (method === 'POST' && pathname === '/api/call/turn') {
    const tracker = createPipelineTracker();
    const scenario = body.scenario_id ? PREBAKED_SCENARIOS[body.scenario_id] : null;
    const isCached = Boolean(scenario);
    const cap = checkCreditCap(clientIp, isCached);

    let transcript = body.transcript || '';
    let languageCode = body.language_code || state.profile.language_code || 'hi-IN';
    let extracted = null;
    let audioB64 = null;
    let adherenceConfidence = null;
    let adherenceMeasured = false;
    let replyLocal = '';
    let englishSummary = '';
    let parentUtteranceEn = null;

    if (scenario) {
      transcript = scenario.parent_utterance;
      languageCode = scenario.language_code;
      extracted = scenario.extracted;
      adherenceConfidence = typeof scenario.prism_adherence_confidence === 'number' ? scenario.prism_adherence_confidence : null;
      replyLocal = scenario.assistant_reply_local;
      englishSummary = scenario.assistant_reply_en;
    } else {
      // Live audio transcription via Sarvam Saaras v4 ASR
      if (body.audio_base64 && hasSarvamKey() && cap.allowed) {
        try {
          const asr = await transcribeSaaras(Buffer.from(body.audio_base64, 'base64'), body.mime_type || 'audio/wav', tracker);
          transcript = asr.transcript || transcript;
          if (asr.language_code && asr.language_code !== 'unknown') languageCode = asr.language_code;
        } catch (err) {
          return { status: 200, data: { asr_failed: true, error: `Sarvam Saaras ASR could not process audio (${err.message}). Please try speaking again.` } };
        }
        if (!transcript || !transcript.trim()) {
          return { status: 200, data: { asr_failed: true, error: 'No speech detected in recording. Please tap Speak, talk clearly for 2-3 seconds, then tap Stop & Send.' } };
        }
      }

      if (hasSarvamKey() && cap.allowed && transcript) {
        const heuristic = heuristicExtractFromText(transcript);
        try {
          const llm = await extractStructuredEntities(transcript, languageCode, tracker);
          // Defense-in-depth: union LLM semantic extraction with deterministic keyword safety net
          const llmDose = llm.dose_confirmed === true || llm.dose_confirmed === false ? llm.dose_confirmed : null;
          // Keyword net is conservative: an explicit "nahi li / bhool gayi" always wins over an LLM "yes".
          const doseMerged = heuristic.dose_confirmed === false ? false : llmDose === true ? true : llmDose === false ? false : heuristic.dose_confirmed === true;
          extracted = {
            ...llm,
            dose_confirmed: doseMerged,
            foods_reported: [...new Set([...(llm.foods_reported || []), ...(heuristic.foods_reported || [])])],
            symptoms_reported: [...new Set([...(llm.symptoms_reported || []), ...(heuristic.symptoms_reported || [])])],
            skipped_meal: Boolean(llm.skipped_meal || heuristic.skipped_meal),
            reported_pill_count: llm.reported_pill_count ?? heuristic.reported_pill_count,
          };
        } catch {
          extracted = { ...heuristic, dose_confirmed: heuristic.dose_confirmed === true };
        }
        try {
          const prism = await runPrismGates(
            `Parent said: "${transcript}". Extracted: ${JSON.stringify(extracted)}`,
            {
              adherence: {
                type: 'noul',
                instructions: 'Did the parent clearly confirm taking the medicine without hesitation or contradiction?',
                criteria: { true: 'Clearly confirms taking the medicine', false: 'Denies, hesitates, has not taken, or is ambiguous' },
              },
            },
            tracker
          );
          const score = prism?.adherence?.noul;
          if (typeof score === 'number') {
            adherenceConfidence = Number(score.toFixed(2));
            adherenceMeasured = true;
          }
        } catch {
          // Prism unavailable — keep the neutral default confidence, kernel result still stands
        }
      } else {
        extracted = await tracker.measure('local_extract_ms', async () => {
          const h = heuristicExtractFromText(transcript);
          return { ...h, dose_confirmed: h.dose_confirmed === true };
        });
      }
    }

    // DETERMINISTIC SAFETY BRAIN (Zero LLM Math!)
    const targetMedId = body.medication_id || scenario?.medication_id || state.medications[0]?.medication_id;
    const medIdx = Math.max(0, state.medications.findIndex((m) => m.medication_id === targetMedId));
    const targetMed = state.medications[medIdx];

    const safetyResult = await tracker.measure('safety_brain_ms', () => {
      const foodConflicts = evaluateFoodDrugConflicts(extracted.foods_reported || [], state.medications);
      // Idempotent daily ledger: only decrement the strip when today's dose is confirmed for the first time.
      const newlyTaken = Boolean(extracted.dose_confirmed) && !targetMed.taken_today;
      const ledger = reconcileBlisterLedger(targetMed, {
        doseConfirmed: newlyTaken,
        reportedPillCount: extracted.reported_pill_count,
      });
      const triage = evaluateSymptomTriage(extracted.symptoms_reported || [], state.medications, {
        skippedMeal: Boolean(extracted.skipped_meal),
        driftHistory: state.drift_timeline,
      });
      return { foodConflicts, ledger, triage };
    });

    // Update medication state deterministically
    state.medications[medIdx] = {
      ...safetyResult.ledger.updated_medication,
      taken_today: Boolean(extracted.dose_confirmed) || targetMed.taken_today,
    };

    // Compose grounded reply if not pre-baked (prioritizing targetMed conflicts & missed-dose warmth)
    const primaryConflict =
      safetyResult.foodConflicts.find((c) => c.medication.toLowerCase() === targetMed.brand_name.toLowerCase()) ||
      safetyResult.foodConflicts[0] ||
      null;

    // Track natural 1-question-at-a-time conversation slots across turns
    const prevSlots = body.call_slots || { dose_checked: false, food_checked: false, pills_checked: false };
    const nextSlots = {
      dose_checked: Boolean(prevSlots.dose_checked || extracted.dose_confirmed || /(nahi li|didn't take|forgot|bhool|not taken|missed|le li|liya|took|potten|kheyechi)/i.test(transcript)),
      food_checked: Boolean(prevSlots.food_checked || (extracted.foods_reported && extracted.foods_reported.length > 0) || extracted.skipped_meal || /(nashta|breakfast|khaya|khana|chai|tea|coffee|doodh|roti|dosa|idli|rice|water|paani|nothing|kuch nahi)/i.test(transcript)),
      pills_checked: Boolean(prevSlots.pills_checked || extracted.reported_pill_count !== null),
    };
    const nextSlotToAsk = !nextSlots.dose_checked
      ? 'dose'
      : !nextSlots.food_checked
        ? 'food'
        : !nextSlots.pills_checked
          ? 'pills'
          : 'done';

    if (!replyLocal) {
      const safetyFacts = [];
      const fallbackPieces = [];
      if (safetyResult.triage.triage_level === 'RED') {
        safetyFacts.push(safetyResult.triage.action_en);
        fallbackPieces.push(safetyResult.triage.action_hi);
      } else {
        if (primaryConflict) {
          safetyFacts.push(`${primaryConflict.food_label} + ${primaryConflict.medication}: ${primaryConflict.guidance_given}`);
          fallbackPieces.push(primaryConflict.guidance_hi);
        }
        if (safetyResult.ledger.pill_discrepancy_flagged) {
          safetyFacts.push(`Strip has ${safetyResult.ledger.reported_pill_count} pills left instead of ${safetyResult.ledger.expected_pill_count} — gently mention you informed the family.`);
          fallbackPieces.push(`पत्ते में ${safetyResult.ledger.reported_pill_count} गोली बची है जबकि ${safetyResult.ledger.expected_pill_count} होनी चाहिए थीं — मैंने परिवार को प्यार से बता दिया है।`);
        }
        if (safetyFacts.length === 0 && !extracted.dose_confirmed) {
          safetyFacts.push(`She has not taken ${targetMed.brand_name} yet — be reassuring, do not scold, and say you will note it whenever she takes it.`);
          fallbackPieces.push(`कोई बात नहीं माँ, ${targetMed.brand_name} अभी नोट नहीं की है — जब भी लें मुझे बता दीजिएगा, और किसी भी शंका पर डॉक्टर से पूछ लें।`);
        }
      }

      if (hasSarvamKey() && cap.allowed && !isCached) {
        try {
          replyLocal = await generateConversationalReply(
            {
              languageCode,
              parentName: state.profile.parent_name,
              targetMedName: targetMed.brand_name,
              history: Array.isArray(body.conversation_history) ? body.conversation_history : [],
              parentUtterance: transcript,
              safetyFacts,
              nextSlot: nextSlotToAsk,
              isRedEmergency: safetyResult.triage.triage_level === 'RED',
            },
            tracker
          );
        } catch {
          replyLocal = fallbackPieces.join(' ');
        }
      }
      if (!replyLocal) {
        replyLocal = fallbackPieces.length
          ? fallbackPieces.join(' ')
          : `बहुत बढ़िया माँ! ${targetMed.brand_name} की गोली नोट कर ली है। अपना ख्याल रखें।`;
      }
    }

    if (!englishSummary) {
      const parts = [];
      if (hasSarvamKey() && cap.allowed && !isCached) {
        try {
          const translated = await translateToEnglish(transcript, languageCode, tracker);
          if (translated && translated.trim() && translated.trim() !== transcript.trim()) {
            parentUtteranceEn = translated.trim();
            parts.push(`Parent said: "${parentUtteranceEn}".`);
          }
        } catch {
          // translation is best-effort; the structured summary below still stands
        }
      }
      parts.push(`${targetMed.brand_name} ${extracted.dose_confirmed ? 'confirmed taken' : 'not confirmed taken'}.`);
      if (safetyResult.foodConflicts.length > 0) {
        parts.push(`Food-drug alert: ${safetyResult.foodConflicts[0].food_label} + ${safetyResult.foodConflicts[0].medication} (${safetyResult.foodConflicts[0].guidance_given}).`);
      }
      if (safetyResult.ledger.pill_discrepancy_flagged) {
        parts.push(safetyResult.ledger.discrepancy_note);
      }
      if (safetyResult.triage.triage_level !== 'GREEN') {
        parts.push(`${safetyResult.triage.triage_level} triage: ${safetyResult.triage.action_en}`);
      }
      englishSummary = parts.join(' ');
    }

    // Synthesize Bulbul native-language audio for the reply (cached for repeated pre-baked scenario lines).
    if (hasSarvamKey() && cap.allowed && replyLocal) {
      const cacheKey = `${languageCode}::${replyLocal}`;
      if (ttsCache.has(cacheKey)) {
        audioB64 = ttsCache.get(cacheKey);
      } else {
        try {
          const tts = await synthesizeBulbul(replyLocal, languageCode, tracker);
          audioB64 = tts.audio_b64;
          if (audioB64 && isCached) ttsCache.set(cacheKey, audioB64);
        } catch {
          // TTS unavailable — the reply text and summary still succeed
        }
      }
    }

    const slip = {
      mode: isCached ? 'cached_demo' : hasSarvamKey() && cap.allowed ? 'live_sarvam' : 'local_demo',
      ...tracker.slip,
    };

    const logEntry = {
      log_id: `call_log_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      language: languageCode,
      scenario: scenario?.title || 'Live voice check-in',
      parent_utterance: transcript,
      parent_utterance_en: parentUtteranceEn,
      assistant_reply: replyLocal,
      dose_confirmed: Boolean(extracted.dose_confirmed),
      adherence_confidence:
        adherenceConfidence === null ? null : safetyResult.ledger.pill_discrepancy_flagged ? Math.min(adherenceConfidence, 0.65) : adherenceConfidence,
      adherence_measured: isCached ? false : adherenceMeasured,
      reported_pill_count: safetyResult.ledger.reported_pill_count,
      expected_pill_count: safetyResult.ledger.expected_pill_count,
      pill_discrepancy_flagged: safetyResult.ledger.pill_discrepancy_flagged,
      foods_reported: extracted.foods_reported || [],
      food_conflicts_triggered: safetyResult.foodConflicts,
      symptoms_reported: extracted.symptoms_reported || [],
      triage_level: safetyResult.triage.triage_level,
      triage_detail: safetyResult.triage,
      english_summary: englishSummary,
      audio_b64: audioB64,
      pipeline_slip: slip,
    };

    state.call_logs.unshift(logEntry);
    state.last_pipeline_slip = slip;
    if (safetyResult.triage.triage_level !== 'GREEN') {
      state.last_triage = safetyResult.triage;
      const todayEntry = state.drift_timeline[state.drift_timeline.length - 1];
      if (todayEntry) {
        todayEntry.status = safetyResult.triage.triage_level;
        todayEntry.symptoms = [...new Set([...todayEntry.symptoms, ...(extracted.symptoms_reported || [])])];
        todayEntry.note = englishSummary;
      }
    }

    return {
      status: 200,
      data: {
        log: logEntry,
        triage: safetyResult.triage,
        food_conflicts: safetyResult.foodConflicts,
        ledger: safetyResult.ledger,
        call_slots: nextSlots,
        next_slot: nextSlotToAsk,
        state: getDashboardPayload(),
      },
    };
  }

  // 8. POST /api/triage/symptom — "Tabiyat Theek Nahi" Non-Diagnostic Triage + Clinical Brief
  if (method === 'POST' && pathname === '/api/triage/symptom') {
    const tracker = createPipelineTracker();
    const symptoms = Array.isArray(body.symptoms) ? body.symptoms : [body.symptom_text || ''];
    const triage = await tracker.measure('safety_brain_ms', () =>
      evaluateSymptomTriage(symptoms, state.medications, {
        skippedMeal: Boolean(body.skipped_meal),
        driftHistory: state.drift_timeline,
      })
    );
    state.last_triage = triage;
    const todayEntry = state.drift_timeline[state.drift_timeline.length - 1];
    if (todayEntry) {
      todayEntry.status = triage.triage_level;
      todayEntry.symptoms = [...new Set([...todayEntry.symptoms, ...symptoms.filter(Boolean)])];
      todayEntry.note = triage.action_en;
    }
    state.last_pipeline_slip = { mode: 'local_deterministic', ...tracker.slip };
    return {
      status: 200,
      data: {
        triage,
        clinical_brief: generateClinicalHandoffBrief(state),
        pipeline_slip: state.last_pipeline_slip,
        state: getDashboardPayload(),
      },
    };
  }

  // 9. POST /api/refill/confirm — Confirm chemist purchase & clear persistent refill flag
  if (method === 'POST' && pathname === '/api/refill/confirm') {
    const idx = state.medications.findIndex((m) => m.medication_id === body.medication_id);
    if (idx < 0) return { status: 404, data: { error: 'Medication not found' } };
    state.medications[idx] = confirmRefillPurchase(state.medications[idx], body.packs_added || 1);
    return { status: 200, data: { confirmed: true, medication: state.medications[idx], state: getDashboardPayload() } };
  }

  // 9b. POST /api/tts — Real Sarvam Bulbul v4 Flash native voice synthesis (for greetings & replays)
  if (method === 'POST' && pathname === '/api/tts') {
    const text = String(body.text || '').trim();
    const languageCode = body.language_code || state.profile.language_code || 'hi-IN';
    if (!text) return { status: 400, data: { error: 'text required' } };
    const cacheKey = `${languageCode}::${text}`;
    if (ttsCache.has(cacheKey)) {
      return { status: 200, data: { audio_b64: ttsCache.get(cacheKey), cached: true, model: 'bulbul:v4-flash' } };
    }
    if (!hasSarvamKey()) return { status: 200, data: { audio_b64: null, mode: 'no_key' } };
    const tracker = createPipelineTracker();
    try {
      const tts = await synthesizeBulbul(text, languageCode, tracker);
      if (tts.audio_b64) ttsCache.set(cacheKey, tts.audio_b64);
      return { status: 200, data: { audio_b64: tts.audio_b64, model: tts.model, pipeline_slip: tracker.slip } };
    } catch (err) {
      return { status: 200, data: { audio_b64: null, error: err.message } };
    }
  }

  // 10a. GET /api/voice/agent-config — public Voice Agents config + call variables for the Web SDK
  if (method === 'GET' && pathname === '/api/voice/agent-config') {
    const pub = getPublicVoiceAgentConfig();
    return {
      status: 200,
      data: {
        ...pub,
        agent_variables: buildAgentVariables(),
        parent: {
          parent_name: state.profile.parent_name,
          language_code: state.profile.language_code,
          language_name: state.profile.language_name,
        },
      },
    };
  }

  // 10b. POST /api/agent/tool/check — mid-call deterministic safety tool for the Sarvam Voice Agent
  if (method === 'POST' && pathname === '/api/agent/tool/check') {
    return handleAgentToolCheck(body, headers || {});
  }

  // 10c. POST /api/agent/event — call lifecycle + transcript capture for the SDK call screen
  if (method === 'POST' && pathname === '/api/agent/event') {
    return handleAgentEvent(body);
  }

  // 10. POST /api/voice/agent-url — Sarvam Voice Agents Web SDK session URL
  if (method === 'POST' && pathname === '/api/voice/agent-url') {
    const tracker = createPipelineTracker();
    try {
      const res = await getVoiceAgentCallUrl(tracker);
      return { status: 200, data: { ...res, pipeline_slip: tracker.slip } };
    } catch (err) {
      return { status: 200, data: { configured: false, mode: 'unavailable', note: err.message } };
    }
  }

  // 11. POST /api/voice/clone-sample — Consented Family Voice Mode (Content Studio)
  if (method === 'POST' && pathname === '/api/voice/clone-sample') {
    if (!body.consent_confirmed) {
      return { status: 400, data: { error: 'Explicit speaker consent is mandatory before cloning a family voice.' } };
    }
    const tracker = createPipelineTracker();
    const sampleLine =
      body.sample_text ||
      'Maa, nashte ke pehle thyroid wali goli le lena, aur 45 minute baad hi chai peena!';
    let audioB64 = null;
    let cloneError = null;
    if (hasSarvamKey() && body.ref_audio_base64) {
      try {
        audioB64 = await cloneFamilyVoice(
          Buffer.from(body.ref_audio_base64, 'base64'),
          sampleLine,
          state.profile.language_code,
          tracker
        );
      } catch (err) {
        cloneError = err.message;
      }
    } else {
      cloneError = 'A reference voice recording is required to clone a family voice.';
    }
    const enabled = Boolean(audioB64);
    if (enabled) {
      state.profile.family_voice_enabled = true;
      state.profile.family_voice_label = `${body.speaker_name || state.profile.child_name} — Consented Voice Active`;
    }
    return {
      status: 200,
      data: {
        enabled,
        consent_verified: true,
        audio_stored: false,
        sample_line: sampleLine,
        audio_b64: audioB64,
        error: cloneError,
        pipeline_slip: tracker.slip,
        profile: state.profile,
      },
    };
  }

  return { status: 404, data: { error: `Unknown route: ${method} ${pathname}` } };
}
