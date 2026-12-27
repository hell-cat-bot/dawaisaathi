import assert from 'node:assert/strict';
import { handleApiRequest } from '../server/app.js';

async function runSmokeTests() {
  const started = Date.now();
  let passed = 0;

  // 1. Health check
  const health = await handleApiRequest('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.app, 'DawaiSaathi');
  passed += 1;

  // 2. Reset & initial dashboard state
  const reset = await handleApiRequest('POST', '/api/demo/reset');
  assert.equal(reset.status, 200);
  assert.equal(reset.data.reset, true);
  passed += 1;

  const dash = await handleApiRequest('GET', '/api/dashboard/state');
  assert.equal(dash.status, 200);
  assert.ok(dash.data.medications.length >= 3, 'Expected seeded medications');
  assert.equal(dash.data.languages.length, 10, 'Expected 10 Indian languages');
  assert.equal(dash.data.prebaked_scenarios.length, 3, 'Expected 3 pre-baked scenarios');
  passed += 1;

  // 3. Profile language update
  const prof = await handleApiRequest('POST', '/api/profile/update', {
    language_code: 'ta-IN',
    family_voice_enabled: true,
  });
  assert.equal(prof.status, 200);
  assert.equal(prof.data.profile.language_code, 'ta-IN');
  passed += 1;

  // 4. Scenario 1: Chai + Thyronorm + Pill Bluff (Hindi)
  const sc1 = await handleApiRequest('POST', '/api/call/turn', {
    scenario_id: 'morning_chai_bluff',
  });
  assert.equal(sc1.status, 200);
  assert.ok(sc1.data.food_conflicts.length >= 1, 'Scenario 1 should flag chai + Thyronorm conflict');
  assert.equal(sc1.data.ledger.pill_discrepancy_flagged, true, 'Scenario 1 should flag pill discrepancy');
  assert.equal(sc1.data.log.pipeline_slip.mode, 'cached_demo');
  passed += 1;

  // 5. Scenario 2: Blurry Rx + Duplicate Salt Trap
  const sc2 = await handleApiRequest('POST', '/api/rx/parse', {
    scenario_id: 'blurry_duplicate_rx',
  });
  assert.equal(sc2.status, 200);
  assert.equal(sc2.data.any_ocr_blocked, true, 'Scenario 2 should block low-confidence OCR row');
  assert.ok(sc2.data.duplicate_salt_collisions.length >= 1, 'Scenario 2 should catch duplicate Sitagliptin+Metformin salt');
  passed += 1;

  // 6. Confirm edited prescription
  const confirmRx = await handleApiRequest('POST', '/api/rx/confirm', {
    medications: [
      {
        brand_name: 'Ecosprin 75',
        dose_display: '75 mg',
        dose_mg: 75,
        period: 'afternoon',
        schedule_times: ['14:00'],
      },
    ],
  });
  assert.equal(confirmRx.status, 200);
  assert.equal(confirmRx.data.saved, true);
  passed += 1;

  // 7. Scenario 3: Tamil Hypoglycemia Red Flag
  const sc3 = await handleApiRequest('POST', '/api/call/turn', {
    scenario_id: 'dizzy_red_alert',
  });
  assert.equal(sc3.status, 200);
  assert.equal(sc3.data.triage.triage_level, 'RED', 'Scenario 3 must trigger RED emergency triage');
  passed += 1;

  // 8. Direct symptom triage modal endpoint
  const triageRes = await handleApiRequest('POST', '/api/triage/symptom', {
    symptoms: ['chest pain', 'sweating'],
    skipped_meal: false,
  });
  assert.equal(triageRes.status, 200);
  assert.equal(triageRes.data.triage.triage_level, 'RED');
  assert.ok(triageRes.data.clinical_brief, 'Should return structured clinical handoff brief');
  passed += 1;

  // 9. Refill confirmation clears low-stock flag
  const firstMedId = dash.data.medications[0].medication_id;
  const refill = await handleApiRequest('POST', '/api/refill/confirm', {
    medication_id: firstMedId,
    packs_added: 1,
  });
  assert.equal(refill.status, 200);
  assert.equal(refill.data.confirmed, true);
  passed += 1;

  // 10. Voice agent URL graceful fallback without live keys
  const agentUrl = await handleApiRequest('POST', '/api/voice/agent-url', {});
  assert.equal(agentUrl.status, 200);
  passed += 1;

  // Final clean reset
  await handleApiRequest('POST', '/api/demo/reset');

  const elapsedMs = Date.now() - started;
  console.log(`SMOKE TEST PASS: ${passed}/${passed} endpoint checks passed in ${elapsedMs} ms`);
}

runSmokeTests().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
