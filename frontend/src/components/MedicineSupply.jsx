import React from 'react';
import { AlertTriangle, Check, CheckCircle2, Clock, MessageCircle, PackageCheck } from 'lucide-react';
import ClassicSectionHeader from './ClassicSectionHeader.jsx';
import { formatDoseDisplay, getDoseStatus, getStripSlots, ruleLabel } from '../lib/medStatus.js';

const DOSE_TONES = {
  taken: {
    panel: 'border-[#C6DACF] bg-[#E9F1EC]',
    text: 'text-[#173D31]',
    icon: CheckCircle2,
  },
  due: {
    panel: 'border-[#E8D5AE] bg-[#F8F0DE]',
    text: 'text-[#6E4B12]',
    icon: Clock,
  },
  upcoming: {
    panel: 'border-[#E4DED2] bg-[#F4F1EA]',
    text: 'text-[#3C4641]',
    icon: Clock,
  },
  empty: {
    panel: 'border-[#EBCDBF] bg-[#FAEEE8]',
    text: 'text-[#7E2D1B]',
    icon: AlertTriangle,
  },
};

/** One tablet in the strip tray. Shape + colour carry the meaning, not colour alone. */
function StripSlot({ type }) {
  if (type === 'today') {
    return (
      <span className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#B4842F] bg-[#FBF4E3]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#B4842F]" />
      </span>
    );
  }
  if (type === 'later') {
    return (
      <span className="flex h-4 w-4 items-center justify-center">
        <span className="h-3 w-3 rounded-full bg-[#1D4B3C] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]" />
      </span>
    );
  }
  if (type === 'taken') {
    return (
      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1D4B3C] text-[#F7F4EC]">
        <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex h-4 w-4 items-center justify-center">
      <span className="h-3 w-3 rounded-full border border-dashed border-[#B8B1A3] bg-[#FDFCF9]" />
    </span>
  );
}

const LEGEND = [
  { type: 'today', label: 'Today’s dose' },
  { type: 'later', label: 'Later supply' },
  { type: 'used', label: 'Already used' },
  { type: 'taken', label: 'Taken today' },
];

function SupplyCard({ med, now, onConfirmRefill }) {
  const status = getDoseStatus(med, now);
  const tone = DOSE_TONES[status.state] || DOSE_TONES.upcoming;
  const StatusIcon = tone.icon;
  const low = Boolean(med.refill_flag_open);
  const { remaining, stripSize, takenToday, hasToday, laterCount, usedCount, days, slots } = getStripSlots(med);
  const daysLabel = `${days} day${days === 1 ? '' : 's'}`;

  let summaryLine;
  if (status.state === 'empty') {
    summaryLine = 'The strip is empty — mark a refill once it is bought.';
  } else if (takenToday) {
    summaryLine =
      remaining === 0
        ? 'Today’s dose was the last tablet in the strip.'
        : `${remaining} tablet${remaining === 1 ? '' : 's'} left after today’s dose.`;
  } else if (laterCount === 0) {
    summaryLine = 'Only today’s tablet is left.';
  } else {
    summaryLine = `1 for today + ${laterCount} for later days.`;
  }

  const slotDescription = [
    `${remaining} of ${stripSize} tablets left.`,
    hasToday ? 'One tablet is highlighted for today.' : '',
    takenToday ? 'Today’s tablet is marked taken.' : '',
    laterCount > 0 ? `${laterCount} for later days.` : '',
    usedCount > 0 ? `${usedCount} already used.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={`flex h-full flex-col rounded-2xl border p-4 transition-colors sm:p-5 ${
        low ? 'border-[#EBCDBF] bg-[#FCF4EF] hover:border-[#DDA994]' : 'border-[#E7E1D5] bg-[#FAF8F3] hover:border-[#D4CCBD]'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-classic-display text-[22px] font-semibold leading-tight tracking-tight text-[#18241F]">
            {med.brand_name}
          </h3>
          <p className="mt-1 break-words font-classic-body text-[13px] leading-snug text-[#68716C]">
            {(med.active_salts || []).join(' + ')} · <span className="whitespace-nowrap">{formatDoseDisplay(med)}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className={`tabular-nums font-classic-display text-[34px] font-semibold leading-none tracking-tight ${
              low ? 'text-[#A8432C]' : 'text-[#18241F]'
            }`}
          >
            {remaining}
          </p>
          <p className="mt-1.5 font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">left</p>
          <p className="mt-0.5 font-classic-body text-xs text-[#7C8580]">
            {remaining > stripSize ? `across ${Math.ceil(remaining / stripSize)} strips` : `of ${stripSize}-tablet strip`}
          </p>
        </div>
      </div>

      {/* Today's dose state: taken vs yet to take vs later today */}
      <div
        className={`mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 ${tone.panel}`}
      >
        <span className={`inline-flex items-center gap-1.5 font-classic-body text-[13px] font-semibold ${tone.text}`}>
          <StatusIcon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          {status.label}
        </span>
        <span className={`font-classic-body text-xs font-medium ${tone.text} opacity-85`}>{status.detail}</span>
      </div>

      {/* Strip tray: today's dose, later supply, used slots */}
      <div
        role="img"
        aria-label={`${med.brand_name} strip: ${slotDescription}`}
        className="mt-4 inline-grid grid-cols-5 gap-[6px] self-start rounded-xl border border-[#E7E1D5] bg-[#F3EFE6] px-3 py-2.5"
      >
        {slots.map((type, idx) => (
          <StripSlot key={`${type}-${idx}`} type={type} />
        ))}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3">
        <p className="font-classic-body text-[13px] font-medium leading-snug text-[#3C4641]">{summaryLine}</p>
        {!low && status.state !== 'empty' && (
          <p className="font-classic-body text-xs text-[#7C8580]">About {daysLabel} of supply left</p>
        )}
      </div>

      {low && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EBCDBF] pt-4">
          <p className="inline-flex items-center gap-1.5 font-classic-body text-[13px] font-semibold text-[#8A3120]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {days <= 0 ? 'Refill needed now' : `Refill needed · ${daysLabel} left`}
          </p>
          <button
            type="button"
            onClick={() => onConfirmRefill(med.medication_id)}
            aria-label={`Mark refill bought for ${med.brand_name}, add ${stripSize} tablets`}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#18241F] px-4 font-classic-body text-[13px] font-semibold text-[#F7F4EC] transition hover:bg-[#24352E] active:scale-[0.98]"
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            Refill bought (+{stripSize})
          </button>
        </div>
      )}

      {status.state === 'empty' && !low && (
        <p className="mt-3 font-classic-body text-[13px] font-semibold text-[#8A3120]">
          Refill alert is open · {ruleLabel(med.timing_rule)} dose is waiting.
        </p>
      )}
    </article>
  );
}

export default function MedicineSupply({ medications, duplicateSalts, whatsappRefill, profile, onConfirmRefill }) {
  const now = new Date();
  const hasOpenRefills = medications.some((m) => m.refill_flag_open);
  return (
    <section
      aria-labelledby="medicine-supply-title"
      className="rounded-2xl border border-[#E1DBCE] bg-[#FDFCF9] p-5 sm:p-7"
    >
      <ClassicSectionHeader
        id="medicine-supply-title"
        index="02"
        eyebrow="The medicine shelf"
        title="Medicine supply"
        sub="Strip counts update after every call. The refill flag opens at three days of supply or less."
        right={
          whatsappRefill?.url ? (
            <a
              href={whatsappRefill.url}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 font-classic-body text-[13px] font-semibold transition active:scale-[0.98] ${
                hasOpenRefills
                  ? 'border-[#1D4B3C]/40 bg-[#E9F1EC] text-[#173D31] hover:bg-[#DCE9E1]'
                  : 'border-[#1D4B3C]/30 text-[#1D4B3C] hover:bg-[#1D4B3C]/6'
              }`}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp {profile?.chemist_name || 'chemist'}
            </a>
          ) : null
        }
      />

      {/* Shared legend so the strip is readable before opening any card */}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[#ECE7DC] py-3">
        <span className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">Strip key</span>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {LEGEND.map((item) => (
            <li key={item.type} className="flex items-center gap-1.5 font-classic-body text-[13px] text-[#3C4641]">
              <StripSlot type={item.type} />
              {item.label}
            </li>
          ))}
        </ul>
      </div>

      {medications.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-[#DDD6C8] bg-[#F8F5EF] p-5 text-center font-classic-body text-sm text-[#68716C]">
          No medicines yet. Snap a prescription from the Parent tab to add the first one.
        </p>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {medications.map((med) => (
            <SupplyCard key={med.medication_id} med={med} now={now} onConfirmRefill={onConfirmRefill} />
          ))}
        </div>
      )}

      {duplicateSalts?.length > 0 && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#E8D5AE] bg-[#F8F0DE] px-4 py-3 font-classic-body text-[13px] leading-relaxed text-[#61440E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A9772A]" aria-hidden="true" />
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
  );
}
