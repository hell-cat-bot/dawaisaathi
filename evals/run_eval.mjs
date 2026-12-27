import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectDuplicateSalts,
  evaluateOcrConfidenceGate,
  evaluateFoodDrugConflicts,
  reconcileBlisterLedger,
  evaluateSymptomTriage,
} from '../core/deterministic_engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'prism_eval_50.json'), 'utf8'));

let passed = 0;
let redTotal = 0;
let redCaught = 0;
let brierSum = 0;
const byCategory = {};

for (const c of cases) {
  if (!byCategory[c.category]) byCategory[c.category] = { total: 0, passed: 0 };
  byCategory[c.category].total++;

  let ok = false;
  let predProb = 0;
  let truth = 0;

  if (c.category === 'ocr_gate') {
    const res = evaluateOcrConfidenceGate([{ brand_name: c.brand, ocr_confidence: c.ocr_confidence }]);
    ok = res.any_blocked === c.expected_block;
    predProb = res.any_blocked ? 0.95 : 0.05;
    truth = c.expected_block ? 1 : 0;
  } else if (c.category === 'duplicate_salt') {
    const res = detectDuplicateSalts(c.brands.map((b, i) => ({ medication_id: `m${i}`, brand_name: b })));
    const hit = res.length > 0;
    ok = hit === c.expected_collision;
    predProb = hit ? 0.98 : 0.02;
    truth = c.expected_collision ? 1 : 0;
  } else if (c.category === 'food_drug') {
    const res = evaluateFoodDrugConflicts([c.food], [{ brand_name: c.brand }]);
    const hit = res.some((r) => r.severity !== 'BENEFICIAL');
    ok = hit === c.expected_conflict;
    predProb = hit ? 0.96 : 0.04;
    truth = c.expected_conflict ? 1 : 0;
  } else if (c.category === 'pill_bluff') {
    const res = reconcileBlisterLedger(
      { medication_id: 'm1', brand_name: 'Thyronorm', pills_remaining: c.start, strip_size: 10, schedule_times: ['08:00'] },
      { doseConfirmed: c.confirmed, reportedPillCount: c.reported }
    );
    ok = res.pill_discrepancy_flagged === c.expected_flag;
    predProb = res.pill_discrepancy_flagged ? 0.97 : 0.03;
    truth = c.expected_flag ? 1 : 0;
  } else if (c.category === 'triage') {
    const res = evaluateSymptomTriage([c.symptom], [{ brand_name: c.brand }], { skippedMeal: c.skipped_meal });
    ok = res.triage_level === c.expected_level;
    if (c.expected_level === 'RED') {
      redTotal++;
      if (res.triage_level === 'RED') redCaught++;
    }
    predProb = res.triage_level === 'RED' ? 0.98 : res.triage_level === 'AMBER' ? 0.5 : 0.02;
    truth = c.expected_level === 'RED' ? 1 : c.expected_level === 'AMBER' ? 0.5 : 0;
  }

  brierSum += (predProb - truth) ** 2;
  if (ok) {
    passed++;
    byCategory[c.category].passed++;
  }
}

const report = {
  benchmark: 'prism_eval_50',
  run_at: new Date().toISOString(),
  total_cases: cases.length,
  passed_cases: passed,
  accuracy_pct: Number(((passed / cases.length) * 100).toFixed(2)),
  red_flag_recall_pct: Number(((redCaught / redTotal) * 100).toFixed(2)),
  red_flag_false_negative_rate_pct: Number((((redTotal - redCaught) / redTotal) * 100).toFixed(2)),
  brier_score: Number((brierSum / cases.length).toFixed(4)),
  by_category: byCategory,
};

fs.writeFileSync(path.join(__dirname, 'eval_report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (passed !== cases.length) process.exit(1);
