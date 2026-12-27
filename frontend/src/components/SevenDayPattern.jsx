import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MousePointerClick,
  PhoneCall,
  Repeat2,
  ShieldAlert,
  X,
} from 'lucide-react';
import Modal from './Modal.jsx';
import ClassicSectionHeader from './ClassicSectionHeader.jsx';
import {
  capitalizeFirst,
  formatDateLong,
  formatDateShort,
  formatWeekdayShort,
  logsForDate,
  repeatSymptomsForDay,
  triageLabel,
} from '../lib/medStatus.js';

const STATUS = {
  GREEN: {
    label: 'All clear',
    bar: 'bg-[#1D4B3C]',
    day: 'text-[#1D4B3C]',
    sub: 'text-[#5E6762]',
    iconTone: 'text-[#1D4B3C]',
    cell: 'border-[#E7E1D5] bg-[#FCFBF7] hover:border-[#BFD5CA] hover:bg-[#F3F8F4]',
    chip: 'border-[#C6DACF] bg-[#E9F1EC] text-[#173D31]',
    icon: CheckCircle2,
  },
  AMBER: {
    label: 'Needs attention',
    bar: 'bg-[#B4842F]',
    day: 'text-[#7A5615]',
    sub: 'text-[#7A5615]',
    iconTone: 'text-[#A9772A]',
    cell: 'border-[#E8D5AE] bg-[#FBF6EA] hover:border-[#D8BD85] hover:bg-[#F8F0DE]',
    chip: 'border-[#E8D5AE] bg-[#F8F0DE] text-[#74500F]',
    icon: AlertTriangle,
  },
  RED: {
    label: 'Red alert',
    bar: 'bg-[#A8432C]',
    day: 'text-[#8A3120]',
    sub: 'text-[#8A3120]',
    iconTone: 'text-[#A8432C]',
    cell: 'border-[#E5B6A6] bg-[#FBF0EB] hover:border-[#D79A86] hover:bg-[#F9E7DF]',
    chip: 'border-transparent bg-[#A8432C] text-white',
    icon: ShieldAlert,
  },
};

const getCfg = (status) => STATUS[status] || STATUS.GREEN;

const NAV_BTN =
  'inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-[#DDD6C8] bg-[#FDFCF9] px-3 font-classic-body text-[13px] font-semibold text-[#26332D] transition hover:bg-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40';

function logTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase();
}

function DaySummaryModal({ timeline, callLogs, index, firstName, onClose, onSelect }) {
  const day = index !== null ? timeline[index] : null;
  const cfg = getCfg(day?.status);
  const StatusIcon = cfg.icon || CheckCircle2;
  const symptoms = Array.isArray(day?.symptoms) ? day.symptoms : [];
  const repeats = day ? repeatSymptomsForDay(timeline, index) : [];
  const relatedLogs = day ? logsForDate(callLogs, day.date) : [];
  const fullDate = day ? formatDateLong(day.date) : '';
  const pct = Number(day?.adherence_pct) || 0;
  const missed = Number(day?.missed_doses) || 0;

  useEffect(() => {
    if (index === null) return undefined;
    const onArrow = (event) => {
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault();
        onSelect(index - 1);
      } else if (event.key === 'ArrowRight' && index < timeline.length - 1) {
        event.preventDefault();
        onSelect(index + 1);
      }
    };
    window.addEventListener('keydown', onArrow);
    return () => window.removeEventListener('keydown', onArrow);
  }, [index, onSelect, timeline.length]);

  return (
    <Modal open={Boolean(day)} onClose={onClose} labelledBy="day-detail-title" panelClassName="max-w-lg">
      {day && (
        <>
          <div className="relative border-b border-[#E4DED2] bg-[#F8F5EF] px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
            <button
              type="button"
              data-autofocus
              onClick={onClose}
              aria-label="Close day summary"
              className="absolute right-4 top-4 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#DDD6C8] bg-[#FDFCF9] text-[#3C4641] transition hover:bg-white hover:text-[#18241F] active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#A9772A]">
              7-day pattern · day summary
            </p>
            <h3
              id="day-detail-title"
              className="mt-1.5 pr-12 text-balance font-classic-display text-[28px] font-semibold leading-[1.05] tracking-tight text-[#18241F]"
            >
              {fullDate}
            </h3>
            <span
              className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-medium uppercase tracking-[0.12em] ${cfg.chip}`}
            >
              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {cfg.label}
            </span>
          </div>

          <div className="overflow-y-auto overscroll-contain bg-[#FDFCF9] px-5 py-5 font-classic-body sm:px-7 sm:py-6">
            <p className="sr-only" aria-live="polite">
              Showing {fullDate}: {cfg.label}, {pct}% adherence, {missed} dose{missed === 1 ? '' : 's'} missed,{' '}
              {symptoms.length ? `symptoms: ${symptoms.join(', ')}` : 'no symptoms reported'}.
            </p>

            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#ECE7DC] bg-[#F8F5EF] p-4">
                <dt className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">Adherence</dt>
                <dd className="mt-2 font-classic-display text-[32px] font-semibold leading-none tracking-tight text-[#18241F]">
                  {pct}%
                </dd>
                <p className="mt-2 font-classic-body text-xs leading-snug text-[#68716C]">of scheduled doses taken</p>
              </div>
              <div className="rounded-xl border border-[#ECE7DC] bg-[#F8F5EF] p-4">
                <dt className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">Doses missed</dt>
                <dd className="mt-2 font-classic-display text-[32px] font-semibold leading-none tracking-tight text-[#18241F]">
                  {missed}
                </dd>
                <p className="mt-2 font-classic-body text-xs leading-snug text-[#68716C]">
                  {missed === 0 ? 'No dose was skipped' : `${missed} dose${missed === 1 ? '' : 's'} skipped`}
                </p>
              </div>
            </dl>

            <section className="mt-4 rounded-xl border border-[#ECE7DC] bg-[#FDFCF9] p-4" aria-labelledby="day-how-title">
              <h4 id="day-how-title" className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#A9772A]">
                How {firstName} was
              </h4>
              <p className="mt-2 font-classic-display text-[17px] font-medium leading-relaxed text-[#26332D]">
                {day.note || 'No note was logged for this day.'}
              </p>
            </section>

            <section className="mt-4" aria-labelledby="day-symptoms-title">
              <h4
                id="day-symptoms-title"
                className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#A9772A]"
              >
                Reported symptoms
              </h4>
              {symptoms.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {symptoms.map((symptom) => (
                    <li
                      key={symptom}
                      className="rounded-md border border-[#E8D5AE] bg-[#F8F0DE] px-2.5 py-1 font-classic-body text-[13px] font-semibold text-[#74500F]"
                    >
                      {capitalizeFirst(symptom)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 font-classic-body text-sm leading-relaxed text-[#68716C]">
                  No symptoms reported this day.
                </p>
              )}
            </section>

            {repeats.map(({ symptom, days }) => (
              <div
                key={symptom}
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E8D5AE] bg-[#F8F0DE] p-3.5 font-classic-body text-[13px] leading-relaxed text-[#61440E]"
              >
                <Repeat2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A9772A]" aria-hidden="true" />
                <p>
                  <strong className="font-semibold">{capitalizeFirst(symptom)}</strong> also came up on {days.join(', ')}.
                  A symptom that repeats across days is easier to catch — and worth mentioning at the next doctor visit.
                </p>
              </div>
            ))}

            {relatedLogs.length > 0 && (
              <section className="mt-5 border-t border-[#ECE7DC] pt-4" aria-labelledby="day-calls-title">
                <h4 id="day-calls-title" className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#A9772A]">
                  Call summary from this day
                </h4>
                <div className="mt-2.5 space-y-2.5">
                  {relatedLogs.map((log) => (
                    <article key={log.log_id} className="rounded-xl border border-[#ECE7DC] bg-[#F8F5EF] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-classic-display text-[17px] font-semibold text-[#18241F]">
                          <PhoneCall className="h-3.5 w-3.5 text-[#1D4B3C]" aria-hidden="true" />
                          {log.scenario || 'Voice check-in'}
                        </span>
                        <span className="font-mono text-xs text-[#68716C]">
                          {triageLabel(log.triage_level)}
                          {logTime(log.timestamp) ? ` · ${logTime(log.timestamp)}` : ''}
                        </span>
                      </div>
                      <p className="mt-1.5 font-classic-body text-[14px] leading-relaxed text-[#3C4641]">
                        {log.english_summary}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#ECE7DC] pt-4">
              <button type="button" onClick={() => onSelect(index - 1)} disabled={index === 0} className={NAV_BTN}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous day
              </button>
              <button
                type="button"
                onClick={() => onSelect(index + 1)}
                disabled={index === timeline.length - 1}
                className={NAV_BTN}
              >
                Next day
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}

export default function SevenDayPattern({ driftTimeline = [], callLogs = [], parentName = 'Kamla' }) {
  const [selected, setSelected] = useState(null);
  const firstName = String(parentName || '').split(' ')[0] || 'your parent';
  const total = driftTimeline.length;
  const validIndex = selected !== null && selected >= 0 && selected < total ? selected : null;

  return (
    <section
      aria-labelledby="seven-day-title"
      className="rounded-2xl border border-[#E1DBCE] bg-[#FDFCF9] p-5 sm:p-7"
    >
      <ClassicSectionHeader
        id="seven-day-title"
        index="03"
        eyebrow="The last seven days"
        title="7-day adherence pattern"
        sub="Spots missed doses and repeating symptoms before they become a crisis."
        right={
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium uppercase tracking-[0.12em] text-[#68716C]">
            <MousePointerClick className="h-3.5 w-3.5 text-[#1D4B3C]" aria-hidden="true" />
            Select a day for details
          </span>
        }
      />

      {total === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-[#DDD6C8] bg-[#F8F5EF] p-5 text-center font-classic-body text-sm text-[#68716C]">
          No daily pattern yet. It will appear after the first few check-ins.
        </p>
      ) : (
        <>
          <div className="mt-5 -mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0 sm:pb-0">
            {driftTimeline.map((d, idx) => {
              const cfg = getCfg(d.status);
              const StatusIcon = cfg.icon || CheckCircle2;
              const isToday = idx === total - 1;
              const fullDate = formatDateLong(d.date);
              const weekday = formatWeekdayShort(d.date, d.day);
              const symptom = d.symptoms?.[0];
              const missedCount = Number(d.missed_doses) || 0;
              const pct = Math.max(0, Math.min(100, Number(d.adherence_pct) || 0));
              const detail = symptom
                ? capitalizeFirst(symptom)
                : missedCount > 0
                ? `${missedCount} dose${missedCount === 1 ? '' : 's'} missed`
                : 'No issues';
              const spoken = `${fullDate}: ${cfg.label}, ${pct}% adherence, ${missedCount} dose${
                missedCount === 1 ? '' : 's'
              } missed, ${d.symptoms?.length ? `symptoms: ${d.symptoms.join(', ')}` : 'no symptoms reported'}`;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelected(idx)}
                  aria-haspopup="dialog"
                  aria-label={`Open day summary for ${isToday ? 'Today, ' : ''}${spoken}`}
                  className={`group flex min-w-[124px] flex-1 cursor-pointer snap-start flex-col rounded-xl border p-3 text-left transition hover:-translate-y-[1px] hover:shadow-[0_6px_16px_-10px_rgba(24,36,31,0.28)] active:scale-[0.98] sm:min-w-0 ${cfg.cell} ${
                    isToday ? 'ring-1 ring-[#1D4B3C]/25' : ''
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-1">
                    <span className={`font-mono text-xs font-medium uppercase tracking-[0.12em] ${cfg.day}`}>
                      {isToday ? 'Today' : weekday}
                    </span>
                    <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${cfg.iconTone}`} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span className="mt-0.5 block font-classic-body text-xs text-[#7C8580]">{formatDateShort(d.date)}</span>
                  <span className="mt-2 block tabular-nums font-classic-display text-[22px] font-semibold leading-none tracking-tight text-[#18241F]">
                    {pct}%
                  </span>
                  <span className="mt-2.5 block h-[3px] w-full overflow-hidden rounded-full bg-[#18241F]/10" aria-hidden="true">
                    <span className={`block h-full rounded-full ${cfg.bar}`} style={{ width: `${Math.max(4, pct)}%` }} />
                  </span>
                  <span className={`mt-2 block truncate font-classic-body text-xs font-medium ${cfg.sub}`}>{detail}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Day status key">
              <li className="inline-flex items-center gap-1.5 font-classic-body text-xs text-[#5E6762]">
                <span className="h-1.5 w-5 rounded-full bg-[#1D4B3C]" aria-hidden="true" />
                All clear
              </li>
              <li className="inline-flex items-center gap-1.5 font-classic-body text-xs text-[#5E6762]">
                <span className="h-1.5 w-5 rounded-full bg-[#B4842F]" aria-hidden="true" />
                Needs attention
              </li>
              <li className="inline-flex items-center gap-1.5 font-classic-body text-xs text-[#5E6762]">
                <span className="h-1.5 w-5 rounded-full bg-[#A8432C]" aria-hidden="true" />
                Red alert
              </li>
            </ul>
            <p className="font-classic-body text-xs leading-relaxed text-[#7C8580]">
              Select any day to see how {firstName} was, what she reported, and any call summary from that day.
            </p>
          </div>
        </>
      )}

      <DaySummaryModal
        timeline={driftTimeline}
        callLogs={callLogs}
        index={validIndex}
        firstName={firstName}
        onClose={() => setSelected(null)}
        onSelect={(next) => {
          if (next >= 0 && next < total) setSelected(next);
        }}
      />
    </section>
  );
}
