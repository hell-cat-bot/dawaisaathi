import React from 'react';
import {
  Sun,
  Utensils,
  Moon,
  Camera,
  PhoneCall,
  HeartPulse,
  CheckCircle2,
  Clock,
  Globe,
  AlertCircle,
  ShieldCheck,
  ChevronRight,
  Pill,
  Sparkles,
} from 'lucide-react';
import { formatDoseDisplay, getDoseStatus, ruleLabel } from '../lib/medStatus.js';

const PERIODS = [
  { key: 'morning', title: 'Morning', Icon: Sun, accent: 'bg-[#FBF4E3] text-[#8A5E1C] ring-1 ring-inset ring-[#E8D5AE]' },
  { key: 'afternoon', title: 'Afternoon', Icon: Utensils, accent: 'bg-[#E9F1EC] text-[#1D4B3C] ring-1 ring-inset ring-[#C6DACF]' },
  { key: 'night', title: 'Night', Icon: Moon, accent: 'bg-[#EEF0F4] text-[#3B4A62] ring-1 ring-inset ring-[#D5DCE6]' },
];

const DOSE_STYLES = {
  taken: {
    card: 'border-[#C6DACF] bg-[#F1F6F3]',
    badge: 'bg-[#1D4B3C] text-[#F7F4EC]',
    icon: CheckCircle2,
  },
  due: {
    card: 'border-[#E6CE9D] bg-[#FCF7EC]',
    badge: 'bg-[#F6E8C6] text-[#6B4810] ring-1 ring-inset ring-[#E1C486]',
    icon: Clock,
  },
  upcoming: {
    card: 'border-[#E4DED2] bg-[#FAF8F3]',
    badge: 'bg-[#EFECE4] text-[#3C4641] ring-1 ring-inset ring-[#DDD6C8]',
    icon: Clock,
  },
  empty: {
    card: 'border-[#EBCDBF] bg-[#FCF4EF]',
    badge: 'bg-[#FAEEE8] text-[#8A3120] ring-1 ring-inset ring-[#E5B6A6]',
    icon: AlertCircle,
  },
};

const HERO_COPY = {
  'hi-IN': {
    salutation: 'Namaste',
    question: 'Baat karein aaj ki dawai ki?',
    note: 'Just speak naturally in Hindi — she listens gently and checks every rule for you.',
  },
  'as-IN': {
    salutation: 'Nomoskar',
    question: 'আজিৰ দৰৱৰ কথা পাতোঁনে?',
    note: 'Speak naturally in Assamese — gentle reminders and safety checks in your own voice.',
  },
  'bn-IN': {
    salutation: 'Nomoshkar',
    question: 'আজকের ওষুধের কথা বলব?',
    note: 'Speak naturally in Bengali — she listens warmly and checks every medicine rule.',
  },
  'ta-IN': {
    salutation: 'Vanakkam',
    question: 'இன்றைய மாத்திரை பற்றி பேசலாமா?',
    note: 'Speak naturally in Tamil — calm guidance and safety checks on every answer.',
  },
  'mr-IN': {
    salutation: 'Namaskar',
    question: 'आजच्या गोळीबद्दल बोलूया का?',
    note: 'Speak naturally in Marathi — warm listening and medicine safety checks.',
  },
  'te-IN': {
    salutation: 'Namaskaram',
    question: 'ఈరోజు మందుల గురించి మాట్లాడుదామా?',
    note: 'Speak naturally in Telugu — gentle reminders and every safety check included.',
  },
  'kn-IN': {
    salutation: 'Namaskara',
    question: 'ಇಂದಿನ ಮಾತ್ರೆಯ ಬಗ್ಗೆ ಮಾತನಾಡೋಣವಾ?',
    note: 'Speak naturally in Kannada — warm voice check-in with safety rules on every turn.',
  },
  'gu-IN': {
    salutation: 'Namaste',
    question: 'આજની દવાની વાત કરીએ?',
    note: 'Speak naturally in Gujarati — kind reminders and medicine safety checks.',
  },
  'ml-IN': {
    salutation: 'Namaskaram',
    question: 'ഇന്നത്തെ മരുന്നിനെക്കുറിച്ച് സംസാരിക്കാമോ?',
    note: 'Speak naturally in Malayalam — gentle check-in with safety checks every step.',
  },
  'pa-IN': {
    salutation: 'Sat Sri Akal',
    question: 'ਅੱਜ ਦੀ ਦਵਾਈ ਬਾਰੇ ਗੱਲ ਕਰੀਏ?',
    note: 'Speak naturally in Punjabi — warm listening and safety rules on every answer.',
  },
};

function todayLabel() {
  try {
    return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  } catch {
    return '';
  }
}

function relativeShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (Number.isNaN(diff)) return '';
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase();
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `today at ${time}`;
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return `yesterday at ${time}`;
  return `${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d)}, ${time}`;
}

export default function ParentDashboard({ state, onStartLiveCall, onOpenRxModal, onOpenSymptomModal, onChangeLanguage }) {
  if (!state) return null;
  const { profile, medications, languages, call_logs: callLogs = [] } = state;
  const takenCount = medications.filter((m) => m.taken_today).length;
  const totalCount = medications.length;
  const progressPct = totalCount ? Math.round((takenCount / totalCount) * 100) : 0;
  const caregiver = (profile.child_name || 'Aarav').split(' ')[0];
  const copy = HERO_COPY[profile.language_code] || HERO_COPY['hi-IN'];
  const lastLog = callLogs[0] || null;
  const now = new Date();

  return (
    <div className="font-classic-body space-y-4 text-[#18241F]">
      {/* Greeting */}
      <div className="animate-rise-in flex items-start justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#1D4B3C]">{todayLabel()}</p>
          <h1 className="mt-1.5 text-balance font-classic-display text-[30px] font-semibold leading-[1.08] tracking-[-0.02em] text-[#18241F]">
            {copy.salutation}, <em className="font-medium italic text-[#1D4B3C]">{profile.parent_name}</em>
          </h1>
        </div>
        <label className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#DDD6C8] bg-[#FDFCF9] pl-3 pr-1.5 text-xs font-semibold text-[#26332D] shadow-[0_1px_2px_rgba(24,36,31,0.04)] transition hover:border-[#C7BFAE] hover:bg-white">
          <Globe className="h-4 w-4 text-[#1D4B3C]" aria-hidden="true" />
          <span className="sr-only">Call language</span>
          <select
            value={profile.language_code}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="min-h-[40px] max-w-[104px] cursor-pointer rounded-full bg-transparent py-1 pr-1 font-classic-body text-[13px] font-semibold text-[#18241F]"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#FDFCF9] text-[#18241F]">
                {l.native}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Live call hero */}
      <section className="on-dark animate-rise-in delay-1 relative overflow-hidden rounded-[26px] border border-[#14352B] bg-gradient-to-br from-[#1D4B3C] via-[#163B2F] to-[#0E261E] p-5 text-[#F7F4EC] shadow-[0_24px_48px_-22px_rgba(20,53,43,0.65)] sm:p-6">
        <div
          className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-[#86E0BE]/14 blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-[#B4842F]/14 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative">
          <div className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.15em] text-[#C6E6D8]">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#86E0BE] opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#86E0BE]" />
            </span>
            Daily medicine call · {profile.language_name}
          </div>

          <h2 className="mt-3 text-balance font-classic-display text-[25px] font-semibold leading-[1.15] tracking-[-0.01em] text-white">
            {copy.question}
          </h2>
          <p className="mt-2 max-w-[35ch] font-classic-body text-[14.5px] leading-relaxed text-[#E3EFE9]">
            {copy.note}
          </p>

          <button
            type="button"
            onClick={onStartLiveCall}
            className="group mt-5 flex min-h-[66px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#FDFCF9] px-4 py-3 text-left text-[#18241F] shadow-[0_12px_28px_-14px_rgba(6,18,15,0.65)] transition hover:bg-white active:scale-[0.985]"
          >
            <span className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1D4B3C] text-[#F7F4EC] transition group-hover:scale-105 group-hover:bg-[#163B2F]">
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-classic-display text-[19px] font-semibold leading-tight text-[#18241F]">
                  Start live call
                </span>
                <span className="mt-0.5 block font-classic-body text-xs font-medium text-[#4B544F]">
                  Two-way voice call · about 2 minutes
                </span>
              </span>
            </span>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[#1D4B3C] transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>

          <p className="mt-3.5 flex items-start gap-2 font-classic-body text-xs leading-snug text-[#D3E5DC]">
            <ShieldCheck className="mt-px h-4 w-4 shrink-0 text-[#86E0BE]" aria-hidden="true" />
            <span>
              Food, dose and symptom safety checks run on every answer. {caregiver} receives a quiet English summary.
            </span>
          </p>
        </div>
      </section>

      {/* Today's medicines */}
      <section
        aria-labelledby="today-meds-title"
        className="animate-rise-in delay-2 rounded-[26px] border border-[#E1DBCE] bg-[#FDFCF9] p-5 shadow-[0_1px_2px_rgba(24,36,31,0.03)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pill className="h-4 w-4 text-[#1D4B3C]" aria-hidden="true" />
            <h2 id="today-meds-title" className="font-classic-display text-[19px] font-semibold leading-none tracking-tight text-[#18241F]">
              Today&apos;s medicines
            </h2>
          </div>
          <span
            className={`tabular-nums rounded-full border px-2.5 py-1 font-mono text-xs font-medium ${
              takenCount === totalCount && totalCount > 0
                ? 'border-[#C6DACF] bg-[#E9F1EC] text-[#173D31]'
                : 'border-[#E4DED2] bg-[#F4F1EA] text-[#4B544F]'
            }`}
          >
            {takenCount} of {totalCount} taken
          </span>
        </div>

        {/* Calm daily progress bar */}
        {totalCount > 0 && (
          <div
            role="progressbar"
            aria-valuenow={takenCount}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-label="Daily medicines taken"
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECE7DC]"
          >
            <div
              className="h-full rounded-full bg-[#1D4B3C] transition-[width] duration-500 ease-out"
              style={{ width: `${Math.max(takenCount > 0 ? 8 : 0, progressPct)}%` }}
            />
          </div>
        )}

        <div className="mt-4 space-y-4">
          {PERIODS.map(({ key, title, Icon, accent }) => {
            const items = medications.filter((m) => (m.period || 'morning') === key);
            if (!items.length) return null;
            return (
              <div key={key}>
                <div className="mb-2 flex items-center gap-2">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${accent}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h3 className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">{title}</h3>
                </div>

                <div className="space-y-2.5">
                  {items.map((med) => {
                    const status = getDoseStatus(med, now);
                    const tone = DOSE_STYLES[status.state] || DOSE_STYLES.upcoming;
                    const StatusIcon = tone.icon;
                    const remaining = Math.max(0, Number(med.pills_remaining) || 0);
                    return (
                      <article
                        key={med.medication_id}
                        className={`rounded-2xl border p-4 transition-colors ${tone.card}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="break-words font-classic-display text-[19px] font-semibold leading-tight text-[#18241F]">
                              {med.brand_name}
                            </h4>
                            <p className="mt-1 font-classic-body text-[13.5px] font-medium text-[#3C4641]">
                              {formatDoseDisplay(med)} · {ruleLabel(med.timing_rule)}
                            </p>
                            <p className="mt-0.5 tabular-nums font-classic-body text-xs text-[#68716C]">
                              {status.timeLabel.replace(' ', '\u00A0')}
                              <span className="text-[#7C8580]"> · {remaining} tablets left</span>
                            </p>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-classic-body text-xs font-semibold ${tone.badge}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            {status.shortLabel}
                          </span>
                        </div>

                        {med.refill_flag_open && (
                          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#EBCDBF] bg-[#FAEEE8] px-3 py-2 font-classic-body text-xs font-semibold leading-snug text-[#8A3120]">
                            <AlertCircle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                              Only {remaining} tablets left — refill alert sent to {caregiver}.
                            </span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Secondary actions — stacked icon-over-label so copy stays crisp on one line */}
      <div className="animate-rise-in delay-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenRxModal}
          className="flex min-h-[86px] cursor-pointer flex-col items-start gap-2.5 rounded-[22px] border border-[#E1DBCE] bg-[#FDFCF9] p-4 text-left shadow-[0_1px_2px_rgba(24,36,31,0.03)] transition hover:border-[#C9C1B2] hover:bg-white active:scale-[0.985]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#18241F] text-[#F7F4EC]">
            <Camera className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-classic-body text-[14.5px] font-semibold leading-tight text-[#18241F]">
              Snap prescription
            </span>
            <span className="mt-0.5 block font-classic-body text-xs leading-snug text-[#68716C]">
              Photo or clinic slip
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSymptomModal}
          className="flex min-h-[86px] cursor-pointer flex-col items-start gap-2.5 rounded-[22px] border border-[#EBCDBF] bg-[#FCF4EF] p-4 text-left shadow-[0_1px_2px_rgba(24,36,31,0.03)] transition hover:border-[#DDA994] hover:bg-[#FAEEE8] active:scale-[0.985]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A8432C] text-white">
            <HeartPulse className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-classic-body text-[14.5px] font-semibold leading-tight text-[#6E2717]">
              Not feeling well?
            </span>
            <span className="mt-0.5 block font-classic-body text-xs leading-snug text-[#8A3120]/85">
              Tell DawaiSaathi
            </span>
          </span>
        </button>
      </div>

      {/* Quiet emotional connection whisper */}
      <p className="animate-rise-in delay-4 flex items-center justify-center gap-1.5 px-2 pb-1 text-center font-classic-body text-xs leading-relaxed text-[#68716C]">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#A9772A]" aria-hidden="true" />
        <span>
          {lastLog
            ? `Last check-in ${relativeShort(lastLog.timestamp)} · ${caregiver} is updated in English.`
            : `${caregiver} can see every call summary in English on the Family tab.`}
        </span>
      </p>
    </div>
  );
}
