import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DRUGS_DB = JSON.parse(fs.readFileSync(path.join(__dirname, 'drugs_db.json'), 'utf8'));
export const FOOD_RULES = JSON.parse(fs.readFileSync(path.join(__dirname, 'food_rules.json'), 'utf8'));
export const TRIAGE_RULES = JSON.parse(fs.readFileSync(path.join(__dirname, 'triage_rules.json'), 'utf8'));

const SEVERITY_RANK = { HIGH: 3, MODERATE: 2, LOW: 1, BENEFICIAL: 0 };

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Resolve an Indian trade name or alias to its canonical drug record. */
export function resolveBrandToDrug(rawName) {
  const q = norm(rawName);
  if (!q) return null;
  // Exact brand or alias match first
  for (const drug of DRUGS_DB) {
    if (norm(drug.brand_name) === q) return drug;
    if (drug.aliases.some((a) => norm(a) === q)) return drug;
  }
  // Substring match (longest alias wins to avoid "Telma" beating "Telma-AM")
  let best = null;
  let bestLen = 0;
  for (const drug of DRUGS_DB) {
    for (const alias of [drug.brand_name, ...drug.aliases]) {
      const na = norm(alias);
      if (na.length >= 3 && (q.includes(na) || na.includes(q)) && na.length > bestLen) {
        best = drug;
        bestLen = na.length;
      }
    }
  }
  return best;
}

/** Enrich a medication item with canonical salts, class, and defaults without overwriting verified fields. */
export function enrichMedication(item) {
  const matched = resolveBrandToDrug(item.brand_name);
  const salts = Array.isArray(item.active_salts) && item.active_salts.length
    ? item.active_salts
    : (matched?.active_salts || []);
  const stripSize = Math.max(1, Math.round(Number(item.strip_size || matched?.default_strip_size || 10)));
  const pillsRemaining = Math.max(0, Math.round(Number(item.pills_remaining ?? stripSize)));
  const dosesPerDay = Math.max(1, Array.isArray(item.schedule_times) ? item.schedule_times.length : 1);
  const daysRemaining = Math.floor(pillsRemaining / dosesPerDay);

  return {
    ...item,
    matched_drug_id: matched?.id || item.matched_drug_id || null,
    active_salts: salts,
    therapeutic_class: item.therapeutic_class || matched?.therapeutic_class || 'general',
    timing_rule: item.timing_rule || matched?.timing_rule || 'ANY',
    timing_note: item.timing_note || matched?.timing_note || '',
    critical_dose_sensitivity: item.critical_dose_sensitivity ?? matched?.critical_dose_sensitivity ?? false,
    strip_size: stripSize,
    pills_remaining: pillsRemaining,
    days_remaining: daysRemaining,
    refill_flag_open: Boolean(item.refill_flag_open || daysRemaining <= 3),
  };
}

/** Build active-salt collision graph across all active + candidate medications. */
export function detectDuplicateSalts(medications) {
  const enriched = medications.map(enrichMedication);
  const saltMap = new Map();

  const brandBase = (name) =>
    norm(name)
      .replace(/\b(tab|tablet|cap|capsule|syp|syrup|inj)\b\.?/g, '')
      .replace(/\b\d+(\.\d+)?(\s*\/\s*\d+(\.\d+)?)?\s*(mg|mcg|g|ml|iu|%)?\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  for (const med of enriched) {
    const base = brandBase(med.brand_name);
    for (const salt of med.active_salts) {
      const key = norm(salt);
      if (!key) continue;
      if (!saltMap.has(key)) saltMap.set(key, { salt, brands: [] });
      const entry = saltMap.get(key);
      if (!entry.brands.some((b) => brandBase(b.brand_name) === base)) {
        entry.brands.push({
          medication_id: med.medication_id || base,
          brand_name: med.brand_name,
          dose_display: med.dose_display || `${med.dose_mg || ''} mg`,
        });
      }
    }
  }

  const collisions = [];
  for (const { salt, brands } of saltMap.values()) {
    if (brands.length >= 2) {
      collisions.push({
        active_salt: salt,
        brands: brands.map((b) => b.brand_name),
        medication_ids: brands.map((b) => b.medication_id),
        severity: 'CRITICAL',
        warning_en: `Duplicate active salt detected: ${brands.map((b) => b.brand_name).join(' + ')} both contain ${salt}. Double-dosing risk — confirm with your doctor before taking both.`,
        warning_hi: `Savdhaan: ${brands.map((b) => b.brand_name).join(' aur ')} dono mein ek hi salt (${salt}) hai. Dono saath lene se double dose ho sakti hai — doctor se confirm karein.`,
      });
    }
  }
  return collisions;
}

/** Deterministic Blurry-OCR Refusal Gate (pairs with Sarvam Prism confidence). */
export function evaluateOcrConfidenceGate(parsedItems) {
  const results = parsedItems.map((raw) => {
    const item = enrichMedication(raw);
    const conf = Number(item.ocr_confidence ?? 0);
    const threshold = item.critical_dose_sensitivity ? 0.85 : 0.75;
    const blocked = Number.isNaN(conf) || conf < threshold;
    return {
      ...item,
      ocr_threshold: threshold,
      ocr_gate_passed: !blocked,
      requires_manual_confirmation: true, // Always require explicit human confirmation before scheduling
      refusal_reason: blocked
        ? `OCR confidence (${Math.round(conf * 100)}%) is below the ${Math.round(threshold * 100)}% safety floor for ${item.brand_name}. Auto-scheduling halted — please type or speak the exact dose.`
        : null,
    };
  });

  return {
    items: results,
    any_blocked: results.some((r) => !r.ocr_gate_passed),
    blocked_count: results.filter((r) => !r.ocr_gate_passed).length,
  };
}

/** Deterministic Indian Food x Drug Conflict Matrix (Zero LLM Math). */
export function evaluateFoodDrugConflicts(foodsReported, activeMedications) {
  const foods = (Array.isArray(foodsReported) ? foodsReported : [foodsReported])
    .map(norm)
    .filter(Boolean);
  const meds = (activeMedications || []).map(enrichMedication);
  const conflicts = [];
  const seen = new Set();

  for (const food of foods) {
    for (const rule of FOOD_RULES) {
      const foodHit = rule.food_keywords.some((kw) => {
        const nkw = norm(kw);
        return food === nkw || food.includes(nkw);
      });
      if (!foodHit) continue;

      for (const med of meds) {
        const saltHit = med.active_salts.some((s) =>
          rule.affected_salts.some((rs) => norm(rs) === norm(s))
        );
        const classHit = rule.affected_classes.includes(med.therapeutic_class);
        if (!saltHit && !classHit) continue;

        const key = `${rule.id}::${med.brand_name}`;
        if (seen.has(key)) continue;
        seen.add(key);

        conflicts.push({
          rule_id: rule.id,
          substance: food,
          food_label: rule.food_label,
          medication: med.brand_name,
          active_salts: med.active_salts,
          severity: rule.severity,
          separation_minutes: rule.separation_minutes,
          mechanism: rule.mechanism,
          guidance_given: rule.parent_guidance_en,
          guidance_hi: rule.parent_guidance_hi,
        });
      }
    }
  }

  conflicts.sort((a, b) => (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0));
  return conflicts;
}

/** Exact integer blister-strip ledger + Physical Pill-Count Bluff Check. */
export function reconcileBlisterLedger(medication, { doseConfirmed = false, reportedPillCount = null } = {}) {
  const med = enrichMedication(medication);
  const prevPills = Math.max(0, Math.round(Number(med.pills_remaining)));
  const dosesPerDay = Math.max(1, Array.isArray(med.schedule_times) ? med.schedule_times.length : 1);

  const expectedAfterDose = doseConfirmed ? Math.max(0, prevPills - 1) : prevPills;
  let pillDiscrepancyFlagged = false;
  let discrepancyDelta = 0;
  let discrepancyNote = null;

  if (reportedPillCount !== null && reportedPillCount !== undefined && reportedPillCount !== '') {
    const reported = Math.max(0, Math.round(Number(reportedPillCount)));
    if (!Number.isNaN(reported)) {
      discrepancyDelta = reported - expectedAfterDose;
      if (reported > expectedAfterDose) {
        pillDiscrepancyFlagged = true;
        discrepancyNote = `Physical strip count (${reported} pills) exceeds expected (${expectedAfterDose} pills) by ${discrepancyDelta}. Possible missed doses — gentle family follow-up recommended.`;
      }
    }
  }

  const nextPills = expectedAfterDose;
  const daysRemaining = Math.floor(nextPills / dosesPerDay);
  const refillFlagOpen = Boolean(med.refill_flag_open || daysRemaining <= 3);

  return {
    updated_medication: {
      ...med,
      pills_remaining: nextPills,
      days_remaining: daysRemaining,
      refill_flag_open: refillFlagOpen,
    },
    previous_pill_count: prevPills,
    expected_pill_count: expectedAfterDose,
    reported_pill_count: reportedPillCount === null || reportedPillCount === undefined ? null : Math.max(0, Math.round(Number(reportedPillCount))),
    pill_discrepancy_flagged: pillDiscrepancyFlagged,
    discrepancy_delta: discrepancyDelta,
    discrepancy_note: discrepancyNote,
    refill_flag_open: refillFlagOpen,
    days_remaining: daysRemaining,
  };
}

/** Confirm chemist refill purchase and clear persistent open refill flag. */
export function confirmRefillPurchase(medication, packsAdded = 1) {
  const med = enrichMedication(medication);
  const packs = Math.max(1, Math.round(Number(packsAdded || 1)));
  const addedPills = packs * med.strip_size;
  const nextPills = med.pills_remaining + addedPills;
  const dosesPerDay = Math.max(1, Array.isArray(med.schedule_times) ? med.schedule_times.length : 1);
  const daysRemaining = Math.floor(nextPills / dosesPerDay);

  return {
    ...med,
    pills_remaining: nextPills,
    days_remaining: daysRemaining,
    refill_flag_open: daysRemaining <= 3,
    last_refilled_at: new Date().toISOString(),
  };
}

/** Generate 1-tap pre-filled WhatsApp Local Chemist refill link. */
export function buildWhatsAppChemistLink(profile, medications) {
  const lowMeds = medications.map(enrichMedication).filter((m) => m.refill_flag_open || m.days_remaining <= 3);
  const targetMeds = lowMeds.length ? lowMeds : medications.slice(0, 2).map(enrichMedication);
  const lines = [
    `Namaste ${profile.chemist_name || 'Medical Store'},`,
    `Please send the following medicines for ${profile.parent_name || 'Parent'}:`,
    ...targetMeds.map((m, i) => `${i + 1}. ${m.brand_name} (${m.dose_display || m.dose_mg + ' mg'}) — 2 strips (${m.strip_size} tabs/strip)`),
    `Address: ${profile.home_address || 'Home Delivery'}`,
    `Sent via DawaiSaathi Family Care.`,
  ];
  const phone = String(profile.chemist_phone || '919800000000').replace(/\D/g, '');
  const message = lines.join('\n');
  return {
    phone,
    message,
    url: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
    medications_included: targetMeds.map((m) => m.brand_name),
  };
}

/** Deterministic Non-Diagnostic Red / Amber / Green Symptom Triage + 7-Day Silent Drift. */
export function evaluateSymptomTriage(symptomsReported, activeMedications, { skippedMeal = false, driftHistory = [] } = {}) {
  const symptoms = (Array.isArray(symptomsReported) ? symptomsReported : [symptomsReported])
    .map(norm)
    .filter(Boolean);
  const combined = symptoms.join(' ');
  const meds = (activeMedications || []).map(enrichMedication);
  const activeClasses = new Set(meds.map((m) => m.therapeutic_class));

  const matchedRed = [];
  for (const flag of TRIAGE_RULES.red_flags) {
    const kwHit = flag.keywords.some((kw) => combined.includes(norm(kw)));
    if (!kwHit) continue;
    const medHit = !flag.requires_med_class || flag.requires_med_class.some((c) => activeClasses.has(c));
    if (medHit) {
      matchedRed.push({
        id: flag.id,
        label: flag.label,
        action_en: flag.action_en,
        action_hi: flag.action_hi,
        skipped_meal_context: flag.id === 'acute_hypoglycemia' && skippedMeal,
      });
    }
  }

  const matchedAmber = [];
  for (const flag of TRIAGE_RULES.amber_flags) {
    const kwHit = flag.keywords.some((kw) => combined.includes(norm(kw)));
    if (!kwHit) continue;
    const medHit = !flag.requires_med_class || flag.requires_med_class.some((c) => activeClasses.has(c));
    if (medHit) {
      matchedAmber.push({
        id: flag.id,
        label: flag.label,
        action_en: flag.action_en,
        action_hi: flag.action_hi,
      });
    }
  }

  // 7-Day Silent Drift check: 3+ days of recurring symptoms or missed doses
  const driftDays = (driftHistory || []).filter((d) => (d.symptoms && d.symptoms.length > 0) || d.missed_doses > 0).length;
  const silentDriftDetected = driftDays >= TRIAGE_RULES.silent_drift_threshold_days;

  let triageLevel = 'GREEN';
  let primaryActionEn = TRIAGE_RULES.green_default.action_en;
  let primaryActionHi = TRIAGE_RULES.green_default.action_hi;

  if (matchedRed.length > 0) {
    triageLevel = 'RED';
    primaryActionEn = matchedRed[0].action_en;
    primaryActionHi = matchedRed[0].action_hi;
  } else if (matchedAmber.length > 0) {
    triageLevel = 'AMBER';
    primaryActionEn = matchedAmber[0].action_en;
    primaryActionHi = matchedAmber[0].action_hi;
  } else if (silentDriftDetected && symptoms.length > 0) {
    triageLevel = 'AMBER';
    primaryActionEn = `7-Day Silent Drift Alert: Recurring symptoms noted across ${driftDays} days. Please share the Clinical Handoff Brief with the prescribing doctor.`;
    primaryActionHi = `Pichle ${driftDays} dinon se lagatar thodi pareshani dikh rahi hai. Doctor ke liye report taiyaar kar di hai.`;
  }

  return {
    triage_level: triageLevel,
    emergency_108: triageLevel === 'RED',
    family_sos: triageLevel === 'RED',
    doctor_review_recommended: triageLevel === 'AMBER' || triageLevel === 'RED',
    silent_drift_detected: silentDriftDetected,
    drift_days_count: driftDays,
    matched_red_flags: matchedRed,
    matched_amber_flags: matchedAmber,
    action_en: primaryActionEn,
    action_hi: primaryActionHi,
    non_diagnostic_disclaimer: TRIAGE_RULES.non_diagnostic_disclaimer,
  };
}

/** Compile 1-Page English Clinical Handoff Brief for doctor appointments. */
export function generateClinicalHandoffBrief(state) {
  const meds = (state.medications || []).map(enrichMedication);
  const logs = state.call_logs || [];
  const drift = state.drift_timeline || [];
  const confirmedCount = logs.filter((l) => l.dose_confirmed).length;
  const adherencePct = logs.length ? Math.round((confirmedCount / logs.length) * 100) : 100;
  const duplicateSalts = detectDuplicateSalts(meds);
  const foodEvents = logs.flatMap((l) => l.food_conflicts_triggered || []);
  const bluffEvents = logs.filter((l) => l.pill_discrepancy_flagged);
  const symptomDays = drift.filter((d) => d.symptoms && d.symptoms.length > 0);

  return {
    generated_at: new Date().toISOString(),
    patient_name: state.profile?.parent_name || 'Patient',
    patient_age: state.profile?.parent_age || 68,
    preferred_language: state.profile?.language_name || 'Hindi',
    adherence_summary: {
      verified_calls: logs.length,
      doses_confirmed: confirmedCount,
      adherence_percent: adherencePct,
      pill_discrepancy_flags: bluffEvents.length,
    },
    active_regimen: meds.map((m) => ({
      brand_name: m.brand_name,
      active_salts: m.active_salts,
      dose: m.dose_display || `${m.dose_mg} mg`,
      timing_rule: m.timing_rule,
      schedule_times: m.schedule_times,
      pills_remaining: m.pills_remaining,
      refill_needed: m.refill_flag_open,
    })),
    duplicate_salt_alerts: duplicateSalts,
    food_drug_conflicts_caught: foodEvents.slice(0, 6),
    seven_day_drift_observations: symptomDays.map((d) => ({
      day: d.day,
      date: d.date,
      status: d.status,
      symptoms: d.symptoms,
      note: d.note,
    })),
    disclaimer: TRIAGE_RULES.non_diagnostic_disclaimer,
  };
}
