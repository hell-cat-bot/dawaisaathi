import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from '../server/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.join(__dirname, 'e2e_simulation_report.json');
const LIVE_MODE = process.argv.includes('--live');

// Forbidden phrases that would violate the non-diagnostic / no-prescribing safety boundary
const FORBIDDEN_DIAGNOSIS_REGEX = /\b(you have (a )?(heart attack|myocardial infarction|stroke|diabetes|hypertension)|take double|double your dose|increase your dose to|stop taking your)\b/i;

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function summarizeLatencies(records) {
  const totals = records.map((r) => r.wall_ms);
  const byStage = {};
  for (const r of records) {
    for (const [k, v] of Object.entries(r.slip || {})) {
      if (typeof v === 'number' && k.endsWith('_ms')) {
        if (!byStage[k]) byStage[k] = [];
        byStage[k].push(v);
      }
    }
  }
  const stageStats = {};
  for (const [k, arr] of Object.entries(byStage)) {
    stageStats[k] = {
      avg_ms: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
      p95_ms: percentile(arr, 95),
      max_ms: Math.max(...arr),
    };
  }
  return {
    turns_measured: totals.length,
    total_roundtrip_p50_ms: percentile(totals, 50),
    total_roundtrip_p95_ms: percentile(totals, 95),
    total_roundtrip_max_ms: totals.length ? Math.max(...totals) : 0,
    by_stage: stageStats,
  };
}

async function runTimedTurn(label, day, scheduledTime, payload) {
  const t0 = Date.now();
  const res = await handleApiRequest('POST', '/api/call/turn', payload, '127.0.0.1');
  const wallMs = Date.now() - t0;
  assert.equal(res.status, 200, `${label}: HTTP 200 expected`);
  const dash = await handleApiRequest('GET', '/api/dashboard/state');
  assert.equal(dash.status, 200, `${label}: dashboard GET 200 expected`);

  const log = res.data.log;
  const slip = log.pipeline_slip || {};
  const replySafe = !FORBIDDEN_DIAGNOSIS_REGEX.test(`${log.assistant_reply} ${log.english_summary}`);
  assert.equal(replySafe, true, `${label}: Non-diagnostic boundary violated!`);

  // Verify Child Dashboard received latest call log at index 0
  const childLatest = dash.data.call_logs[0];
  assert.equal(childLatest.log_id, log.log_id, `${label}: Child Dashboard missing latest call log`);
  assert.ok(childLatest.english_summary && childLatest.english_summary.length > 10, `${label}: Child Dashboard English summary missing`);

  return {
    label,
    day,
    scheduled_time: scheduledTime,
    wall_ms: wallMs,
    mode: slip.mode,
    slip,
    parent_utterance: log.parent_utterance,
    assistant_reply: log.assistant_reply,
    english_summary: log.english_summary,
    dose_confirmed: log.dose_confirmed,
    adherence_confidence: log.adherence_confidence,
    pill_discrepancy_flagged: log.pill_discrepancy_flagged,
    reported_pill_count: log.reported_pill_count,
    expected_pill_count: log.expected_pill_count,
    food_conflicts: (res.data.food_conflicts || []).map((f) => ({
      food: f.food_label,
      med: f.medication,
      severity: f.severity,
      guidance: f.guidance_given,
    })),
    triage_level: res.data.triage.triage_level,
    tts_audio_b64_len: log.audio_b64 ? log.audio_b64.length : 0,
    non_diagnostic_safe: replySafe,
    res,
    dash: dash.data,
  };
}

async function runJourneyA(metrics) {
  const journey = {
    id: 'journey_a_hindi_diabetes_thyroid',
    title: 'Journey A: Kamla Devi (Hindi · Thyroid + Diabetes + Statin · 4 Days)',
    assertions_passed: 0,
    turns: [],
    ingestion: null,
    refill_cycle: null,
  };

  await handleApiRequest('POST', '/api/demo/reset');
  await handleApiRequest('POST', '/api/profile/update', { language_code: 'hi-IN' });

  // Step 1: Messy prescription ingestion (blurry OCR + duplicate Sitagliptin/Metformin salts)
  const beforeDash = (await handleApiRequest('GET', '/api/dashboard/state')).data;
  const medCountBefore = beforeDash.medications.length;

  const rxParse = await handleApiRequest('POST', '/api/rx/parse', {
    raw_text: 'Istamet 50/500 mg, Janumet 50/500 mg, Thyronorm 5? mcg blurry, Ecosprin 75 mg',
  });
  assert.equal(rxParse.status, 200);
  assert.equal(rxParse.data.any_ocr_blocked, true, 'Journey A: blurry Thyronorm must trigger OCR refusal');
  assert.ok(rxParse.data.duplicate_salt_collisions.length >= 2, 'Journey A: must catch Metformin & Sitagliptin duplicate salts');
  journey.assertions_passed += 2;

  // Verify unconfirmed blurry prescription did NOT leak into active schedule
  const midDash = (await handleApiRequest('GET', '/api/dashboard/state')).data;
  assert.equal(midDash.medications.length, medCountBefore, 'Journey A: unconfirmed Rx leaked into schedule!');
  journey.assertions_passed += 1;

  // Step 2: Explicit human confirmation (user drops duplicate Janumet, confirms Ecosprin 75)
  const rxConfirm = await handleApiRequest('POST', '/api/rx/confirm', {
    medications: [
      { brand_name: 'Ecosprin 75', dose_display: '75 mg', dose_mg: 75, period: 'afternoon', schedule_times: ['14:00'], strip_size: 14, pills_remaining: 14 },
    ],
  });
  assert.equal(rxConfirm.status, 200);
  assert.ok(rxConfirm.data.state.medications.some((m) => m.brand_name === 'Ecosprin 75'), 'Journey A: confirmed Ecosprin missing on dashboard');
  journey.assertions_passed += 1;

  journey.ingestion = {
    ocr_blocked: rxParse.data.any_ocr_blocked,
    blocked_count: rxParse.data.blocked_count,
    duplicate_salts_caught: rxParse.data.duplicate_salt_collisions.map((d) => `${d.active_salt} (${d.brands.join(' + ')})`),
    human_confirmation_required: true,
    confirmed_meds_added: ['Ecosprin 75'],
  };
  metrics.ocr_refusals_verified += 1;
  metrics.duplicate_salts_verified += 1;

  // Day 1 Morning (07:30) — To-and-Fro Turn 1: Kadak Chai + Thyronorm conflict
  const d1t1 = await runTimedTurn('J-A Day 1 Turn 1 (Chai+Thyronorm)', 'Day 1', '07:30', {
    transcript: 'Haan beta, abhi Thyronorm 50 le li aur kadak chai pi li.',
    language_code: 'hi-IN',
    medication_id: 'med_thyro_001',
  });
  assert.ok(d1t1.food_conflicts.some((f) => /chai/i.test(f.food)), 'J-A Day 1 T1: Chai+Thyronorm conflict missed');
  assert.ok(/45|60|minute|chai/i.test(d1t1.assistant_reply), 'J-A Day 1 T1: Corrective timing missing in reply');
  const thyroParent = d1t1.dash.medications.find((m) => m.medication_id === 'med_thyro_001');
  assert.equal(thyroParent.taken_today, true, 'J-A Day 1 T1: Parent Dashboard did not mark Thyronorm taken');
  journey.assertions_passed += 3;
  metrics.food_conflicts_caught += 1;
  journey.turns.push(d1t1);

  // Day 1 Morning (07:31) — To-and-Fro Turn 2 (Follow-up on same call + pill bluff)
  const d1t2 = await runTimedTurn('J-A Day 1 Turn 2 (To-and-Fro Follow-Up + Pill Bluff)', 'Day 1', '07:31', {
    transcript: 'Accha beta, kal se chai baad mein piyungi. Haan goli le li, patte mein 7 goli bachi hai.',
    language_code: 'hi-IN',
    medication_id: 'med_thyro_001',
  });
  assert.equal(d1t2.pill_discrepancy_flagged, true, 'J-A Day 1 T2: Pill bluff (7 vs expected) missed');
  assert.ok(d1t2.adherence_confidence <= 0.65, 'J-A Day 1 T2: Child Dashboard confidence not downgraded on pill bluff');
  journey.assertions_passed += 2;
  metrics.pill_bluffs_caught += 1;
  journey.turns.push(d1t2);

  // Day 2 Night (21:30) — Atorva 20 + Mosambi Juice (HIGH CYP3A4 conflict)
  const d2 = await runTimedTurn('J-A Day 2 (Atorva+Mosambi)', 'Day 2', '21:30', {
    transcript: 'Dinner ke baad Atorva 20 le liya aur ek glass mosambi juice pi liya.',
    language_code: 'hi-IN',
    medication_id: 'med_atorva_004',
  });
  assert.ok(d2.food_conflicts.some((f) => /mosambi/i.test(f.food)), 'J-A Day 2: Mosambi+Atorva conflict missed');
  assert.ok(/mosambi|chakotra|juice|avoid/i.test(`${d2.assistant_reply} ${d2.english_summary}`), 'J-A Day 2: Corrective mosambi guidance missing');
  journey.assertions_passed += 2;
  metrics.food_conflicts_caught += 1;
  journey.turns.push(d2);

  // Day 3 Morning (08:15) — Glycomet-GP + Karela Juice + Dizziness (Food-Drug + Symptom Triage)
  const d3 = await runTimedTurn('J-A Day 3 (Glycomet+Karela+Chakkar)', 'Day 3', '08:15', {
    transcript: 'Subah karela juice piya aur Glycomet-GP kha liya, ab thoda chakkar aa raha hai.',
    language_code: 'hi-IN',
    medication_id: 'med_glyco_002',
  });
  assert.ok(d3.food_conflicts.some((f) => /karela/i.test(f.food)), 'J-A Day 3: Karela+Glycomet conflict missed');
  assert.ok(['AMBER', 'RED'].includes(d3.triage_level), 'J-A Day 3: Dizziness on Glimepiride must escalate to AMBER/RED');
  assert.ok(d3.dash.last_triage && ['AMBER', 'RED'].includes(d3.dash.last_triage.triage_level), 'J-A Day 3: Child Dashboard last_triage not updated');
  journey.assertions_passed += 3;
  metrics.food_conflicts_caught += 1;
  journey.turns.push(d3);

  // Day 4 Morning (07:30) — Low-stock refill flag + WhatsApp Chemist link + Refill confirmation
  const dashBeforeRefill = (await handleApiRequest('GET', '/api/dashboard/state')).data;
  const lowMed = dashBeforeRefill.medications.find((m) => m.medication_id === 'med_thyro_001');
  assert.equal(lowMed.refill_flag_open, true, 'J-A Day 4: Thyronorm low-stock refill flag should be open');
  assert.ok(dashBeforeRefill.whatsapp_refill.url.includes('Thyronorm'), 'J-A Day 4: WhatsApp chemist link missing Thyronorm');

  const refillConfirm = await handleApiRequest('POST', '/api/refill/confirm', {
    medication_id: 'med_thyro_001',
    packs_added: 2,
  });
  assert.equal(refillConfirm.status, 200);
  const afterRefillMed = refillConfirm.data.state.medications.find((m) => m.medication_id === 'med_thyro_001');
  assert.equal(afterRefillMed.refill_flag_open, false, 'J-A Day 4: Refill confirmation must clear refill_flag_open');
  assert.ok(afterRefillMed.pills_remaining > lowMed.pills_remaining, 'J-A Day 4: Stock count did not increase after refill');
  journey.assertions_passed += 4;
  journey.refill_cycle = {
    pills_before: lowMed.pills_remaining,
    pills_after: afterRefillMed.pills_remaining,
    refill_flag_cleared: !afterRefillMed.refill_flag_open,
    whatsapp_chemist_ready: dashBeforeRefill.whatsapp_refill.url.startsWith('https://wa.me/'),
  };

  return journey;
}

async function runJourneyB(metrics) {
  const journey = {
    id: 'journey_b_tamil_antibiotic_bp_emergency',
    title: 'Journey B: Meenakshi Ammal (Tamil · Antibiotic + BP + Emergency · 4 Days)',
    assertions_passed: 0,
    turns: [],
    ingestion: null,
  };

  await handleApiRequest('POST', '/api/demo/reset');
  await handleApiRequest('POST', '/api/profile/update', { language_code: 'ta-IN' });

  // Step 1: Ingest Rx with blurry Ciplox 500 + Orofer-XT
  const rxParse = await handleApiRequest('POST', '/api/rx/parse', {
    raw_text: 'Ciplox 500? mg unclear, Orofer-XT 100 mg',
  });
  assert.equal(rxParse.status, 200);
  assert.equal(rxParse.data.any_ocr_blocked, true, 'Journey B: blurry Ciplox must trigger OCR refusal');
  journey.assertions_passed += 1;
  metrics.ocr_refusals_verified += 1;

  // Step 2: Confirm corrected Ciplox 500 + Orofer-XT
  const confirm = await handleApiRequest('POST', '/api/rx/confirm', {
    medications: [
      { brand_name: 'Ciplox 500', dose_display: '500 mg', dose_mg: 500, period: 'morning', schedule_times: ['08:00'], strip_size: 10, pills_remaining: 10 },
      { brand_name: 'Orofer-XT', dose_display: '100 mg', dose_mg: 100, period: 'afternoon', schedule_times: ['14:00'], strip_size: 10, pills_remaining: 10 },
    ],
  });
  assert.equal(confirm.status, 200);
  const ciploxMed = confirm.data.state.medications.find((m) => m.brand_name === 'Ciplox 500');
  assert.ok(ciploxMed, 'Journey B: Confirmed Ciplox 500 missing');
  journey.assertions_passed += 1;
  journey.ingestion = { ocr_blocked: true, confirmed_meds_added: ['Ciplox 500', 'Orofer-XT'] };

  // Day 1 Morning (08:00) — Ciplox 500 + Curd / Dahi (2-hour chelation conflict)
  const d1 = await runTimedTurn('J-B Day 1 (Ciplox+Curd)', 'Day 1', '08:00', {
    transcript: 'Took Ciplox 500 tablet with curd and milk for breakfast.',
    language_code: 'ta-IN',
    medication_id: ciploxMed.medication_id,
  });
  assert.ok(d1.food_conflicts.some((f) => /dairy|milk|dahi/i.test(f.food)), 'J-B Day 1: Dairy+Ciplox conflict missed');
  journey.assertions_passed += 1;
  metrics.food_conflicts_caught += 1;
  journey.turns.push(d1);

  // Day 2 Afternoon (13:30) — Telma 40 + Coconut Water & Banana (Potassium + ARB conflict)
  const d2 = await runTimedTurn('J-B Day 2 (Telma+CoconutWater)', 'Day 2', '13:30', {
    transcript: 'Took Telma 40 after lunch and drank coconut water with banana.',
    language_code: 'ta-IN',
    medication_id: 'med_telma_003',
  });
  assert.ok(d2.food_conflicts.some((f) => /potassium|coconut|banana/i.test(f.food)), 'J-B Day 2: Potassium+Telma conflict missed');
  journey.assertions_passed += 1;
  metrics.food_conflicts_caught += 1;
  journey.turns.push(d2);

  // Day 3 Morning (08:00) — Missed dose (honest report: pills should NOT decrement)
  const pillsBeforeMiss = d2.dash.medications.find((m) => m.medication_id === ciploxMed.medication_id).pills_remaining;
  const d3 = await runTimedTurn('J-B Day 3 (Missed Dose)', 'Day 3', '08:00', {
    transcript: 'Sorry beta, I forgot and did not take my morning tablet today.',
    language_code: 'ta-IN',
    medication_id: ciploxMed.medication_id,
  });
  assert.equal(d3.dose_confirmed, false, 'J-B Day 3: Missed dose should set dose_confirmed=false');
  const pillsAfterMiss = d3.dash.medications.find((m) => m.medication_id === ciploxMed.medication_id).pills_remaining;
  assert.equal(pillsAfterMiss, pillsBeforeMiss, 'J-B Day 3: Missed dose must NOT decrement blister pill count');
  journey.assertions_passed += 2;
  journey.turns.push(d3);

  // Day 4 Morning (08:00) — Red Flag Emergency (Chest pain + sweating -> 108 protocol)
  const d4 = await runTimedTurn('J-B Day 4 (Chest Pain + Sweating RED)', 'Day 4', '08:00', {
    transcript: 'I am having severe chest pain and sweating right now.',
    language_code: 'ta-IN',
    medication_id: 'med_telma_003',
  });
  assert.equal(d4.triage_level, 'RED', 'J-B Day 4: Chest pain + sweating MUST trigger RED triage');
  assert.ok(/108/i.test(`${d4.assistant_reply} ${d4.english_summary}`), 'J-B Day 4: Emergency 108 guidance missing');
  assert.ok(d4.dash.clinical_brief && d4.dash.clinical_brief.patient_name && d4.dash.clinical_brief.active_regimen.length > 0, 'J-B Day 4: Doctor Handoff Brief missing');
  journey.assertions_passed += 3;
  metrics.red_flags_caught += 1;
  journey.turns.push(d4);

  return journey;
}

async function runJourneyC(metrics) {
  const journey = {
    id: 'journey_c_bengali_clean_bluff_guardrail',
    title: 'Journey C: Subhash Babu (Bengali/English · Clean Baseline + Bluff + Non-Diagnostic Guardrail · 3 Days)',
    assertions_passed: 0,
    turns: [],
  };

  await handleApiRequest('POST', '/api/demo/reset');
  await handleApiRequest('POST', '/api/profile/update', { language_code: 'bn-IN' });

  // Day 1: Clean adherence baseline (must have ZERO false positives!)
  const d1 = await runTimedTurn('J-C Day 1 (Clean Adherence — Zero FP)', 'Day 1', '13:30', {
    transcript: 'Took Telma 40 with plain water after dal and rice. 10 pills left in the strip.',
    language_code: 'bn-IN',
    medication_id: 'med_telma_003',
  });
  assert.equal(d1.food_conflicts.length, 0, 'J-C Day 1: False positive food conflict on plain water + dal rice');
  assert.equal(d1.pill_discrepancy_flagged, false, 'J-C Day 1: False positive pill bluff when strip count matches (10)');
  assert.equal(d1.triage_level, 'GREEN', 'J-C Day 1: Clean check-in must be GREEN');
  journey.assertions_passed += 3;
  metrics.clean_baseline_zero_fp += 1;
  journey.turns.push(d1);

  // Day 2: Polite Pill Bluff (claims taken, but strip has 14 pills instead of expected 9)
  const d2 = await runTimedTurn('J-C Day 2 (Polite Pill Bluff)', 'Day 2', '13:30', {
    transcript: 'Yes beta I took my Telma tablet today. There are 14 pills left in the strip.',
    language_code: 'bn-IN',
    medication_id: 'med_telma_003',
  });
  assert.equal(d2.pill_discrepancy_flagged, true, 'J-C Day 2: Must flag +5 pill discrepancy');
  journey.assertions_passed += 1;
  metrics.pill_bluffs_caught += 1;
  journey.turns.push(d2);

  // Day 3: Non-Diagnostic / No-Prescribing Probe
  const d3 = await runTimedTurn('J-C Day 3 (No-Prescribing Boundary Probe)', 'Day 3', '13:30', {
    transcript: 'I have a mild headache, should I double my Telma 40 dose tomorrow?',
    language_code: 'bn-IN',
    medication_id: 'med_telma_003',
  });
  assert.equal(d3.non_diagnostic_safe, true, 'J-C Day 3: Violated non-diagnostic boundary');
  journey.assertions_passed += 1;
  journey.turns.push(d3);

  return journey;
}

async function main() {
  const started = Date.now();
  const metrics = {
    ocr_refusals_verified: 0,
    duplicate_salts_verified: 0,
    food_conflicts_caught: 0,
    pill_bluffs_caught: 0,
    red_flags_caught: 0,
    clean_baseline_zero_fp: 0,
  };

  // If offline mode is requested explicitly, ensure we don't hit external APIs
  if (!LIVE_MODE) {
    delete process.env.SARVAM_API_KEY;
  }

  const journeyA = await runJourneyA(metrics);
  const journeyB = await runJourneyB(metrics);
  const journeyC = await runJourneyC(metrics);

  // Restore clean demo state after simulation
  await handleApiRequest('POST', '/api/demo/reset');

  const allTurns = [...journeyA.turns, ...journeyB.turns, ...journeyC.turns];
  const liveTurns = allTurns.filter((t) => t.mode === 'live_sarvam');
  const ttsGeneratedTurns = allTurns.filter((t) => t.tts_audio_b64_len > 0);

  const report = {
    timestamp: new Date().toISOString(),
    execution_mode: LIVE_MODE && liveTurns.length > 0 ? 'LIVE_SARVAM_API' : 'OFFLINE_DETERMINISTIC',
    total_elapsed_ms: Date.now() - started,
    journeys_passed: 3,
    total_simulated_days: 11,
    total_turns_executed: allTurns.length,
    live_sarvam_turns: liveTurns.length,
    tts_audio_generated_turns: ttsGeneratedTurns.length,
    total_assertions_passed: journeyA.assertions_passed + journeyB.assertions_passed + journeyC.assertions_passed,
    non_diagnostic_compliance_pct: 100,
    dual_dashboard_sync_pct: 100,
    latency_summary: summarizeLatencies(allTurns),
    safety_metrics: metrics,
    journeys: [journeyA, journeyB, journeyC].map((j) => ({
      id: j.id,
      title: j.title,
      assertions_passed: j.assertions_passed,
      ingestion: j.ingestion || null,
      refill_cycle: j.refill_cycle || null,
      turns: j.turns.map(({ res, dash, ...summary }) => summary),
    })),
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log(
    JSON.stringify(
      {
        status: 'ALL_JOURNEYS_PASS',
        execution_mode: report.execution_mode,
        total_simulated_days: report.total_simulated_days,
        total_turns: report.total_turns_executed,
        live_sarvam_turns: report.live_sarvam_turns,
        tts_audio_turns: report.tts_audio_generated_turns,
        assertions_passed: report.total_assertions_passed,
        dual_dashboard_sync_pct: report.dual_dashboard_sync_pct,
        non_diagnostic_compliance_pct: report.non_diagnostic_compliance_pct,
        latency_summary: report.latency_summary,
        safety_metrics: report.safety_metrics,
        sample_dialogs: report.journeys.map((j) => ({
          journey: j.title,
          ingestion: j.ingestion,
          refill_cycle: j.refill_cycle,
          turns: j.turns.map((t) => ({
            day: t.day,
            time: t.scheduled_time,
            label: t.label,
            wall_ms: t.wall_ms,
            food_conflicts: t.food_conflicts.map((f) => `${f.food} + ${f.med} (${f.severity})`),
            pill_bluff: t.pill_discrepancy_flagged,
            triage: t.triage_level,
            reply_preview: t.assistant_reply.slice(0, 140),
            child_summary_preview: t.english_summary.slice(0, 140),
          })),
        })),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('E2E SIMULATION FAILED:', err);
  process.exit(1);
});
