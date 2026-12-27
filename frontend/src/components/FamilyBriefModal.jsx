import React from 'react';
import { Printer, X } from 'lucide-react';
import Modal from './Modal.jsx';
import { triageLabel } from '../lib/medStatus.js';

/**
 * The one-page document that leaves the screen and lands on a doctor's desk.
 * Always a paper document, whichever family template opened it — and printable.
 */
export default function FamilyBriefModal({ open, onClose, brief }) {
  const today = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  return (
    <Modal
      open={open}
      onClose={onClose}
      tone="paper"
      printable
      labelledBy="family-brief-title"
      panelClassName="theme-ledger max-w-2xl"
      closeLabel="Close doctor handoff brief"
    >
      <div className="no-print flex items-center justify-between gap-3 border-b-2 border-[#1B1713] bg-[#F6F0E4] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">For the doctor&apos;s desk</p>
          <h2 id="family-brief-title" className="font-ledger-display text-2xl font-black leading-tight text-[#1B1713]">
            Doctor handoff brief
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[3px] bg-[#1B1713] px-3.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#F6F0E4] transition hover:bg-[#332B25] active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Print / Save PDF</span>
            <span className="sm:hidden">Print</span>
          </button>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close doctor handoff brief"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#1B1713]/20 text-[#1B1713] transition hover:bg-[#1B1713]/8 active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {brief ? (
        <div className="brief-paper overflow-y-auto overscroll-contain bg-[#FFFCF6] px-5 py-6 font-ledger-body text-[15px] leading-relaxed text-[#1B1713] sm:px-8 sm:py-8">
          {/* Document masthead */}
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b-2 border-[#1B1713] pb-4">
            <div className="min-w-0 flex-1 basis-[260px]">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6B6158]">DawaiSaathi · Outpatient clinical handoff</p>
              <h3 className="mt-1 font-ledger-display text-[28px] font-black leading-none tracking-tight text-[#1B1713]">
                {brief.patient_name}
              </h3>
              <p className="mt-1.5 text-sm text-[#4A423B]">
                {brief.patient_age} yrs · Language: {brief.preferred_language} · Prepared {today}
              </p>
            </div>
            <div className="w-full text-right sm:w-auto sm:shrink-0">
              <p className="font-ledger-display text-4xl font-black leading-none text-[#1E5B46]">
                {brief.adherence_summary.adherence_percent}%
              </p>
              <p className="mt-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">
                7-day adherence · {brief.adherence_summary.pill_discrepancy_flags} pill{' '}
                {brief.adherence_summary.pill_discrepancy_flags === 1 ? 'discrepancy' : 'discrepancies'}
              </p>
            </div>
          </div>

          {/* Active regimen */}
          <section className="mt-5">
            <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">Active verified regimen</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1B1713]">
                    <th scope="col" className="py-2 pr-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">Brand</th>
                    <th scope="col" className="py-2 pr-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">Active salts</th>
                    <th scope="col" className="py-2 pr-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">Dose</th>
                    <th scope="col" className="py-2 pr-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">Rule</th>
                    <th scope="col" className="py-2 text-right font-mono text-xs font-semibold uppercase tracking-wider text-[#6B6158]">Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {brief.active_regimen.map((m, i) => (
                    <tr key={i} className="border-b border-[#1B1713]/15 last:border-b-0">
                      <td className="py-2 pr-3 font-semibold">{m.brand_name}</td>
                      <td className="py-2 pr-3 text-[#4A423B]">{m.active_salts.join(' + ')}</td>
                      <td className="py-2 pr-3 font-mono text-[13px]">{m.dose}</td>
                      <td className="py-2 pr-3 font-mono text-[13px]">{m.timing_rule}</td>
                      <td className="py-2 text-right font-mono text-[13px] tabular-nums">{m.pills_remaining} tabs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {brief.food_drug_conflicts_caught.length > 0 && (
            <section className="mt-5">
              <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">Food–drug collisions caught</h4>
              <ul className="mt-2 space-y-1.5 text-sm">
                {brief.food_drug_conflicts_caught.map((fc, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#A63D24]" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold">{fc.food_label} + {fc.medication}</strong>: {fc.guidance_given}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {brief.seven_day_drift_observations.length > 0 && (
            <section className="mt-5">
              <h4 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">7-day drift observations</h4>
              <ul className="mt-2 space-y-2 text-sm">
                {brief.seven_day_drift_observations.map((o, i) => (
                  <li key={i} className="grid grid-cols-[auto_1fr] gap-x-3">
                    <span className="font-mono text-xs whitespace-nowrap pt-0.5 text-[#6B6158]">
                      {o.day} {o.date}
                    </span>
                    <span>
                      <span className="font-semibold">[{triageLabel(o.status)}]</span>{' '}
                      {o.symptoms.length ? `${o.symptoms.join(', ')} — ` : ''}
                      {o.note}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="mt-5 border-l-2 border-[#1B1713]/30 pl-3 text-[13px] leading-relaxed text-[#4A423B]">
            <strong className="font-semibold text-[#1B1713]">Non-diagnostic safety boundary:</strong> {brief.disclaimer}
          </p>
        </div>
      ) : (
        <p className="p-6 font-ledger-body text-sm text-[#4A423B]">No clinical brief is available yet.</p>
      )}
    </Modal>
  );
}
