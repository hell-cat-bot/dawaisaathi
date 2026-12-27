import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  MessageCircle,
  PackageCheck,
  PhoneCall,
  Repeat2,
  ShieldAlert,
  X,
} from 'lucide-react';
import Modal from './Modal.jsx';
import FamilyLayoutSwitch from './FamilyLayoutSwitch.jsx';
import FamilyBriefModal from './FamilyBriefModal.jsx';
import {
  capitalizeFirst,
  formatDateLong,
  formatDateShort,
  formatWeekdayShort,
  getDoseStatus,
  getStripSlots,
  logsForDate,
  repeatSymptomsForDay,
  ruleLabel,
  triageLabel,
} from '../lib/medStatus.js';

/* ————————————————————————————————————————————————————————————————
   The Ledger — warm newsprint, Fraunces & Source Serif 4, ink + rust.
   Everything here is set like a family health journal, not a SaaS card grid.
   ———————————————————————————————————————————————————————————————— */

const LEDGER_STATUS = {
  GREEN: {
    label: 'All clear',
    ink: 'text-[#1E5B46]',
    bar: 'bg-[#1E5B46]',
    stamp: 'border-[#1E5B46]/70 text-[#1E5B46]',
    icon: CheckCircle2,
  },
  AMBER: {
    label: 'Needs attention',
    ink: 'text-[#8A5A12]',
    bar: 'bg-[#B7791F]',
    stamp: 'border-[#8A5A12]/70 text-[#8A5A12]',
    icon: AlertTriangle,
  },
  RED: {
    label: 'Red alert',
    ink: 'text-[#8E2318]',
    bar: 'bg-[#A63D24]',
    stamp: 'border-[#8E2318]/70 text-[#8E2318]',
    icon: ShieldAlert,
  },
};

const statusCfg = (level) => LEDGER_STATUS[level] || LEDGER_STATUS.GREEN;

const DOSE_STATE = {
  taken: { text: 'text-[#1E5B46]', icon: CheckCircle2 },
  due: { text: 'text-[#8A5A12]', icon: AlertTriangle },
  upcoming: { text: 'text-[#4A423B]', icon: PhoneCall },
  empty: { text: 'text-[#8E2318]', icon: AlertTriangle },
};

const BTN_INK =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[3px] bg-[#1B1713] px-4 font-mono text-xs font-semibold uppercase tracking-wider text-[#F2EBDE] transition hover:bg-[#332B25] active:scale-[0.98]';
const BTN_RUST =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[3px] bg-[#A63D24] px-4 font-mono text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#8C311C] active:scale-[0.98]';
const BTN_OUTLINE =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[#1B1713]/30 px-4 font-mono text-xs font-semibold uppercase tracking-wider text-[#1B1713] transition hover:bg-[#1B1713]/6 active:scale-[0.98]';
const BTN_GREEN =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[#1E5B46]/45 px-4 font-mono text-xs font-semibold uppercase tracking-wider text-[#1E5B46] transition hover:bg-[#1E5B46]/8 active:scale-[0.98]';

function timeStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase();
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return `Yesterday, ${time}`;
  return `${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d)}, ${time}`;
}

function clockTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase();
}

function minutesAgo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  return timeStamp(iso);
}

/* ——— Blister pack: the signature object of The Ledger ——— */

function BlisterSlot({ type, size = 22 }) {
  const box = { width: size, height: size };
  if (type === 'today') {
    return (
      <span
        style={box}
        className="flex shrink-0 items-center justify-center rounded-full border-2 border-[#B7791F] bg-[#FDF4DE]"
      >
        <span className="h-2 w-2 rounded-full bg-[#B7791F]" />
      </span>
    );
  }
  if (type === 'later') {
    return (
      <span
        style={box}
        className="flex shrink-0 items-center justify-center rounded-full bg-[#1E5B46] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#F2EBDE]/55" />
      </span>
    );
  }
  if (type === 'taken') {
    return (
      <span
        style={box}
        className="flex shrink-0 items-center justify-center rounded-full bg-[#1E5B46] text-[#F6F0E4] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
      >
        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span
      style={box}
      className="flex shrink-0 items-center justify-center rounded-full border border-dashed border-[#1B1713]/35"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#1B1713]/15" />
    </span>
  );
}

function BlisterPack({ med }) {
  const info = getStripSlots(med);
  const description = [
    `${info.remaining} of ${info.stripSize} tablets left.`,
    info.hasToday ? 'One tablet is ringed for today.' : '',
    info.takenToday ? 'Today’s tablet is marked taken.' : '',
    info.laterCount > 0 ? `${info.laterCount} for later days.` : '',
    info.usedCount > 0 ? `${info.usedCount} foil slots already used.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role="img"
      aria-label={`${med.brand_name} blister strip: ${description}`}
      className="inline-grid max-w-full grid-cols-5 gap-[7px] rounded-[3px] border border-[#1B1713]/25 bg-[#E7DCC7] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-1px_0_rgba(27,23,19,0.08)]"
    >
      {info.slots.map((type, idx) => (
        <BlisterSlot key={`${type}-${idx}`} type={type} />
      ))}
    </div>
  );
}

function StripKey() {
  const items = [
    { type: 'today', label: 'Today’s dose' },
    { type: 'later', label: 'Later supply' },
    { type: 'used', label: 'Already used' },
    { type: 'taken', label: 'Taken today' },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 font-ledger-body text-[13px] text-[#4A423B]">
      {items.map((item) => (
        <li key={item.type} className="inline-flex items-center gap-2">
          <BlisterSlot type={item.type} size={18} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/* ——— Medicine line item ——— */

function SupplyItem({ med, now, onConfirmRefill, index }) {
  const status = getDoseStatus(med, now);
  const info = getStripSlots(med);
  const low = Boolean(med.refill_flag_open);
  const tone = DOSE_STATE[status.state] || DOSE_STATE.upcoming;
  const StateIcon = tone.icon;

  let summary;
  if (status.state === 'empty') {
    summary = 'The strip is empty — mark a refill once it is bought.';
  } else if (info.takenToday) {
    summary =
      info.remaining === 0
        ? 'Today’s dose was the last tablet in the strip.'
        : `${info.remaining} tablet${info.remaining === 1 ? '' : 's'} left after today’s dose.`;
  } else if (info.laterCount === 0) {
    summary = 'Only today’s tablet is left.';
  } else {
    summary = `1 for today + ${info.laterCount} for later days.`;
  }

  return (
    <article className="grid grid-cols-1 gap-x-6 gap-y-4 border-t border-[#1B1713]/15 py-6 first:border-t-0 first:pt-0 md:grid-cols-12">
      <div className="md:col-span-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6B6158]">
          No. {String(index + 1).padStart(2, '0')} · {status.timeLabel} · {ruleLabel(med.timing_rule)}
        </p>
        <h3 className="mt-1 font-ledger-display text-[30px] font-black leading-none tracking-tight text-[#1B1713]">
          {med.brand_name}
        </h3>
        <p className="mt-1.5 font-ledger-body text-[15px] italic text-[#4A423B]">
          {(med.active_salts || []).join(' + ')} · {med.dose_display || `${med.dose_mg} mg`}
        </p>
        <p className={`mt-3 inline-flex items-start gap-1.5 text-sm font-semibold ${tone.text}`}>
          <StateIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {status.label}
            <span className="block font-ledger-body text-[13px] font-normal not-italic text-[#5B5249]">
              {status.detail}
            </span>
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 md:col-span-7">
        <div className="min-w-0">
          <BlisterPack med={med} />
          <p className="mt-2.5 font-ledger-body text-sm italic leading-snug text-[#4A423B]">{summary}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-ledger-display text-[46px] font-black leading-[0.85] tracking-tight text-[#1B1713]">
            {info.remaining}
          </p>
          <p className="mt-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]">
            left
            {info.remaining > info.stripSize
              ? ` · ≈ ${Math.ceil(info.remaining / info.stripSize)} strips`
              : ` of ${info.stripSize}-strip`}
          </p>
          {!low && status.state !== 'empty' && (
            <p className="mt-1 font-ledger-body text-xs italic text-[#6B6158]">
              about {info.days} day{info.days === 1 ? '' : 's'} of supply
            </p>
          )}
        </div>
      </div>

      {low && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-[#A63D24]/45 bg-[#F5E2D8] px-4 py-3 md:col-span-12">
          <p className="inline-flex items-start gap-2 font-ledger-body text-sm font-semibold leading-snug text-[#7E2C16]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {info.days <= 0 ? 'Refill needed now.' : `Refill needed — ${info.days} day${info.days === 1 ? '' : 's'} left.`}{' '}
              <span className="font-normal italic">Mark it once the chemist delivers.</span>
            </span>
          </p>
          <button
            type="button"
            onClick={() => onConfirmRefill(med.medication_id)}
            aria-label={`Mark refill bought for ${med.brand_name}, add ${info.stripSize} tablets`}
            className={BTN_RUST}
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            Refill bought (+{info.stripSize})
          </button>
        </div>
      )}

      {status.state === 'empty' && !low && (
        <p className="font-ledger-body text-sm font-semibold text-[#8E2318] md:col-span-12">
          Refill alert is open · the {ruleLabel(med.timing_rule)} dose is waiting.
        </p>
      )}
    </article>
  );
}

/* ——— Call log ——— */

function CallDispatch({ log }) {
  const cfg = statusCfg(log.triage_level);
  const checks = log.pipeline_slip?.tool_calls;
  const conflicts = log.food_conflicts_triggered || [];
  const symptoms = log.symptoms_reported || [];

  return (
    <article>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]">
        <span className={cfg.ink}>{cfg.label}</span>
        <span aria-hidden="true">·</span>
        <span>{timeStamp(log.timestamp)}</span>
        <span aria-hidden="true">·</span>
        <span>{log.language}</span>
        {checks > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {checks} safety {checks === 1 ? 'check' : 'checks'}
            </span>
          </>
        )}
        {typeof log.adherence_confidence === 'number' && log.adherence_measured === true && (
          <>
            <span aria-hidden="true">·</span>
            <span>adherence {Math.round(log.adherence_confidence * 100)}%</span>
          </>
        )}
      </div>

      <h3 className="mt-1.5 font-ledger-display text-[24px] font-bold leading-tight tracking-tight text-[#1B1713]">
        {log.scenario}
      </h3>

      {log.parent_utterance && (
        <blockquote className="mt-3 border-l-2 border-[#A63D24] pl-3.5 font-ledger-body text-[16px] italic leading-relaxed text-[#3A332D]">
          “{log.parent_utterance_en || log.parent_utterance}”
          {log.parent_utterance_en && (
            <footer className="mt-1.5 font-mono text-xs font-normal not-italic uppercase tracking-[0.14em] text-[#6B6158]">
              Translated from {log.language}
            </footer>
          )}
        </blockquote>
      )}

      <p className="mt-3 font-ledger-body text-[17px] leading-relaxed text-[#1B1713]">{log.english_summary}</p>

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Flags from this call">
        {log.dose_confirmed && (
          <li className="inline-flex items-center gap-1 rounded-[3px] border border-[#1E5B46]/35 bg-[#E3ECE1] px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#1E5B46]">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            Dose confirmed
          </li>
        )}
        {conflicts.map((fc, i) => (
          <li
            key={`${fc.food_label}-${i}`}
            className="inline-flex items-center gap-1 rounded-[3px] border border-[#8A5A12]/35 bg-[#F4E6C5] px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#7A4E0A]"
          >
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {fc.food_label} + {fc.medication}
          </li>
        ))}
        {log.pill_discrepancy_flagged && (
          <li className="inline-flex items-center gap-1 rounded-[3px] border border-[#8A5A12]/35 bg-[#F4E6C5] px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#7A4E0A]">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            Strip count: {log.reported_pill_count} left vs {log.expected_pill_count} expected
          </li>
        )}
        {symptoms.map((s, i) => (
          <li
            key={`${s}-${i}`}
            className="inline-flex items-center rounded-[3px] border border-[#8E2318]/30 bg-[#F3D8D2]/70 px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#7E2C16]"
          >
            Symptom: {s}
          </li>
        ))}
      </ul>
    </article>
  );
}

/* ——— Live call ——— */

function LiveOnTheLine({ liveCall, profile }) {
  if (!liveCall?.active) return null;
  const turns = liveCall.turns || [];
  const red = liveCall.triage_level === 'RED';
  return (
    <section
      aria-labelledby="ledger-live-title"
      className={`relative border-2 bg-[#FAF4E8] p-5 sm:p-6 ${red ? 'border-[#8E2318]' : 'border-[#A63D24]'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#A63D24]">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#A63D24] opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#A63D24]" />
            </span>
            On the line now
          </p>
          <h2 id="ledger-live-title" className="mt-1 font-ledger-display text-[28px] font-black leading-tight tracking-tight text-[#1B1713]">
            {profile.parent_name} is on a call
          </h2>
          <p className="mt-1 font-ledger-body text-sm italic text-[#4A423B]">
            {liveCall.language_code} · started {minutesAgo(liveCall.started_at)} · English notes appear as the engine hears
            them
          </p>
        </div>
        <span
          className={`ledger-stamp shrink-0 border-2 px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-[0.18em] ${
            red ? 'border-[#8E2318] text-[#8E2318]' : 'border-[#1B1713]/60 text-[#1B1713]'
          }`}
        >
          {red ? 'Red alert' : 'Listening'}
        </span>
      </div>

      <div className="mt-4 space-y-3 border-t border-[#1B1713]/15 pt-4" aria-live="polite">
        {turns.length > 0 ? (
          turns.map((t, i) => (
            <div key={`${t.ts}-${i}`} className="border-l-2 border-[#1B1713]/20 pl-3.5">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]">
                {clockTime(t.ts)} · {(profile.parent_name || 'Kamla').split(' ')[0]} said
                {t.severity && t.severity !== 'GREEN' ? ` · ${t.severity}` : ''}
              </p>
              <p className="mt-1 break-words font-ledger-body text-[16px] leading-relaxed text-[#1B1713]">
                {t.utterance || '…'}
              </p>
              {t.guidance_en && (
                <p className="mt-1.5 font-ledger-body text-sm leading-relaxed text-[#4A423B]">
                  <span className="font-semibold not-italic text-[#1E5B46]">DawaiSaathi’s guidance: </span>
                  {t.guidance_en}
                </p>
              )}
            </div>
          ))
        ) : (
          <p className="font-ledger-body text-[15px] italic text-[#4A423B]">
            {liveCall.last_bot_line
              ? `DawaiSaathi: “${liveCall.last_bot_line}”`
              : 'DawaiSaathi is saying hello — the first answers will appear here in English.'}
          </p>
        )}
      </div>
    </section>
  );
}

/* ——— A single day, opened as a paper case note ——— */

function LedgerDayNote({ timeline, callLogs, index, firstName, onClose, onSelect }) {
  const day = index !== null ? timeline[index] : null;
  const cfg = statusCfg(day?.status);
  const StatusIcon = cfg.icon;
  const symptoms = Array.isArray(day?.symptoms) ? day.symptoms : [];
  const repeats = day ? repeatSymptomsForDay(timeline, index) : [];
  const relatedLogs = day ? logsForDate(callLogs, day.date) : [];
  const fullDate = day ? formatDateLong(day.date) : '';
  const pct = Number(day?.adherence_pct) || 0;
  const missed = Number(day?.missed_doses) || 0;

  return (
    <Modal
      open={Boolean(day)}
      onClose={onClose}
      tone="paper"
      labelledBy="ledger-day-title"
      panelClassName="theme-ledger max-w-xl"
      closeLabel="Close day summary"
    >
      {day && (
        <>
          <div className="relative border-b-2 border-[#1B1713] bg-[#F6F0E4] px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
            <button
              type="button"
              data-autofocus
              onClick={onClose}
              aria-label="Close day summary"
              className="absolute right-4 top-4 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#1B1713]/25 text-[#1B1713] transition hover:bg-[#1B1713]/8 active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#6B6158]">
              Day note · the last seven days
            </p>
            <h3
              id="ledger-day-title"
              className="mt-1.5 pr-12 font-ledger-display text-[28px] font-black leading-[1.05] tracking-tight text-[#1B1713] sm:text-[32px]"
            >
              {fullDate}
            </h3>
            <span
              className={`ledger-stamp mt-3 inline-flex items-center gap-1.5 border-2 px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-[0.18em] ${cfg.stamp}`}
            >
              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {cfg.label}
            </span>
          </div>

          <div className="overflow-y-auto overscroll-contain bg-[#FAF6EE] px-5 py-5 font-ledger-body sm:px-7 sm:py-6">
            <p className="sr-only" aria-live="polite">
              Showing {fullDate}: {cfg.label}, {pct}% adherence, {missed} dose{missed === 1 ? '' : 's'} missed,{' '}
              {symptoms.length ? `symptoms: ${symptoms.join(', ')}` : 'no symptoms reported'}.
            </p>

            <dl className="grid grid-cols-2 border-b border-[#1B1713]/20 pb-4">
              <div className="pr-4">
                <dt className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6B6158]">Adherence</dt>
                <dd className="mt-1 font-ledger-display text-[38px] font-black leading-none text-[#1B1713]">{pct}%</dd>
                <p className="mt-1 font-ledger-body text-[13px] italic text-[#6B6158]">of scheduled doses taken</p>
              </div>
              <div className="border-l border-[#1B1713]/15 pl-4">
                <dt className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6B6158]">Doses missed</dt>
                <dd className="mt-1 font-ledger-display text-[38px] font-black leading-none text-[#1B1713]">{missed}</dd>
                <p className="mt-1 font-ledger-body text-[13px] italic text-[#6B6158]">
                  {missed === 0 ? 'No dose was skipped' : `${missed} dose${missed === 1 ? '' : 's'} skipped`}
                </p>
              </div>
            </dl>

            <section className="mt-4" aria-labelledby="ledger-day-how">
              <h4 id="ledger-day-how" className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">
                How {firstName} was
              </h4>
              <p className="mt-1.5 font-ledger-body text-[17px] leading-relaxed text-[#1B1713]">
                {day.note || 'No note was logged for this day.'}
              </p>
            </section>

            <section className="mt-4" aria-labelledby="ledger-day-symptoms">
              <h4 id="ledger-day-symptoms" className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">
                Reported symptoms
              </h4>
              {symptoms.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {symptoms.map((symptom) => (
                    <li
                      key={symptom}
                      className="border-b-2 border-[#B7791F]/60 bg-[#F4E6C5] px-2.5 py-1 font-ledger-body text-sm font-semibold text-[#6E470C]"
                    >
                      {capitalizeFirst(symptom)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 font-ledger-body text-[15px] italic text-[#5B5249]">No symptoms reported this day.</p>
              )}
            </section>

            {repeats.map(({ symptom, days }) => (
              <div
                key={symptom}
                className="mt-4 flex items-start gap-2.5 border-l-2 border-[#B7791F] bg-[#F6EAD0] px-3.5 py-3 text-sm leading-relaxed text-[#5C3B08]"
              >
                <Repeat2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  <strong className="font-semibold">{capitalizeFirst(symptom)}</strong> also came up on {days.join(', ')}.
                  A symptom that repeats across days is easier to catch — worth mentioning at the next doctor visit.
                </p>
              </div>
            ))}

            {relatedLogs.length > 0 && (
              <section className="mt-5 border-t border-[#1B1713]/15 pt-4" aria-labelledby="ledger-day-calls">
                <h4 id="ledger-day-calls" className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#A63D24]">
                  Call summary from this day
                </h4>
                <div className="mt-2.5 space-y-3">
                  {relatedLogs.map((log) => (
                    <article key={log.log_id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-ledger-display text-[17px] font-bold text-[#1B1713]">
                          {log.scenario || 'Voice check-in'}
                        </span>
                        <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]">
                          {triageLabel(log.triage_level)}
                          {clockTime(log.timestamp) ? ` · ${clockTime(log.timestamp)}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 font-ledger-body text-[15px] leading-relaxed text-[#3A332D]">{log.english_summary}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#1B1713]/20 pt-4">
              <button
                type="button"
                onClick={() => onSelect(index - 1)}
                disabled={index === 0}
                className={`${BTN_OUTLINE} flex-1 disabled:cursor-not-allowed disabled:opacity-35`}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous day
              </button>
              <button
                type="button"
                onClick={() => onSelect(index + 1)}
                disabled={index === timeline.length - 1}
                className={`${BTN_OUTLINE} flex-1 disabled:cursor-not-allowed disabled:opacity-35`}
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

/* ——— The page ——— */

export default function FamilyLedger({ state, onConfirmRefill, onTemplateChange }) {
  const [dayIndex, setDayIndex] = useState(null);
  const [briefOpen, setBriefOpen] = useState(false);
  if (!state) return null;

  const {
    profile,
    medications,
    call_logs: callLogs,
    drift_timeline: driftTimeline,
    whatsapp_refill: whatsappRefill,
    clinical_brief: clinicalBrief,
    live_call: liveCall,
    duplicate_salt_alerts: duplicateSalts,
  } = state;

  const now = new Date();
  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const firstName = (profile.parent_name || 'Kamla').split(' ')[0];
  const caregiver = (profile.child_name || 'Aarav').split(' ')[0];
  const takenCount = medications.filter((m) => m.taken_today).length;
  const dosesLeft = medications.length - takenCount;
  const openRefills = medications.filter((m) => m.refill_flag_open);
  const lastLog = callLogs[0] || null;
  const avgAdherence = driftTimeline?.length
    ? Math.round(driftTimeline.reduce((s, d) => s + (Number(d.adherence_pct) || 0), 0) / driftTimeline.length)
    : 0;
  const validIndex = dayIndex !== null && dayIndex >= 0 && dayIndex < driftTimeline.length ? dayIndex : null;

  const figures = [
    {
      label: 'Taken today',
      value: `${takenCount}/${medications.length}`,
      hint: dosesLeft === 0 ? 'All doses confirmed today' : `${dosesLeft} dose${dosesLeft === 1 ? '' : 's'} still to take`,
    },
    {
      label: '7-day adherence',
      value: `${avgAdherence}%`,
      hint: 'Average of the daily pill ledger',
    },
    {
      label: 'Refills due',
      value: String(openRefills.length),
      hint: openRefills.length ? openRefills.map((m) => m.brand_name).join(', ') : 'Every strip is well stocked',
    },
    {
      label: 'Last call',
      value: lastLog ? timeStamp(lastLog.timestamp) : 'No calls yet',
      small: true,
      hint: lastLog ? `${triageLabel(lastLog.triage_level)} · ${lastLog.scenario}` : 'Start a live call from the Parent tab',
    },
  ];

  return (
    <div className="theme-ledger ledger-paper font-ledger-body text-[#1B1713]">
      <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-4 sm:px-6 sm:pt-5">
        <FamilyLayoutSwitch variant="ledger" value="ledger" onChange={onTemplateChange} />

        {/* Masthead */}
        <header className="mt-5 border-b-2 border-[#1B1713] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#6B6158]">
            <span>DawaiSaathi · Family desk</span>
            <span>{todayLabel}</span>
          </div>
          <div className="mt-4 grid gap-5 md:grid-cols-12 md:items-end">
            <div className="md:col-span-8">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#A63D24]">
                Care dispatch · {profile.child_city || 'Bengaluru'} → {profile.parent_city?.split(',')[0] || 'Guwahati'}
              </p>
              <h1 className="mt-2 text-balance font-ledger-display text-[42px] font-black leading-[0.95] tracking-tight text-[#1B1713] sm:text-[58px]">
                {profile.parent_name}&apos;s care, <em className="font-semibold italic">in English.</em>
              </h1>
            </div>
            <div className="md:col-span-4 md:border-l md:border-[#1B1713]/20 md:pl-5">
              <p className="text-[15px] leading-relaxed text-[#4A423B]">
                {profile.parent_age} yrs · {profile.parent_city}
                <br />
                Caregiver {caregiver} · {profile.child_city}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                {liveCall?.active ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#A63D24]">
                    <span className="h-2 w-2 rounded-full bg-[#A63D24] motion-safe:animate-pulse" aria-hidden="true" />
                    Live call in progress
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#1E5B46]">
                    <span className="h-2 w-2 rounded-full bg-[#1E5B46]" aria-hidden="true" />
                    Live sync on
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Figures band */}
        <dl className="grid grid-cols-2 gap-x-6 md:grid-cols-4">
          {figures.map((f, i) => (
            <div
              key={f.label}
              className={`py-4 ${i < 2 ? '' : 'border-t border-[#1B1713]/15'} md:border-t-0 md:border-l md:border-[#1B1713]/15 md:pl-5 md:first:border-l-0 md:first:pl-0`}
            >
              <dt className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#6B6158]">{f.label}</dt>
              <dd
                className={`mt-1.5 font-ledger-display font-black leading-none tracking-tight text-[#1B1713] ${
                  f.small ? 'text-[24px] leading-[1.05]' : 'text-[36px]'
                }`}
              >
                {f.value}
              </dd>
              <p className="mt-1.5 font-ledger-body text-[13px] italic leading-snug text-[#6B6158]">{f.hint}</p>
            </div>
          ))}
        </dl>
        <div className="border-b border-[#1B1713]/25" aria-hidden="true" />

        {/* Body grid */}
        <div className="mt-8 grid gap-x-10 gap-y-10 lg:grid-cols-12">
          {/* Left: live + supply */}
          <div className="space-y-10 lg:col-span-8 lg:row-start-1">
            <LiveOnTheLine liveCall={liveCall} profile={profile} />

            <section aria-labelledby="ledger-supply-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#A63D24]">
                    The medicine shelf
                  </p>
                  <h2
                    id="ledger-supply-title"
                    className="mt-1 font-ledger-display text-[30px] font-black leading-none tracking-tight text-[#1B1713] sm:text-[34px]"
                  >
                    What is left in the strips
                  </h2>
                </div>
                {whatsappRefill?.url && (
                  <a
                    href={whatsappRefill.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#1E5B46] underline decoration-[#1E5B46]/40 underline-offset-4 transition hover:decoration-[#1E5B46]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    WhatsApp {profile.chemist_name || 'chemist'}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
              <p className="mt-2 max-w-xl font-ledger-body text-[15px] italic leading-relaxed text-[#5B5249]">
                Counts come from what she says on the call and are confirmed against the strip. The refill flag opens
                at three days of supply or less.
              </p>

              <div className="mt-4 border-y border-[#1B1713]/15 py-3">
                <StripKey />
              </div>

              {medications.length === 0 ? (
                <p className="mt-5 border border-dashed border-[#1B1713]/25 px-4 py-6 text-center font-ledger-body text-sm italic text-[#5B5249]">
                  No medicines yet. Snap a prescription from the Parent tab to add the first one.
                </p>
              ) : (
                <div className="mt-5">
                  {medications.map((med, idx) => (
                    <SupplyItem key={med.medication_id} med={med} now={now} onConfirmRefill={onConfirmRefill} index={idx} />
                  ))}
                </div>
              )}

              {duplicateSalts?.length > 0 && (
                <div className="mt-5 flex items-start gap-2.5 border border-[#8A5A12]/45 bg-[#F4E6C5] px-4 py-3 font-ledger-body text-sm leading-relaxed text-[#5C3B08]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    <strong className="font-semibold">Duplicate salt alert: </strong>
                    {duplicateSalts
                      .map(
                        (d) =>
                          `${d.salt || d.active_salt || 'Same salt'} in ${
                            (d.brands || d.medications || []).join(' & ') || 'two medicines'
                          }`
                      )
                      .join(' · ')}
                    . Please confirm with the prescribing doctor before continuing both.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right: the week + actions */}
          <aside className="space-y-8 lg:col-span-4 lg:row-start-1">
            <section aria-labelledby="ledger-week-title" className="border border-[#1B1713]/25 bg-[#F8F2E6]/75 p-4 sm:p-5">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#A63D24]">The week in view</p>
              <h2
                id="ledger-week-title"
                className="mt-1 font-ledger-display text-[26px] font-black leading-none tracking-tight text-[#1B1713]"
              >
                Seven days, one line each
              </h2>
              <p className="mt-2 font-ledger-body text-sm italic leading-snug text-[#5B5249]">
                Select any day to open its note — how {firstName} was, what she reported, and calls from that day.
              </p>

              {driftTimeline?.length ? (
                <ol className="mt-4 border-t border-[#1B1713]/25">
                  {driftTimeline.map((d, idx) => {
                    const cfg = statusCfg(d.status);
                    const StatusIcon = cfg.icon;
                    const fullDate = formatDateLong(d.date);
                    const weekday = formatWeekdayShort(d.date, d.day);
                    const symptom = d.symptoms?.[0];
                    const missedCount = Number(d.missed_doses) || 0;
                    const detail = symptom
                      ? capitalizeFirst(symptom)
                      : missedCount > 0
                      ? `${missedCount} dose${missedCount === 1 ? '' : 's'} missed`
                      : 'No issues';
                    const pct = Math.max(0, Math.min(100, Number(d.adherence_pct) || 0));
                    const spoken = `${fullDate}: ${cfg.label}, ${pct}% adherence, ${missedCount} dose${
                      missedCount === 1 ? '' : 's'
                    } missed, ${d.symptoms?.length ? `symptoms: ${d.symptoms.join(', ')}` : 'no symptoms reported'}`;
                    return (
                      <li key={d.date} className="border-t border-[#1B1713]/15 first:border-t-0">
                        <button
                          type="button"
                          onClick={() => setDayIndex(idx)}
                          aria-haspopup="dialog"
                          aria-label={`Open day summary for ${spoken}`}
                          className="group grid w-full cursor-pointer grid-cols-[3.6rem_1fr_auto] items-center gap-3 py-3 text-left transition hover:bg-[#1B1713]/4"
                        >
                          <span className="font-mono text-xs font-semibold uppercase leading-tight tracking-[0.12em] text-[#3A332D]">
                            {weekday}
                            <span className="mt-0.5 block font-normal normal-case tracking-normal text-[#6B6158]">
                              {formatDateShort(d.date)}
                            </span>
                          </span>
                          <span className="min-w-0">
                            <span className="block h-[6px] w-full overflow-hidden bg-[#1B1713]/10" aria-hidden="true">
                              <span className={`block h-full ${cfg.bar}`} style={{ width: `${Math.max(4, pct)}%` }} />
                            </span>
                            <span className="mt-1.5 block truncate font-ledger-body text-sm text-[#3A332D] decoration-[#1B1713]/40 underline-offset-4 group-hover:underline">
                              {detail}
                            </span>
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="font-ledger-display text-[18px] font-bold leading-none text-[#1B1713]">
                              {pct}%
                            </span>
                            <StatusIcon className={`h-4 w-4 shrink-0 ${cfg.ink}`} aria-hidden="true" />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-4 border-t border-[#1B1713]/15 pt-4 font-ledger-body text-sm italic text-[#5B5249]">
                  No daily pattern yet. It will appear after the first few check-ins.
                </p>
              )}
            </section>

            <section aria-labelledby="ledger-actions-title" className="border-t-2 border-[#1B1713] pt-4">
              <h2 id="ledger-actions-title" className="font-ledger-display text-[22px] font-bold tracking-tight text-[#1B1713]">
                For {caregiver}, before the doctor visit
              </h2>
              <div className="mt-3 flex flex-col gap-2">
                <button type="button" onClick={() => setBriefOpen(true)} className={`${BTN_INK} w-full`}>
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Doctor handoff brief
                </button>
                {whatsappRefill?.url && (
                  <a href={whatsappRefill.url} target="_blank" rel="noreferrer" className={`${BTN_GREEN} w-full`}>
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    WhatsApp {profile.chemist_name || 'chemist'}
                  </a>
                )}
              </div>
              <p className="mt-3 font-ledger-body text-[13px] italic leading-relaxed text-[#5B5249]">
                The brief prints on one page for the clinic. Numbers here come from the deterministic engine — never
                from the language model.
              </p>
            </section>
          </aside>

          {/* Left below: call log */}
          <section aria-labelledby="ledger-calls-title" className="lg:col-span-8">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1B1713]/25 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#A63D24]">From the call log</p>
                <h2
                  id="ledger-calls-title"
                  className="mt-1 font-ledger-display text-[30px] font-black leading-none tracking-tight text-[#1B1713] sm:text-[34px]"
                >
                  What was said, and what we caught
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]">
                {callLogs.length} {callLogs.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {callLogs.length === 0 ? (
              <p className="mt-5 border border-dashed border-[#1B1713]/25 px-4 py-6 text-center font-ledger-body text-sm italic text-[#5B5249]">
                No calls yet. Start a live call from the Parent tab and {caregiver} will see the English summary here.
              </p>
            ) : (
              <div className="mt-6 space-y-7">
                {callLogs.map((log) => (
                  <CallDispatch key={log.log_id} log={log} />
                ))}
              </div>
            )}
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#1B1713]/25 pt-4 font-mono text-xs uppercase tracking-[0.14em] text-[#6B6158]">
          <span>Built on Sarvam Voice Agents (Samvaad), 105B, Saaras, Bulbul, Prism, Translate &amp; Document AI</span>
          <span>Safety arithmetic stays in the deterministic engine</span>
        </footer>
      </div>

      <LedgerDayNote
        timeline={driftTimeline}
        callLogs={callLogs}
        index={validIndex}
        firstName={firstName}
        onClose={() => setDayIndex(null)}
        onSelect={(next) => {
          if (next >= 0 && next < driftTimeline.length) setDayIndex(next);
        }}
      />
      <FamilyBriefModal open={briefOpen} onClose={() => setBriefOpen(false)} brief={clinicalBrief} />
    </div>
  );
}
