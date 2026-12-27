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
   Night Watch — a quiet midnight care console.
   Deep pine-teal canvas, lamp-amber accents, mint signals, Bricolage
   Grotesque + IBM Plex. Built around a radial care dial and a weekly trace.
   ———————————————————————————————————————————————————————————————— */

const NIGHT_STATUS = {
  GREEN: {
    label: 'All clear',
    hex: '#86E0BE',
    halo: 'rgba(134,224,190,0.16)',
    text: 'text-[#8FE5C4]',
    chip: 'border-[#86E0BE]/30 bg-[#86E0BE]/10 text-[#8FE5C4]',
    icon: CheckCircle2,
  },
  AMBER: {
    label: 'Needs attention',
    hex: '#F2B45E',
    halo: 'rgba(242,180,94,0.18)',
    text: 'text-[#F5BC6E]',
    chip: 'border-[#F2B45E]/30 bg-[#F2B45E]/10 text-[#F5BC6E]',
    icon: AlertTriangle,
  },
  RED: {
    label: 'Red alert',
    hex: '#FF8F86',
    halo: 'rgba(255,143,134,0.2)',
    text: 'text-[#FF9C92]',
    chip: 'border-[#FF8F86]/35 bg-[#FF8F86]/12 text-[#FF9C92]',
    icon: ShieldAlert,
  },
};

const nightStatus = (level) => NIGHT_STATUS[level] || NIGHT_STATUS.GREEN;

const DOSE_TONE = {
  taken: {
    text: 'text-[#8FE5C4]',
    dot: 'bg-[#86E0BE]',
    chip: 'border-[#86E0BE]/30 bg-[#86E0BE]/10 text-[#8FE5C4]',
  },
  due: {
    text: 'text-[#F5BC6E]',
    dot: 'bg-[#F2B45E]',
    chip: 'border-[#F2B45E]/35 bg-[#F2B45E]/12 text-[#F5BC6E]',
  },
  upcoming: {
    text: 'text-[#EFEDE4]/80',
    dot: 'border border-[#EFEDE4]/40',
    chip: 'border-white/12 bg-white/[0.04] text-[#EFEDE4]/80',
  },
  empty: {
    text: 'text-[#FF9C92]',
    dot: 'bg-[#FF8F86]',
    chip: 'border-[#FF8F86]/35 bg-[#FF8F86]/12 text-[#FF9C92]',
  },
};

const BTN_AMBER =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F2B45E] px-4 font-night-body text-[13px] font-semibold text-[#0B1D22] transition hover:bg-[#F6C67C] active:scale-[0.98]';
const BTN_GHOST =
  'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 px-4 font-night-body text-[13px] font-semibold text-[#F2EFE6] transition hover:bg-white/[0.06] active:scale-[0.98]';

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

function minutesAgo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  return timeStamp(iso);
}

function clockTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase();
}

/* ——— Radial care dial: one arc per medicine, coloured by today's state ——— */

function CareDial({ meds, now }) {
  const SIZE = 236;
  const C = SIZE / 2;
  const R = 98;
  const STROKE = 15;
  const GAP = meds.length > 1 ? 10 : 0;
  const span = 360 / Math.max(1, meds.length);
  const polar = (deg, radius) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [C + radius * Math.cos(a), C + radius * Math.sin(a)];
  };
  const arcPath = (from, to) => {
    const [sx, sy] = polar(from, R);
    const [ex, ey] = polar(to, R);
    const large = to - from > 180 ? 1 : 0;
    return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  };

  const takenCount = meds.filter((m) => m.taken_today).length;
  const remainingCount = Math.max(0, meds.length - takenCount);

  return (
    <div
      className="relative mx-auto flex h-[236px] w-[236px] shrink-0 items-center justify-center"
      role="img"
      aria-label={`Today: ${takenCount} of ${meds.length} doses confirmed taken. ${meds
        .map((m) => `${m.brand_name} ${getDoseStatus(m, now).label}`)
        .join(', ')}.`}
    >
      <div
        className="pointer-events-none absolute inset-6 rounded-full"
        style={{ background: 'radial-gradient(circle at 50% 42%, rgba(242,180,94,0.16), transparent 68%)' }}
        aria-hidden="true"
      />
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="relative h-full w-full" aria-hidden="true">
        <circle cx={C} cy={C} r={R - 24} fill="none" stroke="rgba(239,237,228,0.06)" strokeWidth="1" />
        {meds.map((med, i) => {
          const state = getDoseStatus(med, now).state;
          const from = i * span + GAP / 2;
          const to = (i + 1) * span - GAP / 2;
          const color =
            state === 'taken'
              ? '#86E0BE'
              : state === 'due'
              ? '#F2B45E'
              : state === 'empty'
              ? '#FF8F86'
              : 'rgba(239,237,228,0.20)';
          return (
            <path
              key={med.medication_id}
              d={arcPath(from, Math.max(from + 1, to))}
              fill="none"
              stroke={color}
              strokeWidth={STROKE}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#EFEDE4]/60">Taken today</p>
        <p className="mt-1 font-night-display text-[56px] font-extrabold leading-none tracking-tight text-[#F4F1E8]">
          {takenCount}
          <span className="text-[#EFEDE4]/35">/{meds.length}</span>
        </p>
        <p
          className={`mt-1.5 font-night-mono text-xs uppercase tracking-[0.16em] ${
            remainingCount === 0 && meds.length > 0 ? 'text-[#8FE5C4]' : 'text-[#F5BC6E]'
          }`}
        >
          {meds.length === 0
            ? 'No medicines yet'
            : remainingCount === 0
            ? 'All confirmed'
            : `${remainingCount} still to take`}
        </p>
      </div>
    </div>
  );
}

function DialPanel({ meds, now, takenCount }) {
  return (
    <section
      aria-labelledby="night-today-title"
      className="relative flex h-full flex-col overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#0A1C21]/80 p-5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Today at a glance</p>
          <h2 id="night-today-title" className="mt-1 font-night-display text-[24px] font-bold leading-none tracking-tight text-[#F4F1E8]">
            Her day, in one ring
          </h2>
        </div>
        <span className="rounded-full border border-white/10 px-2.5 py-1 font-night-mono text-xs uppercase tracking-[0.14em] text-[#EFEDE4]/60">
          {takenCount}/{meds.length} taken
        </span>
      </div>

      <div className="mt-4 flex flex-1 items-center justify-center">
        <CareDial meds={meds} now={now} />
      </div>

      {meds.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-white/[0.08] pt-3.5" aria-label="Today's medicines">
          {meds.map((med) => {
            const status = getDoseStatus(med, now);
            const tone = DOSE_TONE[status.state] || DOSE_TONE.upcoming;
            return (
              <li key={med.medication_id} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
                  <span className="truncate font-night-body text-sm font-semibold text-[#F2EFE6]">{med.brand_name}</span>
                  <span className="hidden shrink-0 font-night-mono text-xs text-[#EFEDE4]/45 sm:inline">
                    {med.dose_display || `${med.dose_mg} mg`}
                  </span>
                </span>
                <span className={`shrink-0 font-night-mono text-xs ${tone.text}`}>{status.shortLabel}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ——— Capsule trays ——— */

function CapsuleSlot({ type }) {
  if (type === 'today') {
    return (
      <span className="flex h-[14px] w-[24px] items-center justify-center rounded-full border-2 border-[#F2B45E]/80 bg-[#F2B45E]/10">
        <span className="h-[6px] w-[11px] rounded-full bg-[#F2B45E]" />
      </span>
    );
  }
  if (type === 'later') {
    return (
      <span className="h-[14px] w-[24px] rounded-full bg-[#86E0BE]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]" />
    );
  }
  if (type === 'taken') {
    return (
      <span className="flex h-[14px] w-[24px] items-center justify-center rounded-full bg-[#86E0BE] text-[#061317] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
        <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
      </span>
    );
  }
  return <span className="h-[14px] w-[24px] rounded-full border border-dashed border-white/25" />;
}

function CapsuleKey() {
  const items = [
    { type: 'today', label: 'Today’s dose' },
    { type: 'later', label: 'Later supply' },
    { type: 'used', label: 'Already used' },
    { type: 'taken', label: 'Taken today' },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {items.map((item) => (
        <li key={item.type} className="inline-flex items-center gap-2 text-xs font-medium text-[#EFEDE4]/70">
          <CapsuleSlot type={item.type} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function CapsuleTray({ med }) {
  const info = getStripSlots(med);
  const description = [
    `${info.remaining} of ${info.stripSize} tablets left.`,
    info.hasToday ? 'One capsule is ringed for today.' : '',
    info.takenToday ? 'Today’s capsule is marked taken.' : '',
    info.laterCount > 0 ? `${info.laterCount} for later days.` : '',
    info.usedCount > 0 ? `${info.usedCount} already used.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      role="img"
      aria-label={`${med.brand_name} strip: ${description}`}
      className="inline-grid grid-cols-5 gap-2 rounded-2xl border border-white/10 bg-black/25 p-2.5"
    >
      {info.slots.map((type, i) => (
        <CapsuleSlot key={`${type}-${i}`} type={type} />
      ))}
    </div>
  );
}

function SupplyCard({ med, now, onConfirmRefill, index }) {
  const status = getDoseStatus(med, now);
  const info = getStripSlots(med);
  const tone = DOSE_TONE[status.state] || DOSE_TONE.upcoming;
  const low = Boolean(med.refill_flag_open);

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
    <article className="flex flex-col rounded-[24px] border border-white/[0.08] bg-white/[0.035] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#EFEDE4]/45">
            Tray {String(index + 1).padStart(2, '0')} · {ruleLabel(med.timing_rule)}
          </p>
          <h3 className="mt-1 truncate font-night-display text-[21px] font-semibold tracking-tight text-[#F4F1E8]">
            {med.brand_name}
          </h3>
          <p className="mt-0.5 break-words text-xs leading-snug text-[#EFEDE4]/55">
            {(med.active_salts || []).join(' + ')} · {med.dose_display || `${med.dose_mg} mg`}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 font-night-mono text-xs uppercase tracking-[0.12em] ${tone.chip}`}
        >
          {status.shortLabel}
        </span>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#EFEDE4]/65">
        <span className={`font-semibold ${tone.text}`}>{status.label}</span>
        <span aria-hidden="true"> · </span>
        {status.detail}
      </p>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <CapsuleTray med={med} />
        <div className="text-right">
          <p className="font-night-display text-[42px] font-extrabold leading-none tracking-tight text-[#F4F1E8]">
            {info.remaining}
          </p>
          <p className="mt-1.5 font-night-mono text-xs uppercase tracking-[0.14em] text-[#EFEDE4]/50">
            left
            {info.remaining > info.stripSize
              ? ` · ≈ ${Math.ceil(info.remaining / info.stripSize)} strips`
              : ` of ${info.stripSize}-strip`}
          </p>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#EFEDE4]/60">
        {summary}
        {!low && status.state !== 'empty' && (
          <> About {info.days} day{info.days === 1 ? '' : 's'} of supply left.</>
        )}
      </p>

      {low && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5BC6E]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {info.days <= 0 ? 'Refill needed now' : `Refill needed · ${info.days} day${info.days === 1 ? '' : 's'} left`}
          </p>
          <button
            type="button"
            onClick={() => onConfirmRefill(med.medication_id)}
            aria-label={`Mark refill bought for ${med.brand_name}, add ${info.stripSize} tablets`}
            className={BTN_AMBER}
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            Refill bought (+{info.stripSize})
          </button>
        </div>
      )}

      {status.state === 'empty' && !low && (
        <p className="mt-3 text-xs font-semibold text-[#FF9C92]">
          Refill alert is open · {ruleLabel(med.timing_rule)} dose is waiting.
        </p>
      )}
    </article>
  );
}

/* ——— Live signal panel ——— */

function LiveSignal({ liveCall, profile }) {
  if (!liveCall?.active) return null;
  const red = liveCall.triage_level === 'RED';
  const turns = liveCall.turns || [];
  return (
    <section
      aria-labelledby="night-live-title"
      className={`relative overflow-hidden rounded-[28px] border p-5 sm:p-6 ${
        red ? 'border-[#FF8F86]/40 bg-[#2A1416]/70' : 'border-[#F2B45E]/30 bg-[#1C1A12]/60'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="mt-1 flex h-9 items-end gap-[3px]" aria-hidden="true">
            {[14, 22, 30, 18, 26].map((h, i) => (
              <span
                key={i}
                className={`night-bar w-[4px] rounded-full ${red ? 'bg-[#FF8F86]' : 'bg-[#F2B45E]'}`}
                style={{ height: `${h}px`, animationDelay: `${i * 0.12}s` }}
              />
            ))}
          </span>
          <div className="min-w-0">
            <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">On call now</p>
            <h2
              id="night-live-title"
              className="mt-1 font-night-display text-[24px] font-bold leading-tight tracking-tight text-[#F4F1E8]"
            >
              {profile.parent_name} is talking to DawaiSaathi
            </h2>
            <p className="mt-1 font-night-mono text-xs text-[#EFEDE4]/55">
              {liveCall.language_code} · started {minutesAgo(liveCall.started_at)} · English notes appear live
            </p>
          </div>
        </div>
        <span
          className={`rounded-full border px-3 py-1 font-night-mono text-xs uppercase tracking-[0.16em] ${
            red ? NIGHT_STATUS.RED.chip : 'border-white/15 text-[#EFEDE4]/70'
          }`}
        >
          {red ? 'Red alert' : 'Listening'}
        </span>
      </div>

      <div className="mt-4 space-y-3 border-t border-white/10 pt-4" aria-live="polite">
        {turns.length > 0 ? (
          turns.map((t, i) => (
            <div key={`${t.ts}-${i}`} className="rounded-2xl border border-white/[0.08] bg-black/20 px-3.5 py-3">
              <p className="font-night-mono text-xs uppercase tracking-[0.14em] text-[#EFEDE4]/55">
                {clockTime(t.ts)} · {(profile.parent_name || 'Kamla').split(' ')[0]} said
                {t.severity && t.severity !== 'GREEN' ? ` · ${t.severity}` : ''}
              </p>
              <p className="mt-1 break-words text-sm font-medium leading-relaxed text-[#F4F1E8]">{t.utterance || '…'}</p>
              {t.guidance_en && (
                <p className="mt-1.5 text-xs leading-relaxed text-[#EFEDE4]/65">
                  <span className="font-semibold text-[#8FE5C4]">DawaiSaathi’s guidance: </span>
                  {t.guidance_en}
                </p>
              )}
            </div>
          ))
        ) : (
          <p className="text-sm italic leading-relaxed text-[#EFEDE4]/60">
            {liveCall.last_bot_line
              ? `DawaiSaathi: “${liveCall.last_bot_line}”`
              : 'DawaiSaathi is saying hello — the first answers will appear here in English.'}
          </p>
        )}
      </div>
    </section>
  );
}

/* ——— Latest call ——— */

function LatestCall({ log }) {
  if (!log) {
    return (
      <section
        aria-labelledby="night-latest-title"
        className="flex h-full flex-col justify-center rounded-[28px] border border-white/[0.08] bg-[#0A1C21]/80 p-6"
      >
        <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Latest call</p>
        <h2 id="night-latest-title" className="mt-1 font-night-display text-[24px] font-bold text-[#F4F1E8]">
          No calls yet
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#EFEDE4]/65">
          Start a live call from the Parent tab and the English summary will appear here.
        </p>
      </section>
    );
  }
  const cfg = nightStatus(log.triage_level);
  const StatusIcon = cfg.icon;
  const conflicts = log.food_conflicts_triggered || [];
  const symptoms = log.symptoms_reported || [];

  return (
    <section
      aria-labelledby="night-latest-title"
      className="flex h-full flex-col rounded-[28px] border border-white/[0.08] bg-[#0A1C21]/80 p-5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Latest call</p>
        <span className="font-night-mono text-xs text-[#EFEDE4]/55">
          {timeStamp(log.timestamp)} · {log.language}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-night-mono text-xs uppercase tracking-[0.14em] ${cfg.chip}`}>
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {cfg.label}
        </span>
        {log.pipeline_slip?.tool_calls > 0 && (
          <span className="font-night-mono text-xs text-[#EFEDE4]/50">
            {log.pipeline_slip.tool_calls} safety {log.pipeline_slip.tool_calls === 1 ? 'check' : 'checks'}
          </span>
        )}
      </div>

      <h2
        id="night-latest-title"
        className="mt-3 font-night-display text-[26px] font-bold leading-tight tracking-tight text-[#F4F1E8]"
      >
        {log.scenario}
      </h2>

      {log.parent_utterance && (
        <p className="mt-3 border-l-2 border-[#F2B45E]/70 pl-3.5 text-sm italic leading-relaxed text-[#EFEDE4]/70">
          “{log.parent_utterance_en || log.parent_utterance}”
        </p>
      )}

      <p className="mt-3 text-[15px] leading-relaxed text-[#EFEDE4]/85">{log.english_summary}</p>

      <ul className="mt-auto flex flex-wrap gap-1.5 pt-4" aria-label="Flags from this call">
        {log.dose_confirmed && (
          <li className="inline-flex items-center gap-1 rounded-full border border-[#86E0BE]/25 bg-[#86E0BE]/10 px-2.5 py-0.5 text-xs font-semibold text-[#8FE5C4]">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            Dose confirmed
          </li>
        )}
        {conflicts.map((fc, i) => (
          <li
            key={`${fc.food_label}-${i}`}
            className="inline-flex items-center gap-1 rounded-full border border-[#F2B45E]/25 bg-[#F2B45E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F5BC6E]"
          >
            {fc.food_label} + {fc.medication}
          </li>
        ))}
        {log.pill_discrepancy_flagged && (
          <li className="inline-flex items-center gap-1 rounded-full border border-[#F2B45E]/25 bg-[#F2B45E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F5BC6E]">
            Strip count: {log.reported_pill_count} vs {log.expected_pill_count} expected
          </li>
        )}
        {symptoms.map((s, i) => (
          <li
            key={`${s}-${i}`}
            className="inline-flex items-center rounded-full border border-[#FF8F86]/25 bg-[#FF8F86]/10 px-2.5 py-0.5 text-xs font-semibold text-[#FF9C92]"
          >
            Symptom: {s}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ——— Weekly trace: an SVG adherence line over seven hit-tested day columns ——— */

const TRACE_H = 150;
const TRACE_TOP = 14;
const TRACE_BOTTOM = 16;

function traceY(pct) {
  return TRACE_TOP + (1 - Math.max(0, Math.min(100, pct)) / 100) * (TRACE_H - TRACE_TOP - TRACE_BOTTOM);
}

function WeeklyTrace({ timeline, firstName, onSelect }) {
  const n = timeline.length;
  if (!n) {
    return (
      <p className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm italic text-[#EFEDE4]/55">
        No daily pattern yet. It will appear after the first few check-ins.
      </p>
    );
  }

  const points = timeline
    .map((d, i) => `${(((i + 0.5) / n) * 700).toFixed(1)},${traceY(Number(d.adherence_pct) || 0).toFixed(1)}`)
    .join(' ');

  return (
    <div>
      <div className="relative">
        {/* Connecting trace behind the day nodes */}
        <svg
          className="pointer-events-none absolute left-0 top-0 w-full"
          style={{ height: TRACE_H }}
          viewBox={`0 0 700 ${TRACE_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[100, 75, 50].map((v) => (
            <line
              key={v}
              x1="0"
              x2="700"
              y1={traceY(v)}
              y2={traceY(v)}
              stroke="rgba(239,237,228,0.08)"
              strokeWidth="1"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polyline
            points={points}
            fill="none"
            stroke="rgba(143,229,196,0.55)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div
          className="relative grid divide-x divide-white/[0.06]"
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        >
          {timeline.map((d, idx) => {
            const cfg = nightStatus(d.status);
            const pct = Math.max(0, Math.min(100, Number(d.adherence_pct) || 0));
            const fullDate = formatDateLong(d.date);
            const weekday = formatWeekdayShort(d.date, d.day);
            const symptom = d.symptoms?.[0];
            const missedCount = Number(d.missed_doses) || 0;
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
                onClick={() => onSelect(idx)}
                aria-haspopup="dialog"
                aria-label={`Open day summary for ${spoken}`}
                className="group relative flex cursor-pointer flex-col rounded-2xl text-center transition hover:bg-white/[0.045] active:bg-white/[0.07]"
              >
                <span aria-hidden="true" className="relative block w-full" style={{ height: TRACE_H }}>
                  <span
                    className="absolute left-1/2 flex h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-[#07171B] transition group-hover:scale-110"
                    style={{ top: traceY(pct), borderColor: cfg.hex, boxShadow: `0 0 0 5px ${cfg.halo}` }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: cfg.hex }} />
                  </span>
                </span>
                <span className="block border-t border-white/10 px-1 pb-2.5 pt-2.5">
                  <span className="block font-night-mono text-xs uppercase tracking-[0.12em] text-[#EFEDE4]/55">
                    {weekday}
                  </span>
                  <span className="mt-0.5 block font-night-mono text-xs text-[#EFEDE4]/45">{formatDateShort(d.date)}</span>
                  <span className="mt-1.5 block font-night-display text-[15px] font-bold leading-none text-[#F4F1E8] sm:text-[17px]">
                    {pct}%
                  </span>
                  <span className={`mt-1.5 hidden truncate text-xs sm:block ${cfg.text}`}>{detail}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[#EFEDE4]/50">
        Select any day on the trace to open its note — how {firstName} was, what she reported, and calls from that day.
      </p>
    </div>
  );
}

/* ——— Night day-summary modal ——— */

function NightDayModal({ timeline, callLogs, index, firstName, onClose, onSelect }) {
  const day = index !== null ? timeline[index] : null;
  const cfg = nightStatus(day?.status);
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
      tone="night"
      labelledBy="night-day-title"
      panelClassName="theme-night font-night-body max-w-lg"
      closeLabel="Close day summary"
    >
      {day && (
        <>
          <div className="relative border-b border-white/10 bg-[#0A1B20] px-5 pb-4 pt-5 sm:px-6">
            <button
              type="button"
              data-autofocus
              onClick={onClose}
              aria-label="Close day summary"
              className="absolute right-4 top-4 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[#F4F1E8] transition hover:bg-white/10 active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Day summary · 7-day trace</p>
            <h3
              id="night-day-title"
              className="mt-1.5 pr-12 font-night-display text-[26px] font-bold leading-[1.05] tracking-tight text-[#F4F1E8]"
            >
              {fullDate}
            </h3>
            <span
              className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-night-mono text-xs uppercase tracking-[0.14em] ${cfg.chip}`}
            >
              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {cfg.label}
            </span>
          </div>

          <div className="overflow-y-auto overscroll-contain p-5 sm:p-6">
            <p className="sr-only" aria-live="polite">
              Showing {fullDate}: {cfg.label}, {pct}% adherence, {missed} dose{missed === 1 ? '' : 's'} missed,{' '}
              {symptoms.length ? `symptoms: ${symptoms.join(', ')}` : 'no symptoms reported'}.
            </p>

            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <dt className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#EFEDE4]/55">Adherence</dt>
                <dd className="mt-1.5 font-night-display text-[32px] font-extrabold leading-none tracking-tight text-[#F4F1E8]">
                  {pct}%
                </dd>
                <p className="mt-1.5 text-xs leading-snug text-[#EFEDE4]/55">of scheduled doses taken</p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <dt className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#EFEDE4]/55">Doses missed</dt>
                <dd className="mt-1.5 font-night-display text-[32px] font-extrabold leading-none tracking-tight text-[#F4F1E8]">
                  {missed}
                </dd>
                <p className="mt-1.5 text-xs leading-snug text-[#EFEDE4]/55">
                  {missed === 0 ? 'No dose was skipped' : `${missed} dose${missed === 1 ? '' : 's'} skipped`}
                </p>
              </div>
            </dl>

            <section className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4" aria-labelledby="night-day-how">
              <h4 id="night-day-how" className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#F5BC6E]">
                How {firstName} was
              </h4>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#EFEDE4]/90">
                {day.note || 'No note was logged for this day.'}
              </p>
            </section>

            <section className="mt-4" aria-labelledby="night-day-symptoms">
              <h4 id="night-day-symptoms" className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#F5BC6E]">
                Reported symptoms
              </h4>
              {symptoms.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {symptoms.map((symptom) => (
                    <li
                      key={symptom}
                      className="rounded-full border border-[#F2B45E]/30 bg-[#F2B45E]/10 px-3 py-1 text-xs font-semibold text-[#F5BC6E]"
                    >
                      {capitalizeFirst(symptom)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm italic text-[#EFEDE4]/55">No symptoms reported this day.</p>
              )}
            </section>

            {repeats.map(({ symptom, days }) => (
              <div
                key={symptom}
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#F2B45E]/25 bg-[#F2B45E]/[0.08] p-3.5 text-[13px] leading-relaxed text-[#F5DDB3]"
              >
                <Repeat2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F5BC6E]" aria-hidden="true" />
                <p>
                  <strong className="font-semibold">{capitalizeFirst(symptom)}</strong> also came up on {days.join(', ')}.
                  A symptom that repeats across days is easier to catch — worth mentioning at the next doctor visit.
                </p>
              </div>
            ))}

            {relatedLogs.length > 0 && (
              <section className="mt-5 border-t border-white/10 pt-4" aria-labelledby="night-day-calls">
                <h4 id="night-day-calls" className="font-night-mono text-xs uppercase tracking-[0.16em] text-[#F5BC6E]">
                  Call summary from this day
                </h4>
                <div className="mt-2.5 space-y-2.5">
                  {relatedLogs.map((log) => (
                    <article key={log.log_id} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-night-display text-[16px] font-semibold text-[#F4F1E8]">
                          <PhoneCall className="h-3.5 w-3.5 text-[#F5BC6E]" aria-hidden="true" />
                          {log.scenario || 'Voice check-in'}
                        </span>
                        <span className="font-night-mono text-xs text-[#EFEDE4]/50">
                          {triageLabel(log.triage_level)}
                          {clockTime(log.timestamp) ? ` · ${clockTime(log.timestamp)}` : ''}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#EFEDE4]/75">{log.english_summary}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => onSelect(index - 1)}
                disabled={index === 0}
                className={`${BTN_GHOST} flex-1 disabled:cursor-not-allowed disabled:opacity-35`}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous day
              </button>
              <button
                type="button"
                onClick={() => onSelect(index + 1)}
                disabled={index === timeline.length - 1}
                className={`${BTN_GHOST} flex-1 disabled:cursor-not-allowed disabled:opacity-35`}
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

export default function FamilyNightWatch({ state, onConfirmRefill, onTemplateChange }) {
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
  const firstName = (profile.parent_name || 'Kamla').split(' ')[0];
  const caregiver = (profile.child_name || 'Aarav').split(' ')[0];
  const takenCount = medications.filter((m) => m.taken_today).length;
  const openRefills = medications.filter((m) => m.refill_flag_open);
  const lastLog = callLogs[0] || null;
  const avgAdherence = driftTimeline?.length
    ? Math.round(driftTimeline.reduce((s, d) => s + (Number(d.adherence_pct) || 0), 0) / driftTimeline.length)
    : 0;
  const validIndex = dayIndex !== null && dayIndex >= 0 && dayIndex < driftTimeline.length ? dayIndex : null;

  return (
    <div className="theme-night night-canvas font-night-body text-[#EFEDE4]">
      <div className="mx-auto w-full max-w-6xl px-3 pb-16 pt-4 sm:px-6 sm:pt-5">
        <FamilyLayoutSwitch variant="night" value="night" onChange={onTemplateChange} />

        {/* Masthead */}
        <header className="mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 font-night-mono text-xs uppercase tracking-[0.2em] text-[#8FE5C4]">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#8FE5C4] opacity-50 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8FE5C4]" />
              </span>
              Family watch · {profile.parent_city?.split(',')[0] || 'Guwahati'}
            </p>
            <h1 className="mt-2.5 text-balance font-night-display text-[36px] font-extrabold leading-[0.95] tracking-tight text-[#F4F1E8] sm:text-[50px]">
              {profile.parent_name}, <span className="text-[#F2B45E]">in view.</span>
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#EFEDE4]/65">
              {profile.parent_age} yrs · {profile.parent_city} · Caregiver {caregiver} ({profile.child_city}). One quiet
              place for her medicines, her calls and her week.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setBriefOpen(true)} className={BTN_AMBER}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              Doctor handoff brief
            </button>
            {whatsappRefill?.url && (
              <a href={whatsappRefill.url} target="_blank" rel="noreferrer" className={BTN_GHOST}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp {profile.chemist_name || 'chemist'}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </header>

        <div className="mt-6 space-y-4 sm:space-y-5">
          <LiveSignal liveCall={liveCall} profile={profile} />

          {/* Hero: dial + latest call */}
          <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <DialPanel meds={medications} now={now} takenCount={takenCount} />
            </div>
            <div className="lg:col-span-7">
              <LatestCall log={lastLog} />
            </div>
          </div>

          {/* Medicine trays */}
          <section
            aria-labelledby="night-supply-title"
            className="rounded-[28px] border border-white/[0.08] bg-[#0A1B20]/80 p-4 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:p-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Medicine trays</p>
                <h2
                  id="night-supply-title"
                  className="mt-1 font-night-display text-[26px] font-bold leading-none tracking-tight text-[#F4F1E8] sm:text-[30px]"
                >
                  What is left in the strips
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {openRefills.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F2B45E]/30 bg-[#F2B45E]/10 px-3 py-1.5 font-night-mono text-xs uppercase tracking-[0.12em] text-[#F5BC6E]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {openRefills.length} refill{openRefills.length === 1 ? '' : 's'} due
                  </span>
                ) : (
                  <span className="rounded-full border border-[#86E0BE]/25 bg-[#86E0BE]/10 px-3 py-1.5 font-night-mono text-xs uppercase tracking-[0.12em] text-[#8FE5C4]">
                    Strips stocked
                  </span>
                )}
              </div>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#EFEDE4]/60">
              Strip counts update after every call. The refill flag opens at three days of supply or less.
            </p>

            <div className="mt-4 border-y border-white/[0.08] py-3">
              <CapsuleKey />
            </div>

            {medications.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm italic text-[#EFEDE4]/55">
                No medicines yet. Snap a prescription from the Parent tab to add the first one.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {medications.map((med, idx) => (
                  <SupplyCard key={med.medication_id} med={med} now={now} onConfirmRefill={onConfirmRefill} index={idx} />
                ))}
              </div>
            )}

            {duplicateSalts?.length > 0 && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#F2B45E]/25 bg-[#F2B45E]/[0.07] px-4 py-3 text-xs leading-relaxed text-[#F5DDB3]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F5BC6E]" aria-hidden="true" />
                <p>
                  <span className="font-semibold">Duplicate salt alert: </span>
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

          {/* 7-day trace */}
          <section
            aria-labelledby="night-week-title"
            className="rounded-[28px] border border-white/[0.08] bg-[#0A1B20]/80 p-3 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:p-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 px-1 sm:px-0">
              <div>
                <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">The last seven days</p>
                <h2
                  id="night-week-title"
                  className="mt-1 font-night-display text-[26px] font-bold leading-none tracking-tight text-[#F4F1E8] sm:text-[30px]"
                >
                  Adherence, traced day by day
                </h2>
              </div>
              <div className="text-right">
                <p className="font-night-display text-[32px] font-extrabold leading-none tracking-tight text-[#F4F1E8]">
                  {avgAdherence}%
                </p>
                <p className="mt-1 font-night-mono text-xs uppercase tracking-[0.14em] text-[#EFEDE4]/50">
                  7-day average
                </p>
              </div>
            </div>
            <div className="mt-5">
              <WeeklyTrace timeline={driftTimeline} firstName={firstName} onSelect={(idx) => setDayIndex(idx)} />
            </div>
          </section>

          {/* Call log */}
          <section aria-labelledby="night-calls-title" className="pt-1">
            <div className="flex flex-wrap items-end justify-between gap-3 px-1 sm:px-0">
              <div>
                <p className="font-night-mono text-xs uppercase tracking-[0.2em] text-[#F5BC6E]">Call log</p>
                <h2
                  id="night-calls-title"
                  className="mt-1 font-night-display text-[26px] font-bold leading-none tracking-tight text-[#F4F1E8] sm:text-[30px]"
                >
                  Every check-in, in English
                </h2>
              </div>
              <span className="font-night-mono text-xs uppercase tracking-[0.14em] text-[#EFEDE4]/50">
                {callLogs.length} {callLogs.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {callLogs.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm italic text-[#EFEDE4]/55">
                No calls yet. Start a live call from the Parent tab and {caregiver} will see the English summary here.
              </p>
            ) : (
              <ol className="mt-4 space-y-3">
                {callLogs.map((log) => {
                  const cfg = nightStatus(log.triage_level);
                  const conflicts = log.food_conflicts_triggered || [];
                  const symptoms = log.symptoms_reported || [];
                  const checks = log.pipeline_slip?.tool_calls;
                  return (
                    <li key={log.log_id}>
                      <article className="rounded-[24px] border border-white/[0.08] bg-[#0A1B20]/75 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-night-mono text-xs uppercase tracking-[0.14em] ${cfg.chip}`}
                          >
                            {cfg.label}
                          </span>
                          <span className="font-night-mono text-xs text-[#EFEDE4]/55">
                            {timeStamp(log.timestamp)} · {log.language}
                          </span>
                          {checks > 0 && (
                            <span className="ml-auto font-night-mono text-xs text-[#EFEDE4]/45">
                              {checks} safety {checks === 1 ? 'check' : 'checks'}
                            </span>
                          )}
                          {typeof log.adherence_confidence === 'number' && log.adherence_measured === true && (
                            <span className="font-night-mono text-xs text-[#EFEDE4]/45">
                              adherence {Math.round(log.adherence_confidence * 100)}%
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 font-night-display text-[20px] font-semibold leading-snug tracking-tight text-[#F4F1E8]">
                          {log.scenario}
                        </h3>
                        {log.parent_utterance && (
                          <p className="mt-1.5 text-sm italic leading-relaxed text-[#EFEDE4]/60">
                            “{log.parent_utterance_en || log.parent_utterance}”
                          </p>
                        )}
                        <p className="mt-2 text-sm leading-relaxed text-[#EFEDE4]/85">{log.english_summary}</p>
                        {(log.dose_confirmed || conflicts.length > 0 || log.pill_discrepancy_flagged || symptoms.length > 0) && (
                          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Flags from this call">
                            {log.dose_confirmed && (
                              <li className="inline-flex items-center gap-1 rounded-full border border-[#86E0BE]/25 bg-[#86E0BE]/10 px-2.5 py-0.5 text-xs font-semibold text-[#8FE5C4]">
                                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                                Dose confirmed
                              </li>
                            )}
                            {conflicts.map((fc, i) => (
                              <li
                                key={`${fc.food_label}-${i}`}
                                className="inline-flex items-center gap-1 rounded-full border border-[#F2B45E]/25 bg-[#F2B45E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F5BC6E]"
                              >
                                {fc.food_label} + {fc.medication}
                              </li>
                            ))}
                            {log.pill_discrepancy_flagged && (
                              <li className="inline-flex items-center gap-1 rounded-full border border-[#F2B45E]/25 bg-[#F2B45E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F5BC6E]">
                                Strip count: {log.reported_pill_count} vs {log.expected_pill_count} expected
                              </li>
                            )}
                            {symptoms.map((s, i) => (
                              <li
                                key={`${s}-${i}`}
                                className="inline-flex items-center rounded-full border border-[#FF8F86]/25 bg-[#FF8F86]/10 px-2.5 py-0.5 text-xs font-semibold text-[#FF9C92]"
                              >
                                Symptom: {s}
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/10 pt-4 font-night-mono text-xs tracking-wide text-[#EFEDE4]/45">
          <span>Built on Sarvam Voice Agents (Samvaad), 105B, Saaras, Bulbul, Prism, Translate &amp; Document AI</span>
          <span>Safety arithmetic stays in the deterministic engine</span>
        </footer>
      </div>

      <NightDayModal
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
