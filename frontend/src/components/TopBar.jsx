import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  LayoutDashboard,
  Columns2,
  ChevronDown,
  RotateCcw,
  PhoneCall,
  ScanLine,
  AlertTriangle,
  Sparkles,
  Pill,
} from 'lucide-react';

const DEMO_ITEMS = [
  {
    id: 'morning_chai_bluff',
    icon: PhoneCall,
    tones: {
      default: 'bg-[#1D4B3C]/10 text-[#1D4B3C]',
      paper: 'bg-[#1E5B46]/10 text-[#1E5B46]',
      night: 'bg-[#86E0BE]/10 text-[#86E0BE]',
    },
    title: 'Morning call · chai conflict + pill bluff',
    meta: 'Hindi · thyroid tablet, chai 10 min later, strip count mismatch',
  },
  {
    id: 'dizzy_red_alert',
    icon: AlertTriangle,
    tones: {
      default: 'bg-[#A8432C]/10 text-[#A8432C]',
      paper: 'bg-[#A63D24]/10 text-[#A63D24]',
      night: 'bg-[#FF8F86]/10 text-[#FF8F86]',
    },
    title: 'Dizzy + skipped meal · red alert',
    meta: 'Tamil · emergency guidance and family SOS escalation',
  },
  {
    id: 'blurry_duplicate_rx',
    icon: ScanLine,
    tones: {
      default: 'bg-[#A9772A]/15 text-[#8A5E1C]',
      paper: 'bg-[#8A5A12]/10 text-[#8A5A12]',
      night: 'bg-[#F2B45E]/10 text-[#F2B45E]',
    },
    title: 'Blurry prescription · OCR refusal',
    meta: 'Bengali · refuses unclear scan and flags duplicate salt',
  },
];

/**
 * Three skins so the family templates feel like one product:
 *  default → warm off-white + teal (Original)
 *  paper   → The Ledger (newsprint, ink, rust, serif)
 *  night   → Night Watch (midnight pine, lamp amber, Bricolage)
 */
const SKINS = {
  default: {
    header: 'border-[#E1DBCE] bg-[#F3F0E8]/92 supports-[backdrop-filter]:bg-[#F3F0E8]/88',
    brandTile: 'h-9 w-9 rounded-xl bg-[#1D4B3C] text-[#F7F4EC]',
    brand: 'font-classic-display text-[20px] font-semibold leading-none tracking-tight text-[#18241F]',
    brandSub: 'mt-1 hidden truncate font-classic-body text-xs font-medium text-[#68716C] sm:block',
    navWrap: 'rounded-full border border-[#DDD6C8] bg-[#FDFCF9] p-1',
    navBtn: 'rounded-full px-3.5 font-classic-body text-[13px] font-semibold',
    navActive: 'bg-[#1D4B3C] text-[#F7F4EC]',
    navIdle: 'text-[#4B544F] hover:bg-[#18241F]/5 hover:text-[#18241F]',
    demoBtn:
      'rounded-full border border-[#DDD6C8] bg-[#FDFCF9] px-3.5 font-classic-body text-[13px] font-semibold text-[#26332D] hover:bg-white',
    spark: 'text-[#A9772A]',
    chevron: 'text-[#68716C]',
    menu: 'rounded-2xl border border-[#E1DBCE] bg-[#FDFCF9] p-2 shadow-[0_28px_60px_-24px_rgba(24,36,31,0.45)]',
    menuTitle: 'font-mono text-xs uppercase tracking-[0.14em] text-[#68716C]',
    menuItem: 'rounded-xl hover:bg-[#18241F]/[0.045]',
    itemIconRadius: 'rounded-lg',
    itemTitle: 'block font-classic-body text-[14px] font-semibold leading-snug text-[#18241F]',
    itemMeta: 'mt-0.5 block font-classic-body text-xs leading-snug text-[#68716C]',
    menuFooter: 'border-[#ECE7DC] font-classic-body text-[#68716C]',
    resetBtn:
      'rounded-full border border-[#DDD6C8] bg-[#FDFCF9] text-[#4B544F] hover:bg-white hover:text-[#18241F]',
  },
  paper: {
    header: 'border-[#1B1713]/20 bg-[#F2EBDE]/95 supports-[backdrop-filter]:bg-[#F2EBDE]/88',
    brandTile: 'h-9 w-9 rounded-[3px] bg-[#1B1713] text-[#F2EBDE]',
    brand: 'font-ledger-display text-[19px] font-black leading-none tracking-tight text-[#1B1713]',
    brandSub: 'mt-1 hidden truncate font-ledger-body text-xs italic text-[#5B5249] sm:block',
    navWrap: 'rounded-[3px] border border-[#1B1713]/25 bg-transparent p-0.5',
    navBtn: 'rounded-[2px] px-3 font-ledger-body text-[13px] font-semibold',
    navActive: 'bg-[#1B1713] text-[#F2EBDE]',
    navIdle: 'text-[#4A423B] hover:bg-[#1B1713]/8 hover:text-[#1B1713]',
    demoBtn:
      'rounded-[3px] border border-[#1B1713]/25 bg-transparent px-3 font-ledger-body text-[13px] font-semibold text-[#1B1713] hover:bg-[#1B1713]/6',
    spark: 'text-[#A63D24]',
    chevron: 'text-[#5B5249]',
    menu: 'rounded-[3px] border border-[#1B1713]/30 bg-[#F6F0E4] p-2 shadow-[0_18px_40px_-18px_rgba(27,23,19,0.55)]',
    menuTitle: 'font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B6158]',
    menuItem: 'rounded-[3px] hover:bg-[#1B1713]/6',
    itemIconRadius: 'rounded-[3px]',
    itemTitle: 'block font-ledger-body text-[15px] font-semibold leading-snug text-[#1B1713]',
    itemMeta: 'mt-0.5 block font-ledger-body text-xs leading-snug text-[#6B6158]',
    menuFooter: 'border-[#1B1713]/15 font-ledger-body italic text-[#6B6158]',
    resetBtn:
      'rounded-[3px] border border-[#1B1713]/25 bg-transparent text-[#4A423B] hover:bg-[#1B1713]/6 hover:text-[#1B1713]',
  },
  night: {
    header: 'border-white/10 bg-[#061317]/92 supports-[backdrop-filter]:bg-[#061317]/85',
    brandTile: 'h-9 w-9 rounded-2xl bg-[#F2B45E] text-[#0B1D22]',
    brand: 'font-night-display text-[18px] font-extrabold leading-none tracking-tight text-[#F4F1E8]',
    brandSub: 'mt-1 hidden truncate font-night-mono text-xs tracking-wide text-[#EFEDE4]/60 sm:block',
    navWrap: 'rounded-2xl border border-white/10 bg-white/[0.04] p-1',
    navBtn: 'rounded-xl px-3 font-night-body text-[13px] font-semibold',
    navActive: 'bg-[#F2B45E] text-[#0B1D22]',
    navIdle: 'text-[#EFEDE4]/70 hover:bg-white/[0.06] hover:text-[#F4F1E8]',
    demoBtn:
      'rounded-2xl border border-white/15 bg-white/[0.04] px-3 font-night-body text-[13px] font-semibold text-[#F4F1E8] hover:bg-white/[0.08]',
    spark: 'text-[#F2B45E]',
    chevron: 'text-[#EFEDE4]/60',
    menu: 'rounded-3xl border border-white/12 bg-[#0C2026] p-2 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.9)]',
    menuTitle: 'font-night-mono text-xs uppercase tracking-[0.16em] text-[#EFEDE4]/55',
    menuItem: 'rounded-2xl hover:bg-white/[0.06]',
    itemIconRadius: 'rounded-xl',
    itemTitle: 'block font-night-display text-[15px] font-semibold leading-snug text-[#F4F1E8]',
    itemMeta: 'mt-0.5 block font-night-body text-xs leading-snug text-[#EFEDE4]/60',
    menuFooter: 'border-white/10 font-night-body text-[#EFEDE4]/55',
    resetBtn:
      'rounded-2xl border border-white/15 bg-white/[0.04] text-[#EFEDE4]/75 hover:bg-white/[0.08] hover:text-[#F4F1E8]',
  },
};

export default function TopBar({ view, onChangeView, onRunScenario, onReset, busyScenario, appearance = 'default' }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const firstItemRef = useRef(null);
  const skinKey = SKINS[appearance] ? appearance : 'default';
  const skin = SKINS[skinKey];

  useEffect(() => {
    if (!open) return undefined;

    const onDocMouseDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => firstItemRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const runDemo = (id) => {
    setOpen(false);
    onRunScenario(id);
  };

  const navClass = (active) =>
    `inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 transition active:scale-[0.98] ${skin.navBtn} ${
      active ? skin.navActive : skin.navIdle
    }`;

  return (
    <header className={`no-print safe-top sticky top-0 z-30 border-b backdrop-blur ${skin.header}`}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className={`flex shrink-0 items-center justify-center ${skin.brandTile}`}>
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className={skin.brand} translate="no">
                DawaiSaathi
              </p>
              <p className={skin.brandSub}>Mother-tongue medicine companion</p>
            </div>
          </div>

          {/* Desktop controls */}
          <div className="flex items-center gap-2">
            <nav aria-label="Primary views" className={`hidden items-center sm:inline-flex ${skin.navWrap}`}>
              <button
                type="button"
                onClick={() => onChangeView('parent')}
                aria-current={view === 'parent' ? 'page' : undefined}
                className={navClass(view === 'parent')}
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Parent
              </button>
              <button
                type="button"
                onClick={() => onChangeView('family')}
                aria-current={view === 'family' ? 'page' : undefined}
                className={navClass(view === 'family')}
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Family
              </button>
              <button
                type="button"
                onClick={() => onChangeView('split')}
                aria-current={view === 'split' ? 'page' : undefined}
                title="View Parent and Family side by side"
                className={`hidden lg:inline-flex ${navClass(view === 'split')}`}
              >
                <Columns2 className="h-4 w-4" aria-hidden="true" />
                Split
              </button>
            </nav>

            {/* Demo menu */}
            <div className="relative" ref={menuRef}>
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                aria-controls="demo-menu"
                aria-label="Open demo scenarios"
                className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 transition active:scale-[0.98] ${skin.demoBtn}`}
              >
                <Sparkles className={`h-4 w-4 ${skin.spark}`} aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Demo</span>
                <ChevronDown
                  className={`hidden h-3.5 w-3.5 transition-transform sm:block ${skin.chevron} ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {open && (
                <div
                  id="demo-menu"
                  aria-label="Demo scenarios"
                  className={`fixed inset-x-4 top-[calc(env(safe-area-inset-top,0px)+8.25rem)] z-40 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[340px] ${skin.menu}`}
                >
                  <p className={`px-2.5 pb-1.5 pt-1 text-xs font-bold uppercase tracking-wider ${skin.menuTitle}`}>
                    Pre-baked demo calls · no live minutes
                  </p>
                  {DEMO_ITEMS.map((item, index) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        ref={index === 0 ? firstItemRef : undefined}
                        type="button"
                        disabled={Boolean(busyScenario)}
                        onClick={() => runDemo(item.id)}
                        className={`flex min-h-[56px] w-full cursor-pointer items-start gap-3 px-2.5 py-2.5 text-left transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-50 ${skin.menuItem}`}
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center ${skin.itemIconRadius} ${
                            item.tones[skinKey] || item.tones.default
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className={skin.itemTitle}>{item.title}</span>
                          <span className={skin.itemMeta}>{item.meta}</span>
                        </span>
                      </button>
                    );
                  })}
                  <p className={`mt-1 border-t px-2.5 pb-1 pt-2 text-xs leading-snug ${skin.menuFooter}`}>
                    {busyScenario ? 'Preparing demo…' : 'For the real two-way phone call, use the Parent tab.'}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onReset}
              title="Reset demo household"
              aria-label="Reset demo household"
              className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center transition active:scale-95 ${skin.resetBtn}`}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile view switcher: full-width, 44px targets */}
        <nav aria-label="Primary views" className={`grid grid-cols-2 gap-2 sm:hidden ${skin.navWrap}`}>
          <button
            type="button"
            onClick={() => onChangeView('parent')}
            aria-current={view === 'parent' ? 'page' : undefined}
            className={navClass(view === 'parent')}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Parent
          </button>
          <button
            type="button"
            onClick={() => onChangeView('family')}
            aria-current={view === 'family' ? 'page' : undefined}
            className={navClass(view === 'family')}
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            Family
          </button>
        </nav>
        <div className="h-2.5 sm:hidden" aria-hidden="true" />
      </div>
    </header>
  );
}
