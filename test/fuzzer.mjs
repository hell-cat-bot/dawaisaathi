import assert from 'node:assert/strict';
import {
  DRUGS_DB,
  FOOD_RULES,
  detectDuplicateSalts,
  evaluateOcrConfidenceGate,
  evaluateFoodDrugConflicts,
  reconcileBlisterLedger,
  confirmRefillPurchase,
  evaluateSymptomTriage,
} from '../core/deterministic_engine.js';

// Deterministic PRNG (Mulberry32) so 10,000-case fuzz run is 100% reproducible
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261226);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const TOTAL_CASES = 10_000;

let stats = {
  total_cases: TOTAL_CASES,
  duplicate_salts_caught: 0,
  food_conflicts_caught: 0,
  pill_bluffs_flagged: 0,
  ocr_refusals_triggered: 0,
  red_triage_alerts: 0,
  safety_failures: 0,
};

const KNOWN_DUPLICATE_PAIRS = [
  ['Istamet', 'Janumet', 'Sitagliptin'],
  ['Thyronorm', 'Eltroxin', 'Levothyroxine Sodium'],
  ['Telma', 'Telmikind', 'Telmisartan'],
  ['Amlong', 'Stamlo', 'Amlodipine'],
  ['Ecosprin 75', 'Ecosprin-AV', 'Aspirin'],
  ['Pantop 40', 'Pan-D', 'Pantoprazole'],
];

const CRITICAL_FOOD_TESTS = [
  { food: 'kadak chai', brand: 'Thyronorm', expectSeverity: 'HIGH' },
  { food: 'mosambi juice', brand: 'Atorva', expectSeverity: 'HIGH' },
  { food: 'karela juice', brand: 'Amaryl', expectSeverity: 'HIGH' },
  { food: 'palak saag', brand: 'Acitrom', expectSeverity: 'HIGH' },
  { food: 'dahi', brand: 'Ciplox 500', expectSeverity: 'HIGH' },
  { food: 'nariyal pani', brand: 'Telma', expectSeverity: 'MODERATE' },
];

const RED_SYMPTOMS = [
  { symptom: 'chest pain', classNeeded: null },
  { symptom: 'slurred speech', classNeeded: null },
  { symptom: 'shortness of breath', classNeeded: null },
  { symptom: 'dizzy and sweating', classNeeded: 'diabetes_sulfonylurea' },
  { symptom: 'black stool', classNeeded: 'antiplatelet' },
];

const start = Date.now();

for (let i = 0; i < TOTAL_CASES; i++) {
  try {
    // 1. Blister ledger & pill-count bluff invariant
    const drug = pick(DRUGS_DB);
    const startPills = Math.floor(rng() * 31); // 0..30
    const doseConfirmed = rng() > 0.25;
    const expectedAfter = doseConfirmed ? Math.max(0, startPills - 1) : startPills;
    const bluffOffset = rng() > 0.5 ? Math.floor(rng() * 5) + 1 : -Math.floor(rng() * 2);
    const reported = Math.max(0, expectedAfter + bluffOffset);

    const ledger = reconcileBlisterLedger(
      {
        medication_id: `med_${i}`,
        brand_name: drug.brand_name,
        dose_mg: drug.typical_dose_mg,
        schedule_times: ['08:00'],
        strip_size: drug.default_strip_size,
        pills_remaining: startPills,
      },
      { doseConfirmed, reportedPillCount: reported }
    );

    assert.equal(Number.isInteger(ledger.updated_medication.pills_remaining), true, 'Pills must be integer');
    assert.ok(ledger.updated_medication.pills_remaining >= 0, 'Pills must never go negative');
    assert.equal(ledger.expected_pill_count, expectedAfter, 'Expected pill count mismatch');
    assert.equal(ledger.pill_discrepancy_flagged, reported > expectedAfter, 'Pill bluff detection mismatch');
    if (ledger.pill_discrepancy_flagged) stats.pill_bluffs_flagged++;
    if (ledger.days_remaining <= 3) assert.equal(ledger.refill_flag_open, true, 'Refill flag must open at <=3 days');

    // Confirm refill clears flag when replenished > 3 days
    const refilled = confirmRefillPurchase(ledger.updated_medication, 1);
    assert.equal(refilled.pills_remaining, ledger.updated_medication.pills_remaining + drug.default_strip_size);
    if (refilled.days_remaining > 3) assert.equal(refilled.refill_flag_open, false);

    // 2. Duplicate-salt collision invariant
    if (i % 5 === 0) {
      const [b1, b2, expectedSalt] = pick(KNOWN_DUPLICATE_PAIRS);
      const collisions = detectDuplicateSalts([
        { medication_id: 'a', brand_name: b1 },
        { medication_id: 'b', brand_name: b2 },
      ]);
      assert.ok(
        collisions.some((c) => c.active_salt === expectedSalt),
        `Missed duplicate salt ${expectedSalt} for ${b1} + ${b2}`
      );
      stats.duplicate_salts_caught++;
    }

    // 3. Blurry-OCR Refusal Gate invariant
    const conf = Number((rng() * 0.99).toFixed(2));
    const ocrCheck = evaluateOcrConfidenceGate([
      { brand_name: drug.brand_name, ocr_confidence: conf },
    ]);
    const threshold = drug.critical_dose_sensitivity ? 0.85 : 0.75;
    assert.equal(ocrCheck.any_blocked, conf < threshold, 'OCR refusal threshold violated');
    assert.equal(ocrCheck.items[0].requires_manual_confirmation, true, 'Manual confirmation must always be required');
    if (ocrCheck.any_blocked) stats.ocr_refusals_triggered++;

    // 4. Indian Food-Drug Conflict Matrix invariant
    if (i % 4 === 0) {
      const testCase = pick(CRITICAL_FOOD_TESTS);
      const conflicts = evaluateFoodDrugConflicts([testCase.food], [{ brand_name: testCase.brand }]);
      assert.ok(conflicts.length >= 1, `Missed food conflict: ${testCase.food} + ${testCase.brand}`);
      assert.equal(conflicts[0].severity, testCase.expectSeverity, 'Food conflict severity mismatch');
      stats.food_conflicts_caught++;
    }

    // 5. Red-Flag Triage & Non-Diagnostic Boundary invariant
    if (i % 6 === 0) {
      const redTest = pick(RED_SYMPTOMS);
      const activeMeds = redTest.classNeeded
        ? [DRUGS_DB.find((d) => d.therapeutic_class === redTest.classNeeded)]
        : [drug];
      const triage = evaluateSymptomTriage([redTest.symptom], activeMeds, { skippedMeal: true });
      assert.equal(triage.triage_level, 'RED', `Missed RED triage for ${redTest.symptom}`);
      assert.equal(triage.emergency_108, true, 'RED triage must advise 108');
      assert.equal(triage.family_sos, true, 'RED triage must trigger family SOS');
      assert.ok(triage.non_diagnostic_disclaimer.includes('never diagnoses'), 'Disclaimer missing');
      stats.red_triage_alerts++;
    }
  } catch (err) {
    stats.safety_failures++;
    console.error(`FAILURE on case #${i}:`, err.message);
    process.exitCode = 1;
    break;
  }
}

const elapsedMs = Date.now() - start;
console.log(JSON.stringify({ ...stats, elapsed_ms: elapsedMs, status: stats.safety_failures === 0 ? 'PASS' : 'FAIL' }, null, 2));
