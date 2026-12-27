// Unified 9-Product Sarvam AI Client with 4-second Token Factory Failover & Pipeline Slip Telemetry.
// Keys remain strictly server-side.

const BASE = () => process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai';
const FAILOVER_MS = Number(process.env.SARVAM_FAILOVER_MS || 4000);

export const SUPPORTED_LANGUAGES = [
  { code: 'hi-IN', short: 'hi', name: 'Hindi', native: 'हिन्दी', speaker: 'ritu_hi_customer_warm' },
  { code: 'as-IN', short: 'as', name: 'Assamese', native: 'অসমীয়া', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'bn-IN', short: 'bn', name: 'Bengali', native: 'বাংলা', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'ta-IN', short: 'ta', name: 'Tamil', native: 'தமிழ்', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'mr-IN', short: 'mr', name: 'Marathi', native: 'मराठी', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'te-IN', short: 'te', name: 'Telugu', native: 'తెలుగు', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'kn-IN', short: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'gu-IN', short: 'gu', name: 'Gujarati', native: 'ગુજરાતી', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'ml-IN', short: 'ml', name: 'Malayalam', native: 'മലയാളം', speaker: 'ishita_enhi_customer_expressive' },
  { code: 'pa-IN', short: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', speaker: 'ishita_enhi_customer_expressive' },
];

export const hasSarvamKey = () => Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim().length > 6);

const getVoiceAgentCreds = () => ({
  key: process.env.SARVAM_AGENT_KEY || process.env.SARVAM_AGENTS_KEY || '',
  org: process.env.SARVAM_AGENT_ORG || process.env.SARVAM_ORG_ID || '',
  workspace: process.env.SARVAM_AGENT_WORKSPACE || process.env.SARVAM_WORKSPACE_ID || '',
  appId: process.env.SARVAM_AGENT_APP_ID || process.env.SARVAM_AGENT_ID || '',
  version: Number(process.env.SARVAM_AGENT_VERSION || 0) || null,
});

/** Public (non-secret) Voice Agents config the browser needs to open a call via the Web SDK. */
export function getPublicVoiceAgentConfig() {
  const c = getVoiceAgentCreds();
  return {
    enabled: Boolean(c.key && c.org && c.workspace && c.appId),
    org_id: c.org,
    workspace_id: c.workspace,
    app_id: c.appId,
    version: c.version,
    proxy_base: '/api/sarvam-runtime/',
  };
}

export const hasVoiceAgentConfig = () => {
  const c = getVoiceAgentCreds();
  return Boolean(c.key && c.org && c.workspace && c.appId);
};

/** Track per-product millisecond timings for the live Pipeline Slip card. */
export function createPipelineTracker() {
  const slip = {};
  return {
    slip,
    async measure(key, fn) {
      const t0 = Date.now();
      try {
        return await fn();
      } finally {
        slip[key] = Math.max(1, Date.now() - t0);
      }
    },
    record(key, ms) {
      slip[key] = Math.max(1, Math.round(ms));
    },
  };
}

async function sarvamFetch(apiPath, init, timeoutMs = 25000) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error('SARVAM_API_KEY_NOT_SET');
  const res = await fetch(`${BASE()}${apiPath}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      'api-subscription-key': key,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const txt = (await res.text().catch(() => '')).slice(0, 240);
    const err = new Error(`Sarvam ${apiPath} HTTP ${res.status}: ${txt}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/** 1. Sarvam 105B with automatic 4-second Token Factory (gemma4) failover. */
export async function extractStructuredEntities(transcript, languageCode, tracker) {
  const prompt = [
    'Extract structured medication check-in entities from the elderly parent utterance.',
    'Return ONLY valid JSON with keys:',
    'dose_confirmed (boolean), reported_pill_count (integer or null), foods_reported (string[]), symptoms_reported (string[]), skipped_meal (boolean), reply_warm_local (string, <= 2 warm respectful sentences in the parent language without diagnosing or prescribing).',
    `Language: ${languageCode}`,
    `Parent utterance: "${transcript}"`,
  ].join('\n');

  const parseJsonObject = (raw) => {
    let s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
    const obj = JSON.parse(s);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Extraction was not a JSON object');
    return obj;
  };

  // Reasoning is ON by default on sarvam-105b and eats a small max_tokens budget, so turn it off explicitly.
  const body105b = {
    model: 'sarvam-105b',
    reasoning_effort: 'none',
    temperature: 0.1,
    max_tokens: 600,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'You extract strict JSON for a medication safety app. Return ONLY the JSON object. Never do math or diagnose.' },
      { role: 'user', content: prompt },
    ],
  };

  try {
    const data = await tracker.measure('sarvam_105b_ms', () =>
      sarvamFetch(
        '/v2/chat/completions',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body105b) },
        FAILOVER_MS
      )
    );
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty 105B extraction content');
    return { ...parseJsonObject(content), model_used: 'sarvam-105b', failover_triggered: false };
  } catch {
    // Automatic Token Factory failover (gemma4) if 105B exceeds 4s or returns unusable output
    const data = await tracker.measure('token_factory_failover_ms', () =>
      sarvamFetch(
        '/v2/chat/completions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body105b, model: 'gemma4' }),
        },
        15000
      )
    );
    const raw = data?.choices?.[0]?.message?.content || '{}';
    return { ...parseJsonObject(raw), model_used: 'token-factory:gemma4', failover_triggered: true };
  }
}

/** 2. Saaras v4 ASR: Speech-to-Text in 10 Indian languages & Hinglish code-mix. */
export async function transcribeSaaras(audioBuffer, mimeType = 'audio/wav', tracker) {
  const cleanMime = String(mimeType || 'audio/wav').split(';')[0].trim();
  const ext = cleanMime.includes('wav') ? 'wav' : cleanMime.includes('mp3') ? 'mp3' : 'webm';
  const form = new FormData();
  form.set('file', new Blob([audioBuffer], { type: cleanMime }), `checkin.${ext}`);
  form.set('model', 'saaras:v4');
  form.set('mode', 'codemix');
  form.set('language_code', 'unknown');

  const data = await tracker.measure('saaras_asr_ms', () =>
    sarvamFetch('/speech-to-text', { method: 'POST', body: form }, 25000)
  );
  return {
    transcript: (data.transcript || data.text || '').trim(),
    language_code: data.language_code || 'hi-IN',
  };
}

/** 1b. Sarvam 105B Natural Family Conversation Generator (1 question at a time, everyday spoken native script). */
export async function generateConversationalReply({
  languageCode = 'hi-IN',
  parentName = 'Maa',
  targetMedName = 'Thyronorm',
  history = [],
  parentUtterance = '',
  safetyFacts = [],
  nextSlot = 'food',
  isRedEmergency = false,
}, tracker) {
  const lang = SUPPORTED_LANGUAGES.find((l) => l.code === languageCode) || SUPPORTED_LANGUAGES[0];
  const nextGoalMap = {
    dose: `Casually ask ONLY whether she has taken her ${targetMedName} tablet today.`,
    food: 'Casually ask ONLY what she had for breakfast or whether she had chai/coffee with it.',
    pills: `Casually ask ONLY roughly how many tablets are left in the ${targetMedName} strip so the family can reorder on time.`,
    done: 'Wrap up the call warmly like a loving family member and wish her a good day. Do NOT ask any new question.',
  };

  const systemPrompt = [
    `You are DawaiSaathi, a warm, caring Indian family companion speaking to an elderly mother (${parentName}) on a phone call in natural, everyday spoken ${lang.name} (${lang.native} script ONLY — no Roman transliteration, no English brackets).`,
    'CRITICAL TONE RULES:',
    '- Sound like a real, affectionate Indian daughter/son on a phone call, NOT a formal AI or textbook translation.',
    '- In Hindi, use natural spoken words like "रुककर चाय पीना", "चाय पी ली क्या?", "अच्छा माँ", "बहुत बढ़िया" — NEVER stiff words like "प्रतीक्षा करें", "कृपया सुनिश्चित करें", or "पंजीकृत".',
    '- Ask AT MOST ONE short, natural question per turn. NEVER bundle multiple questions together.',
    '- Keep the entire reply to 1-2 short, warm spoken sentences (under 35 words) so it sounds crisp and human when read aloud.',
    '- NEVER diagnose any disease or tell her to change/double/stop a doctor-prescribed dose.',
  ].join('\n');

  const safetyBlock = safetyFacts.length
    ? `MUST WEAVE IN THESE VERIFIED SAFETY FACTS GENTLY & CLEARLY:\n${safetyFacts.map((f) => `- ${f}`).join('\n')}`
    : 'No safety conflict on this turn.';

  const nextStepInstruction = isRedEmergency
    ? 'THIS IS A RED EMERGENCY: Urgently and calmly tell her to alert family immediately and call 108 ambulance right now. Do NOT ask routine questions.'
    : `NEXT CONVERSATION STEP: ${nextGoalMap[nextSlot] || nextGoalMap.done}`;

  const transcriptSoFar = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Mother' : 'DawaiSaathi'}: ${String(h.content || '')}`)
    .join('\n');

  const messages = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `${transcriptSoFar ? `Conversation so far:\n${transcriptSoFar}\n\n` : ''}Mother just said: "${parentUtterance}"\n\n${safetyBlock}\n${nextStepInstruction}\n\nWrite ONLY DawaiSaathi's next spoken reply in warm, natural ${lang.name} (${lang.native} script, 1-2 short sentences, max 1 question):`,
    },
  ];

  const data = await tracker.measure('sarvam_reply_ms', () =>
    sarvamFetch(
      '/v2/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'sarvam-105b-conversations', temperature: 0.5, max_tokens: 220, messages }),
      },
      12000
    )
  );
  return (data?.choices?.[0]?.message?.content || '').trim();
}

/** 3. Bulbul v4 Flash TTS (with Bulbul v3 fallback): Warm elderly-paced mother-tongue audio. */
export async function synthesizeBulbul(text, languageCode = 'hi-IN', tracker) {
  const lang = SUPPORTED_LANGUAGES.find((l) => l.code === languageCode) || SUPPORTED_LANGUAGES[0];
  const models = ['bulbul:v4-flash', 'bulbul:v3'];
  let lastErr;
  for (const model of models) {
    try {
      const speaker = model === 'bulbul:v3' ? 'ishita' : lang.speaker;
      const data = await tracker.measure('bulbul_tts_ms', () =>
        sarvamFetch(
          '/text-to-speech',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: String(text || '').slice(0, 600),
              language_code: lang.code,
              model,
              speaker,
              pace: 0.92,
              output_audio_codec: 'mp3',
            }),
          },
          30000
        )
      );
      return { audio_b64: data?.audios?.[0] || null, model };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

/**
 * 4. Sarvam Prism (/v2/systemone) Decisions API.
 * `questions` must be a map of question id -> typed question:
 *   { type: 'noul', instructions: 'Yes/no question...' }
 *   { type: 'choice', criteria: { optA: 'desc', optB: 'desc' }, instructions: '...' }
 *   { type: 'score', criteria: ['low', ..., 'high'], instructions: '...' }
 * Returns the answers map, e.g. { adherence: { type: 'noul', noul: 0.94 } }.
 */
export async function runPrismGates(stateText, questions, tracker) {
  const data = await tracker.measure('prism_gate_ms', () =>
    sarvamFetch(
      '/v2/systemone',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'sarvam-prism', state: String(stateText || '').slice(0, 6000), questions }),
      },
      12000
    )
  );
  return data.answers || {};
}

/** 5. Mayura / Sarvam Translate: Regional check-in to clean English family summary. */
export async function translateToEnglish(text, sourceLang = 'hi-IN', tracker) {
  if (!text || sourceLang === 'en-IN') return text;
  const data = await tracker.measure('mayura_translate_ms', () =>
    sarvamFetch(
      '/translate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: String(text).slice(0, 1800),
          source_language_code: sourceLang,
          target_language_code: 'en-IN',
          model: 'sarvam-translate:v1',
        }),
      },
      15000
    )
  );
  return data.translated_text || text;
}

/** 5b. Sarvam Translate: English clinical guidance -> natural native script for Bulbul TTS. */
export async function translateFromEnglish(text, targetLang = 'hi-IN', tracker) {
  if (!text || targetLang === 'en-IN') return text;
  const data = await tracker.measure('mayura_translate_ms', () =>
    sarvamFetch(
      '/translate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: String(text).slice(0, 1000),
          source_language_code: 'en-IN',
          target_language_code: targetLang,
          model: 'sarvam-translate:v1',
        }),
      },
      15000
    )
  );
  return data.translated_text || text;
}

/** 6. Document AI / Vision: Parse prescription image (gemma4 vision) or PDF (/doc-ai/v1/job/parse). */
export async function parsePrescriptionMedia({ imageBase64, mimeType, rawText }, tracker) {
  if (imageBase64 && mimeType === 'application/pdf') {
    const bytes = Buffer.from(imageBase64, 'base64');
    let text = '';
    try {
      const job = await tracker.measure('doc_ai_ms', async () => {
        const form = new FormData();
        form.set('file', new Blob([bytes], { type: 'application/pdf' }), 'prescription.pdf');
        form.set('language', 'en-IN');
        form.set('output_format', 'json');
        const created = await sarvamFetch('/doc-ai/v1/job/parse', { method: 'POST', body: form }, 30000);
        for (let i = 0; i < 15; i++) {
          await new Promise((r) => setTimeout(r, 1200));
          const st = await sarvamFetch(`/doc-ai/v1/job/${encodeURIComponent(created.job_id)}/status`, { method: 'GET' });
          if (st.status === 'completed' || st.status === 'partially_completed') break;
          if (st.status === 'failed' || st.status === 'rejected') throw new Error('Doc AI parse failed');
        }
        return sarvamFetch(`/doc-ai/v1/job/${encodeURIComponent(created.job_id)}/results`, { method: 'GET' });
      });
      text = (job.documents || [])
        .flatMap((d) => d.pages || [])
        .flatMap((p) => p.blocks || [])
        .map((b) => b.text)
        .join('\n')
        .trim();
    } catch {
      // Fallback: extract printable ASCII/text strings from PDF stream so Sarvam 105B still parses cleanly
      const rawLatin = bytes.toString('latin1');
      const matches = [...rawLatin.matchAll(/\(([^()\\]{3,160})\)/g)].map((m) => m[1]);
      text = matches.join('\n').trim();
    }
    return parseRxTextWith105B(text || rawText || '', tracker);
  }

  if (imageBase64) {
    const data = await tracker.measure('doc_ai_vision_ms', () =>
      sarvamFetch(
        '/v2/chat/completions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gemma4',
            temperature: 0.1,
            max_tokens: 800,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'Read this Indian prescription or blister strip. Return JSON { "items": [{ "brand_name": string, "dose_display": string, "dose_mg": number, "timing_rule": "AC"|"PC"|"HS"|"ANY", "schedule_times": ["08:00"], "ocr_confidence": 0.0-1.0 }] }. Be honest with low ocr_confidence if handwriting is blurry.',
                  },
                  { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
                ],
              },
            ],
          }),
        },
        25000
      )
    );
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{"items":[]}');
    return parsed.items || [];
  }

  return parseRxTextWith105B(rawText || '', tracker);
}

async function parseRxTextWith105B(rawText, tracker) {
  try {
    const data = await tracker.measure('sarvam_105b_ms', () =>
      sarvamFetch(
        '/v2/chat/completions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'sarvam-105b',
            temperature: 0.1,
            max_tokens: 1400,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'user',
                content: `Extract Indian prescription medications into compact valid JSON { "items": [{ "brand_name": "Thyronorm", "dose_display": "50 mcg", "dose_mg": 50, "timing_rule": "AC", "schedule_times": ["07:30"], "ocr_confidence": 0.95 }] }. Use ONLY the clean brand name without dosage in brand_name. If a dose has ? or unclear/blurry, set ocr_confidence <= 0.55.\nText:\n${rawText}`,
              },
            ],
          }),
        },
        20000
      )
    );
    const raw = String(data?.choices?.[0]?.message?.content || '{"items":[]}')
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.items) && parsed.items.length > 0) return parsed.items;
  } catch {
    // Fall through to deterministic line parser so PDF upload never fails
  }
  const lines = String(rawText || '').split(/\r?\n/).filter((l) => /tab\.?|cap\.?|mg|mcg/i.test(l));
  return lines.map((line, i) => {
    const cleaned = line.replace(/^\s*\d+\.\s*/, '').replace(/\b(tab|tablet|cap)\.?\s*/i, '').trim();
    const brand = cleaned.split(/\s+\d/)[0].trim() || cleaned;
    const dose = (cleaned.match(/\d[\d./?\s]*(mg|mcg)/i) || ['50 mg'])[0].trim();
    const blurred = /\?|blur|unclear|smudg|confirm/i.test(line);
    return {
      medication_id: `rx_pdf_${Date.now()}_${i}`,
      brand_name: brand,
      dose_display: dose,
      dose_mg: parseFloat((dose.match(/\d+(\.\d+)?/) || ['50'])[0]),
      timing_rule: /empty stomach|ac/i.test(line) ? 'AC' : /bedtime|hs|night/i.test(line) ? 'HS' : 'PC',
      schedule_times: [/bedtime|hs|night/i.test(line) ? '21:30' : '08:00'],
      ocr_confidence: blurred ? 0.52 : 0.94,
    };
  });
}

/** 7. Content Studio: Consented Family Voice Cloning (audio never stored). */
export async function cloneFamilyVoice(wavBuffer, text, languageCode = 'hi-IN', tracker) {
  const form = new FormData();
  form.set('ref_audio', new Blob([wavBuffer], { type: 'audio/wav' }), 'family_consent.wav');
  form.set('text', String(text).slice(0, 600));
  form.set('language_code', languageCode);
  form.set('output_audio_codec', 'mp3');

  const data = await tracker.measure('content_studio_ms', () =>
    sarvamFetch('/voices/clone', { method: 'POST', body: form }, 45000)
  );
  return data.audio_b64 || data.audio || null;
}

/**
 * 8. Voice Agents Web SDK signed-URL proxy.
 * The browser SDK calls `${baseUrl}orgs/{org}/workspaces/{ws}/apps/{app}/url?...`; we forward only that
 * exact URL and attach the Voice Agents API key server-side so the key never reaches the browser.
 */
const AGENTS_BASE = () => (process.env.SARVAM_AGENTS_URL || 'https://apps.sarvam.ai/api/app-runtime/').replace(/\/?$/, '/');

export async function forwardAgentRuntime(subPathWithQuery) {
  const c = getVoiceAgentCreds();
  if (!c.key || !c.org || !c.workspace || !c.appId) {
    const e = new Error('Voice Agents are not configured on the server');
    e.status = 503;
    throw e;
  }
  const clean = String(subPathWithQuery || '').replace(/^\/+/, '');
  const allowed = `orgs/${c.org}/workspaces/${c.workspace}/apps/${c.appId}/url`;
  if (!clean.startsWith(allowed)) {
    const e = new Error('Forbidden proxy path');
    e.status = 403;
    throw e;
  }
  const res = await fetch(`${AGENTS_BASE()}${clean}`, {
    headers: { 'X-API-Key': c.key, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  return { status: res.status, text };
}

export async function getVoiceAgentCallUrl(tracker) {
  const c = getVoiceAgentCreds();
  if (!c.key || !c.org || !c.workspace || !c.appId) {
    return { configured: false, key_present: Boolean(c.key), mode: 'not_configured', url: null };
  }
  let qs = 'interaction_type=call';
  if (c.version) qs += `&version=${c.version}`;
  const data = await tracker.measure('voice_agent_sdk_ms', async () => {
    const r = await forwardAgentRuntime(`orgs/${c.org}/workspaces/${c.workspace}/apps/${c.appId}/url?${qs}`);
    if (r.status >= 400) throw new Error(`Voice Agent HTTP ${r.status}: ${r.text.slice(0, 200)}`);
    return JSON.parse(r.text);
  });
  return { configured: true, mode: 'live_web_sdk', url: data.url, reference_id: data.reference_id };
}
