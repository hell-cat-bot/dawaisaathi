import React from 'react';
import { LayoutTemplate } from 'lucide-react';

const OPTIONS = [
  { id: 'classic', label: 'Original', hint: 'Soft cards' },
  { id: 'ledger', label: 'The Ledger', hint: 'Warm paper · serif' },
  { id: 'night', label: 'Night Watch', hint: 'Low-light console' },
];

const SKINS = {
  classic: {
    wrap: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#DDD6C8] pb-2.5',
    label: 'inline-flex items-center gap-1.5 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#68716C]',
    icon: 'h-3.5 w-3.5 text-[#1D4B3C]',
    group: 'flex flex-wrap gap-0.5',
    btn: 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 font-classic-body text-[13px] font-semibold leading-none transition active:scale-[0.98]',
    active: 'bg-[#18241F] text-[#F7F4EC] shadow-[0_6px_14px_-8px_rgba(24,36,31,0.55)]',
    idle: 'text-[#4B544F] hover:bg-[#18241F]/5 hover:text-[#18241F]',
    hintActive: 'font-classic-display text-xs font-normal italic leading-none text-[#F7F4EC]/75',
    hintIdle: 'font-classic-display text-xs font-normal italic leading-none text-[#7F8782]',
  },
  ledger: {
    wrap: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-[#1B1713]/20 pb-2.5',
    label: 'inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]',
    icon: 'h-3.5 w-3.5 text-[#A63D24]',
    group: 'flex flex-wrap gap-1',
    btn: 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[3px] px-3 font-ledger-body text-[13px] font-semibold leading-none transition',
    active: 'bg-[#1B1713] text-[#F2EBDE]',
    idle: 'text-[#4A423B] underline decoration-[#1B1713]/25 underline-offset-4 hover:bg-[#1B1713]/6 hover:text-[#1B1713]',
    hintActive: 'font-ledger-body text-xs font-normal italic leading-none text-[#F2EBDE]/75',
    hintIdle: 'font-ledger-body text-xs font-normal italic leading-none text-[#6B6158]',
  },
  night: {
    wrap: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-white/10 pb-1',
    label: 'inline-flex items-center gap-1.5 font-night-mono text-xs uppercase tracking-[0.16em] text-[#EFEDE4]/55',
    icon: 'h-3.5 w-3.5 text-[#F2B45E]',
    group: 'flex flex-wrap gap-1',
    btn: 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 font-night-body text-[13px] font-semibold leading-none transition',
    active: 'bg-[#F2B45E] text-[#0B1D22]',
    idle: 'text-[#EFEDE4]/65 hover:bg-white/[0.06] hover:text-[#F4F1E8]',
    hintActive: 'text-xs font-normal leading-none text-[#0B1D22]/70',
    hintIdle: 'text-xs font-normal leading-none text-[#EFEDE4]/45',
  },
};

/** Lets the caregiver compare the three family-view layouts; the choice is remembered and shareable. */
export default function FamilyLayoutSwitch({ variant = 'classic', value, onChange }) {
  const skin = SKINS[variant] || SKINS.classic;
  return (
    <div className={`no-print ${skin.wrap}`}>
      <p className={skin.label}>
        <LayoutTemplate className={skin.icon} aria-hidden="true" />
        Family view layout
      </p>
      <div role="group" aria-label="Choose family dashboard layout" className={skin.group}>
        {OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.id)}
              className={`${skin.btn} ${active ? skin.active : skin.idle}`}
            >
              {opt.label}
              <span className={`hidden sm:inline ${active ? skin.hintActive : skin.hintIdle}`}>{opt.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
