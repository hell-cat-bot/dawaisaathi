import React, { useState } from 'react';
import { X, AlertTriangle, Phone, ShieldAlert, CheckCircle2 } from 'lucide-react';
import Modal from './Modal.jsx';
import { triageLabel } from '../lib/medStatus.js';

const QUICK_SYMPTOMS = [
  { id: 'dizzy', label: 'Chakkar / Dizzy + Sweating', value: 'dizzy and sweating' },
  { id: 'chest', label: 'Seene Mein Dard / Chest Tightness', value: 'chest tightness' },
  { id: 'cough', label: 'Sukhi Khansi / Dry Cough', value: 'dry cough' },
  { id: 'swelling', label: 'Pair Mein Sujan / Swollen Feet', value: 'ankle swelling' },
  { id: 'stomach', label: 'Pet Dard / Acidity', value: 'stomach pain' },
  { id: 'tired', label: 'Halki Thakaan / Mild Tiredness', value: 'mild tiredness' },
];

export default function SymptomTriageModal({ isOpen, onClose, onSubmit, result, loading }) {
  const [selected, setSelected] = useState([]);
  const [skippedMeal, setSkippedMeal] = useState(false);
  const [customText, setCustomText] = useState('');
  const [error, setError] = useState('');

  const toggleSymptom = (val) => {
    setError('');
    setSelected((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const handleCheck = () => {
    const list = [...selected, customText.trim()].filter(Boolean);
    if (!list.length) {
      setError('Choose at least one symptom, or type it in the box.');
      return;
    }
    setError('');
    onSubmit({ symptoms: list, skipped_meal: skippedMeal });
  };

  return (
    <Modal open={isOpen} onClose={onClose} labelledBy="symptom-dialog-title" panelClassName="max-w-lg">
      <div className="on-dark flex items-start justify-between gap-3 bg-[#8E2F1E] px-5 py-4 text-[#FDF6F0]">
        <div className="min-w-0">
          <h2 id="symptom-dialog-title" className="font-classic-display text-[20px] font-semibold leading-tight">
            Tabiyat Theek Nahi? (Safety Check)
          </h2>
          <p className="mt-0.5 font-classic-body text-xs leading-relaxed text-[#F6D9CC]">
            Non-diagnostic symptom monitor — cross-checks against her active medicines.
          </p>
        </div>
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          aria-label="Close symptom check"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-95"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto overscroll-contain p-5">
        {!result ? (
          <>
            <p className="text-sm font-semibold text-slate-800">Tap what she is feeling right now:</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {QUICK_SYMPTOMS.map((item) => {
                const active = selected.includes(item.value);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSymptom(item.value)}
                    className={`min-h-[54px] cursor-pointer rounded-2xl border px-3.5 py-2.5 text-left font-classic-body text-sm font-semibold transition active:scale-[0.99] ${
                      active
                        ? 'border-[#A8432C] bg-[#FAEEE8] text-[#6E2717] ring-1 ring-[#A8432C]/25'
                        : 'border-[#E1DBCE] bg-[#FAF8F3] text-[#18241F] hover:border-[#DDA994] hover:bg-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
              <input
                type="checkbox"
                checked={skippedMeal}
                onChange={(e) => setSkippedMeal(e.target.checked)}
                className="h-5 w-5 accent-orange-700"
              />
              <span className="text-sm font-semibold text-slate-800">
                Khana nahi khaya / Skipped breakfast or fasting today
              </span>
            </label>

            <div>
              <label htmlFor="symptom-other" className="sr-only">
                Other symptom
              </label>
              <input
                id="symptom-other"
                name="symptom-other"
                type="text"
                autoComplete="off"
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Or type any other symptom…"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-500"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleCheck}
              className="min-h-[54px] w-full cursor-pointer rounded-full bg-[#A8432C] font-classic-body text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#8E2F1E] active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? 'Running deterministic triage…' : 'Check Safety & Notify Family'}
            </button>
          </>
        ) : (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border-2 p-4 ${
                result.triage_level === 'RED'
                  ? 'border-rose-500 bg-rose-50 text-rose-950'
                  : result.triage_level === 'AMBER'
                  ? 'border-amber-500 bg-amber-50 text-amber-950'
                  : 'border-emerald-500 bg-emerald-50 text-emerald-950'
              }`}
            >
              <div className="flex items-center gap-2 text-base font-extrabold">
                {result.triage_level === 'RED' ? (
                  <ShieldAlert className="h-6 w-6 shrink-0 text-rose-700" aria-hidden="true" />
                ) : result.triage_level === 'AMBER' ? (
                  <AlertTriangle className="h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                )}
                {triageLabel(result.triage_level)} · protocol triggered
              </div>
              <p className="mt-2 text-sm font-semibold leading-relaxed">{result.action_en}</p>
              {result.action_hi && (
                <p className="mt-2 rounded-xl bg-white/70 p-2.5 text-sm leading-relaxed text-slate-800">{result.action_hi}</p>
              )}
            </div>

            {result.emergency_108 && (
              <a
                href="tel:108"
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-700 text-base font-extrabold text-white shadow-md transition hover:bg-rose-800 active:scale-[0.99]"
              >
                <Phone className="h-5 w-5" aria-hidden="true" />
                Call 108 for an ambulance now
              </a>
            )}

            <p className="border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-600">
              {result.non_diagnostic_disclaimer}
            </p>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] w-full cursor-pointer rounded-2xl bg-slate-900 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.99]"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
