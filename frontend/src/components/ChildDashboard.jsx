import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  FileText,
  Phone,
  PhoneCall,
  Pill,
  ShieldAlert,
} from 'lucide-react';
import FamilyBriefModal from './FamilyBriefModal.jsx';
import ClassicSectionHeader from './ClassicSectionHeader.jsx';
import MedicineSupply from './MedicineSupply.jsx';
import SevenDayPattern from './SevenDayPattern.jsx';
import { triageLabel } from '../lib/medStatus.js';

/* ————————————————————————————————————————————————————————————————
   Original family layout — warm bone paper, deep evergreen ink,
   Fraunces display + IBM Plex Sans. Quiet, legible, built around
   hairlines and numbered sections instead of coloured card grids.
   ———————————————————————————————————————————————————————————————— */

function relativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (Number.isNaN(diff)) return '';
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`;
}

function turnClock(iso) {
  try {
    return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return '';
  }
}

const STATUS_PILL = {
  GREEN: 'border-[#C6DACF] bg-[#E9F1EC] text-[#173D31]',
  AMBER: 'border-[#E8D5AE] bg-[#F8F0DE] text-[#74500F]',
  RED: 'border-transparent bg-[#A8432C] text-white',
};
const STATUS_DOT = {
  GREEN: 'bg-[#2E7D5F]',
  AMBER: 'bg-[#B4842F]',
  RED: 'bg-white/90',
};

function StatusPill({ level, children }) {
  const key = STATUS_PILL[level] ? level : 'GREEN';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-medium uppercase tracking-[0.12em] ${STATUS_PILL[key]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[key]}`} aria-hidden="true" />
      {children ?? triageLabel(level)}
    </span>
  );
}

const FLAG_TONES = {
  confirmed: 'border-[#C6DACF] bg-[#E9F1EC] text-[#173D31]',
  caution: 'border-[#E8D5AE] bg-[#F8F0DE] text-[#74500F]',
  symptom: 'border-[#EDC9BB] bg-[#FAEEE8] text-[#8A3120]',
};
const FLAG_BASE =
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-classic-body text-xs font-semibold leading-tight';

/* The four figures sit in one connected strip, divided by hairlines. */
const CELL_BORDERS = [
  'border-b border-r border-[#ECE7DC] lg:border-b-0',
  'border-b border-[#ECE7DC] lg:border-b-0 lg:border-r',
  'border-r border-[#ECE7DC]',
  '',
];

function StatCell({ index, icon: Icon, label, value, hint, tone = 'ink', small = false }) {
  const toneText = tone === 'clay' ? 'text-[#A8432C]' : tone === 'evergreen' ? 'text-[#1D4B3C]' : 'text-[#18241F]';
  const iconTone = tone === 'clay' ? 'text-[#A8432C]' : tone === 'evergreen' ? 'text-[#1D4B3C]' : 'text-[#7F8782]';
  return (
    <div className={`px-4 py-4 sm:px-6 sm:py-5 ${CELL_BORDERS[index]}`}>
      <div className="flex min-h-[32px] items-start gap-2 sm:min-h-0 sm:items-center">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 sm:mt-0 ${iconTone}`} strokeWidth={1.75} aria-hidden="true" />
        <dt className="font-mono text-xs font-medium uppercase leading-4 tracking-[0.14em] text-[#68716C]">{label}</dt>
      </div>
      <dd
        className={`mt-3 text-balance tabular-nums font-classic-display font-semibold tracking-tight ${toneText} ${
          small ? 'text-[21px] leading-[1.15] sm:text-[25px]' : 'text-[32px] leading-none sm:text-[36px]'
        }`}
      >
        {value}
      </dd>
      {hint && <dd className="mt-2 font-classic-body text-[13px] leading-snug text-[#68716C]">{hint}</dd>}
    </div>
  );
}

function CallEntry({ log }) {
  const checks = log.pipeline_slip?.tool_calls;
  const hasAdherence = typeof log.adherence_confidence === 'number' && log.adherence_measured === true;
  return (
    <article className="rounded-xl border border-[#ECE7DC] bg-[#F8F5EF] p-4 transition-colors hover:border-[#D9D1C2] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <StatusPill level={log.triage_level} />
        <span className="tabular-nums font-mono text-xs text-[#68716C]">
          {relativeTime(log.timestamp)} · {log.language}
          {hasAdherence ? ` · adherence ${Math.round(log.adherence_confidence * 100)}%` : ''}
          {checks > 0 ? ` · ${checks} safety ${checks === 1 ? 'check' : 'checks'}` : ''}
        </span>
      </div>

      <h3 className="mt-2.5 font-classic-display text-[20px] font-semibold leading-snug tracking-tight text-[#18241F]">
        {log.scenario}
      </h3>

      {log.parent_utterance && (
        <p className="mt-2.5 border-l-2 border-[#D5CDBE] pl-3.5 font-classic-display text-[15px] italic leading-relaxed text-[#4B544F]">
          <span className="sr-only">Parent said: </span>“{log.parent_utterance_en || log.parent_utterance}”
        </p>
      )}

      <p className="mt-2.5 break-words font-classic-body text-[15px] leading-relaxed text-[#26332D]">{log.english_summary}</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {log.dose_confirmed && (
          <span className={`${FLAG_BASE} ${FLAG_TONES.confirmed}`}>
            <Pill className="h-3 w-3" aria-hidden="true" />
            Dose confirmed
          </span>
        )}
        {(log.food_conflicts_triggered || []).map((fc, i) => (
          <span key={`${fc.food_label}-${i}`} className={`${FLAG_BASE} ${FLAG_TONES.caution}`}>
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {fc.food_label} + {fc.medication}
          </span>
        ))}
        {log.pill_discrepancy_flagged && (
          <span className={`${FLAG_BASE} ${FLAG_TONES.caution}`}>
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            Pill count mismatch: {log.reported_pill_count} left vs {log.expected_pill_count} expected
          </span>
        )}
        {(log.symptoms_reported || []).map((s, i) => (
          <span key={`s-${i}`} className={`${FLAG_BASE} ${FLAG_TONES.symptom}`}>
            Symptom: {s}
          </span>
        ))}
      </div>
    </article>
  );
}

export default function ChildDashboard({ state, onConfirmRefill }) {
  const [showBrief, setShowBrief] = useState(false);
  if (!state) return null;

  const {
    profile,
    medications,
    call_logs: callLogs,
    drift_timeline: driftTimeline,
    whatsapp_refill: whatsappRefill,
    clinical_brief: clinicalBrief,
    last_triage: lastTriage,
    live_call: liveCall,
    duplicate_salt_alerts: duplicateSalts,
  } = state;

  const caregiver = (profile.child_name || 'Aarav').split(' ')[0];
  const takenCount = medications.filter((m) => m.taken_today).length;
  const dosesLeft = medications.length - takenCount;
  const openRefills = medications.filter((m) => m.refill_flag_open);
  const lastLog = callLogs[0] || null;
  const avgAdherence = driftTimeline?.length
    ? Math.round(driftTimeline.reduce((s, d) => s + (Number(d.adherence_pct) || 0), 0) / driftTimeline.length)
    : 0;
  const liveTriage = liveCall?.triage_level;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Family SOS banner when a RED triage is active */}
      {lastTriage?.triage_level === 'RED' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#7F2C19] bg-[#8E2F1E] p-5 text-[#FDF6F0] shadow-[0_24px_50px_-24px_rgba(126,44,25,0.8)] sm:p-6"
        >
          <div className="flex items-start gap-3.5">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12">
              <ShieldAlert className="h-5 w-5 text-[#FBE3D6]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#F6D2C2]">
                Emergency alert · {profile.parent_name}
              </p>
              <p className="mt-1.5 max-w-xl font-classic-display text-[20px] font-semibold leading-snug text-white sm:text-[22px]">
                {lastTriage.action_en}
              </p>
            </div>
          </div>
          <a
            href="tel:108"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#FDF6F0] px-5 font-classic-body text-sm font-semibold text-[#8E2F1E] transition hover:bg-white active:scale-[0.98]"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Call 108
          </a>
        </div>
      )}

      {/* Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-2xl">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#1D4B3C]">Family dashboard</p>
          <h1 className="mt-2 text-balance font-classic-display text-[34px] font-semibold leading-[1.02] tracking-[-0.02em] text-[#18241F] sm:text-[46px]">
            {profile.parent_name}&apos;s care, <em className="font-medium italic text-[#1D4B3C]">in English.</em>
          </h1>
          <p className="mt-2.5 font-classic-body text-[15px] leading-relaxed text-[#5E6762]">
            {profile.parent_age} yrs · {profile.parent_city}
            <span className="mx-1.5 text-[#B9B2A4]" aria-hidden="true">
              /
            </span>
            Caregiver {caregiver} · {profile.child_city}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {liveCall?.active ? (
            <span className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#EBCDBF] bg-[#FAEEE8] px-3.5 font-classic-body text-[13px] font-semibold text-[#8A3120]">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#C2543B] opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#A8432C]" />
              </span>
              Live call in progress
            </span>
          ) : (
            <span className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#DCD5C7] bg-[#FDFCF9] px-3.5 font-classic-body text-[13px] font-semibold text-[#3C4641]">
              <span className="h-2 w-2 rounded-full bg-[#2E7D5F]" aria-hidden="true" />
              Live sync on
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowBrief(true)}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#1D4B3C] px-5 font-classic-body text-[13px] font-semibold text-[#F7F4EC] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_12px_24px_-14px_rgba(29,75,60,0.85)] transition hover:bg-[#163B2F] active:scale-[0.98]"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Doctor handoff brief
          </button>
        </div>
      </header>

      {/* Figures strip */}
      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#E1DBCE] bg-[#FDFCF9] lg:grid-cols-4">
        <StatCell
          index={0}
          icon={CheckCircle2}
          label="Taken today"
          tone="evergreen"
          value={
            <>
              {takenCount}
              <span className="font-normal text-[#B3AC9F]"> / {medications.length}</span>
            </>
          }
          hint={dosesLeft === 0 ? 'All doses confirmed today' : `${dosesLeft} dose${dosesLeft === 1 ? '' : 's'} still to take today`}
        />
        <StatCell
          index={1}
          icon={Pill}
          label="Refills needed"
          tone={openRefills.length ? 'clay' : 'ink'}
          value={String(openRefills.length)}
          hint={openRefills.length ? openRefills.map((m) => m.brand_name).join(', ') : 'Every strip is well stocked'}
        />
        <StatCell
          index={2}
          icon={PhoneCall}
          label="Last call"
          small
          value={lastLog ? relativeTime(lastLog.timestamp) : 'No calls yet'}
          hint={lastLog ? `${triageLabel(lastLog.triage_level)} · ${lastLog.scenario}` : 'Start a live call from the Parent tab'}
        />
        <StatCell
          index={3}
          icon={Clock}
          label="7-day adherence"
          tone="evergreen"
          value={`${avgAdherence}%`}
          hint="Average of the daily pill ledger"
        />
      </dl>

      {/* Live call transcript (in progress) */}
      {liveCall?.active && (
        <section
          aria-labelledby="live-call-title"
          className="rounded-2xl border border-[#EBCDBF] bg-[#FDFCF9] p-5 shadow-[0_24px_60px_-36px_rgba(120,50,30,0.45)] sm:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#A8432C]">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#C2543B] opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#A8432C]" />
                </span>
                On the call right now
              </p>
              <h2
                id="live-call-title"
                className="mt-2 font-classic-display text-[24px] font-semibold leading-tight tracking-tight text-[#18241F] sm:text-[28px]"
              >
                {profile.parent_name.split(' ')[0]} is speaking with DawaiSaathi
              </h2>
              <p className="mt-1.5 font-classic-body text-[13px] text-[#68716C]">
                {liveCall.language_code} · started {relativeTime(liveCall.started_at)} · English notes appear live
              </p>
            </div>
            <StatusPill level={liveTriage}>
              {liveTriage === 'RED' ? 'Red alert' : liveTriage === 'AMBER' ? 'Guidance active' : 'Checking in'}
            </StatusPill>
          </div>

          <div className="mt-5 space-y-3 border-t border-[#ECE7DC] pt-5" aria-live="polite">
            {liveCall.turns?.length > 0 ? (
              liveCall.turns.map((t, i) => (
                <div key={`${t.ts}-${i}`} className="rounded-xl border border-[#ECE7DC] bg-[#F8F5EF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">
                      {turnClock(t.ts)} · {profile.parent_name.split(' ')[0]} said
                    </span>
                    {t.severity && t.severity !== 'GREEN' && (
                      <StatusPill level={t.severity}>{t.severity === 'RED' ? 'Red alert' : 'Needs attention'}</StatusPill>
                    )}
                  </div>
                  <p className="mt-1.5 break-words font-classic-body text-[15px] font-medium leading-relaxed text-[#18241F]">
                    {t.utterance || '…'}
                  </p>
                  {t.guidance_en && (
                    <p className="mt-2.5 border-l-2 border-[#1D4B3C]/45 pl-3 font-classic-body text-[13px] leading-relaxed text-[#4B544F]">
                      <span className="font-semibold text-[#1D4B3C]">DawaiSaathi&apos;s guidance: </span>
                      {t.guidance_en}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="rounded-xl border border-dashed border-[#DDD6C8] bg-[#F8F5EF] p-4 font-classic-body text-sm leading-relaxed text-[#5E6762]">
                {liveCall.last_bot_line
                  ? `DawaiSaathi: “${liveCall.last_bot_line}”`
                  : 'DawaiSaathi is saying hello — the first answers will appear here in English.'}
              </p>
            )}
          </div>
          <p className="mt-4 font-classic-body text-xs leading-relaxed text-[#7C8580]">
            Live English translation of every answer and the safety guidance being given. The full summary lands below
            when the call ends.
          </p>
        </section>
      )}

      {/* 01 — Call summaries */}
      <section
        aria-labelledby="call-summaries-title"
        className="rounded-2xl border border-[#E1DBCE] bg-[#FDFCF9] p-5 sm:p-7"
      >
        <ClassicSectionHeader
          id="call-summaries-title"
          index="01"
          eyebrow="From the call log"
          title="Call summaries"
          sub="What she said, what was confirmed, and what the engine caught — every call, in plain English."
          right={
            <span className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#68716C]">
              {callLogs.length} {callLogs.length === 1 ? 'entry' : 'entries'}
            </span>
          }
        />

        {callLogs.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-[#DDD6C8] bg-[#F8F5EF] p-5 text-center font-classic-body text-sm text-[#68716C]">
            No calls yet. Start a live call from the Parent tab and {caregiver} will see the English summary here.
          </p>
        ) : (
          <div className="mt-5 max-h-[460px] space-y-3 overflow-y-auto pr-1">
            {callLogs.map((log) => (
              <CallEntry key={log.log_id} log={log} />
            ))}
          </div>
        )}
      </section>

      {/* 02 — Medicine supply */}
      <MedicineSupply
        medications={medications}
        duplicateSalts={duplicateSalts}
        whatsappRefill={whatsappRefill}
        profile={profile}
        onConfirmRefill={onConfirmRefill}
      />

      {/* 03 — 7-day pattern with clickable day summaries */}
      <SevenDayPattern driftTimeline={driftTimeline} callLogs={callLogs} parentName={profile.parent_name} />

      {/* Quiet, collapsed-by-default telemetry slip for judges & builders */}
      {state.last_pipeline_slip && (
        <details className="group rounded-2xl border border-[#E1DBCE] bg-[#FAF8F3]">
          <summary className="flex min-h-[48px] cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-3 text-left font-mono text-xs font-medium uppercase tracking-[0.13em] text-[#5E6762] transition hover:text-[#18241F]">
            <span className="inline-flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[#1D4B3C]" aria-hidden="true" />
              Sarvam pipeline &amp; safety gates
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[#68716C]">
              <span>
                {state.last_pipeline_slip.mode === 'cached_demo'
                  ? 'Demo timings'
                  : state.last_pipeline_slip.mode === 'local_demo'
                  ? 'Offline engine'
                  : 'Live turn'}
              </span>
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </span>
          </summary>
          <div className="border-t border-[#ECE7DC] px-5 py-4">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                ['Saaras v4 ASR', state.last_pipeline_slip.saaras_asr_ms],
                ['Sarvam 105B', state.last_pipeline_slip.sarvam_105b_ms],
                ['Safety brain', state.last_pipeline_slip.safety_brain_ms],
                ['Prism gate', state.last_pipeline_slip.prism_gate_ms],
                ['Bulbul TTS', state.last_pipeline_slip.bulbul_tts_ms],
                ['Translate', state.last_pipeline_slip.mayura_translate_ms],
              ]
                .filter(([, val]) => typeof val === 'number')
                .map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-[#ECE7DC] bg-[#FDFCF9] px-3 py-2.5">
                    <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#68716C]">{label}</dt>
                    <dd className="mt-1 tabular-nums font-mono text-sm font-semibold text-[#18241F]">{val} ms</dd>
                  </div>
                ))}
            </dl>
            <p className="mt-3 font-classic-body text-xs leading-relaxed text-[#68716C]">
              Every food–drug rule, duplicate-salt catch, pill count and Red/Amber/Green triage runs in deterministic code
              (<code className="font-mono text-[11px]">core/deterministic_engine.js</code>) — never in the language model.
            </p>
          </div>
        </details>
      )}

      {/* 1-page printable clinical handoff brief (always a paper document, on white when printed) */}
      <FamilyBriefModal open={showBrief} onClose={() => setShowBrief(false)} brief={clinicalBrief} />
    </div>
  );
}
