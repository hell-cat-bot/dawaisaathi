import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConversationAgent,
  BrowserAudioInterface,
  AgentState,
  InteractionType,
} from '@sarvam/voice-agents-sdk/browser';
import {
  PhoneOff,
  Mic,
  MicOff,
  AlertTriangle,
  PhoneCall,
  CheckCircle2,
  X,
  LayoutDashboard,
  ShieldCheck,
  Loader2,
  Pill,
  PhoneMissed,
} from 'lucide-react';
import { apiGet, apiPost } from '../lib/api.js';

const STATE_LABEL = {
  connecting: 'Connecting securely…',
  connected: 'Connected',
  listening: 'Listening — go ahead, I am listening',
  speaking: 'DawaiSaathi is speaking…',
  error: 'Connection problem',
  ending: 'Ending call…',
  ended: 'Call ended',
};

const LANG_NAMES = ['Hindi', 'Bengali', 'English', 'Gujarati', 'Kannada', 'Malayalam', 'Marathi', 'Odia', 'Punjabi', 'Tamil', 'Telugu'];

function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** Turns a getUserMedia failure into a clear, actionable sentence for the parent/caregiver. */
function describeMicError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access is blocked. Allow microphone permission for this site in your browser settings, then retry the call.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found. Connect a microphone, or open this page on your phone, then retry.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The microphone is busy in another app. Close other calling or recording apps, then retry.';
  }
  return 'Could not access the microphone. Close other apps using it and retry the call.';
}

/** Smooth, organic voice waveform driven by real microphone / playback audio levels. */
function Waveform({ levelRef, mode }) {
  const [bars, setBars] = useState(() => Array.from({ length: 27 }, () => 6));
  const rafRef = useRef(0);
  const smoothRef = useRef(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    const loop = (t) => {
      const m = modeRef.current;
      const raw = Number(levelRef.current) || 0;
      const active = m === 'speaking' || m === 'listening';
      const target = active ? Math.min(1, m === 'listening' ? raw * 5.5 : raw * 3.6) : 0;
      smoothRef.current += (target - smoothRef.current) * (target > smoothRef.current ? 0.35 : 0.12);
      const energy = smoothRef.current;
      const next = [];
      for (let i = 0; i < 27; i += 1) {
        const center = 1 - Math.abs(i - 13) / 14;
        const phase = t / (m === 'speaking' ? 170 : 240) + i * 0.72;
        const wobble = 0.55 + 0.45 * Math.sin(phase * 2.1 + Math.sin(phase * 1.3 + i));
        const idle = active ? 0.06 : 0.08 + 0.07 * Math.abs(Math.sin(t / 520 + i * 0.55));
        const amp = Math.max(idle, energy * wobble * (0.45 + 0.55 * center));
        next.push(6 + Math.min(1, amp) * 46);
      }
      setBars(next);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [levelRef]);

  const active = mode === 'speaking' || mode === 'listening';
  const barColor = mode === 'speaking' ? 'bg-teal-300' : mode === 'listening' ? 'bg-emerald-300' : 'bg-white/25';
  return (
    <div className="flex h-[56px] items-center justify-center gap-[5px]" aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={i}
          className={`w-[4px] rounded-full transition-colors duration-300 ${barColor} ${active ? '' : 'opacity-60'}`}
          style={{ height: `${h.toFixed(1)}px`, opacity: active ? 0.55 + (h / 56) * 0.45 : 0.5 }}
        />
      ))}
    </div>
  );
}

function TriageSummary({ log }) {
  const level = log?.triage_level || 'GREEN';
  const tone =
    level === 'RED'
      ? 'bg-rose-500/15 text-rose-200 border-rose-400/30'
      : level === 'AMBER'
      ? 'bg-amber-400/15 text-amber-200 border-amber-300/30'
      : 'bg-emerald-400/15 text-emerald-200 border-emerald-300/30';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${tone}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${level === 'RED' ? 'bg-rose-400' : level === 'AMBER' ? 'bg-amber-300' : 'bg-emerald-300'}`} />
      {level === 'RED' ? 'Emergency guidance given' : level === 'AMBER' ? 'Guidance given' : 'All clear'}
    </span>
  );
}

export default function CallScreen({
  profile,
  onClose,
  onOpenFamily,
  onStateUpdate,
  onCallEnded,
  onRetry,
}) {
  const [phase, setPhase] = useState('connecting');
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [summary, setSummary] = useState(null);
  const [liveInfo, setLiveInfo] = useState(null);
  const [elapsed, setElapsed] = useState(0);

  const agentRef = useRef(null);
  const sessionIdRef = useRef(null);
  const transcriptRef = useRef([]);
  const finalizedRef = useRef(false);
  const runIdRef = useRef(0);
  const liveRef = useRef(false);
  const phaseRef = useRef('connecting');
  const levelRef = useRef(0);
  const scrollRef = useRef(null);
  const elapsedBaseRef = useRef(null);
  const dialogRef = useRef(null);
  const [waveMode, setWaveMode] = useState('connecting');

  phaseRef.current = phase;

  // Move focus into the call dialog, keep Tab inside it, and hand focus back when the call closes.
  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return undefined;
    const opener = document.activeElement;
    node.focus({ preventScroll: true });

    const getFocusable = () =>
      Array.from(
        node.querySelectorAll(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);

    const onKeyDown = (event) => {
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !node.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !node.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener && typeof opener.focus === 'function' && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const parentName = profile?.parent_name || 'Kamla Devi';
  const firstName = parentName.split(' ')[0];
  const langName = LANG_NAMES.includes(profile?.language_name) ? profile.language_name : 'Hindi';

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    setWaveMode(muted ? 'muted' : phase);
  }, [phase, muted]);

  // Live timer: starts once the call is actually connected, stops when the call ends.
  useEffect(() => {
    if (phase === 'connected' || phase === 'listening' || phase === 'speaking') {
      if (!elapsedBaseRef.current) elapsedBaseRef.current = Date.now();
    }
    if (phase === 'ended' || phase === 'error' || phase === 'unavailable') return undefined;
    const id = setInterval(() => {
      if (elapsedBaseRef.current) setElapsed(Math.floor((Date.now() - elapsedBaseRef.current) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [phase]);

  // While on a live call, refresh household state so the family dashboard and red-alert card stay live.
  useEffect(() => {
    if (phase === 'ended' || phase === 'error' || phase === 'unavailable') return undefined;
    let stop = false;
    const tick = async () => {
      try {
        const st = await apiGet('/api/dashboard/state');
        if (stop) return;
        setLiveInfo(st);
        onStateUpdate?.(st);
      } catch {
        // transient polling error — ignore
      }
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [phase, onStateUpdate]);

  // Keep the newest transcript line in view.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript]);

  /** Idempotent: stops the SDK agent (optional), posts the transcript to the backend and shows the summary. */
  const finalizeCall = useCallback(
    async ({ stopAgent = true } = {}) => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      setPhase('ending');
      if (stopAgent) {
        try {
          await agentRef.current?.stop?.();
        } catch {
          // stopping is best-effort
        }
      }
      try {
        const res = await apiPost('/api/agent/event', {
          type: 'end',
          session_id: sessionIdRef.current,
          transcript: transcriptRef.current,
        });
        setSummary(res?.log || null);
        if (res?.state) onStateUpdate?.(res.state);
        onCallEnded?.(res?.log || null);
      } catch (err) {
        setSummary({ error: err?.message || 'Could not sync the call summary.' });
      }
      setPhase('ended');
    },
    [onCallEnded, onStateUpdate]
  );

  const startCall = useCallback(async () => {
    const runId = ++runIdRef.current;
    finalizedRef.current = false;
    liveRef.current = false;
    elapsedBaseRef.current = null;
    setElapsed(0);
    setTranscript([]);
    transcriptRef.current = [];
    setSummary(null);
    setMuted(false);
    setErrorMsg('');
    setPhase('connecting');

    try {
      const cfg = await apiGet('/api/voice/agent-config');
      if (runIdRef.current !== runId) return;
      if (!cfg?.enabled) {
        setPhase('unavailable');
        return;
      }
      const sessionId = `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionIdRef.current = sessionId;

      // Pre-flight microphone check: the SDK swallows some getUserMedia failures silently, so surface
      // a clear, actionable message before registering or opening a billed agent session.
      if (!navigator.mediaDevices?.getUserMedia) {
        finalizedRef.current = true;
        setErrorMsg('This browser cannot access the microphone. Open the page in Chrome, Edge or Safari over HTTPS (or localhost) and retry.');
        setPhase('error');
        return;
      }
      try {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
        probe.getTracks().forEach((t) => t.stop());
      } catch (err) {
        if (runIdRef.current !== runId) return;
        finalizedRef.current = true;
        setErrorMsg(describeMicError(err));
        setPhase('error');
        return;
      }
      if (runIdRef.current !== runId) return;

      // Register the session server-side so tool calls from the agent correlate with this call.
      let registered = false;
      try {
        await apiPost('/api/agent/event', { type: 'start', session_id: sessionId, language_code: profile?.language_code || 'hi-IN' });
        registered = true;
      } catch {
        // non-fatal: the tool endpoint creates the session on first use
      }
      if (runIdRef.current !== runId) return;

      // Ends the server-side live session when no conversation took place (connect failure / early stop).
      const abortServerSession = () => {
        apiPost('/api/agent/event', { type: 'end', session_id: sessionId, transcript: [] }).catch(() => {});
      };

      const audio = new BrowserAudioInterface(16000, { outputGain: 1.6 });
      const agent = new ConversationAgent({
        apiKey: '',
        baseUrl: cfg.proxy_base || '/api/sarvam-runtime/',
        config: {
          org_id: cfg.org_id,
          workspace_id: cfg.workspace_id,
          app_id: cfg.app_id,
          user_identifier: sessionId,
          user_identifier_type: 'custom',
          interaction_type: InteractionType.CALL,
          input_sample_rate: 16000,
          output_sample_rate: 16000,
          initial_language_name: langName,
          agent_variables: {
            ...(cfg.agent_variables || {}),
            session_id: sessionId,
          },
        },
        audioInterface: audio,
        stateCallback: (newState) => {
          if (runIdRef.current !== runId) return;
          if (newState === AgentState.CONNECTING) {
            if (!finalizedRef.current) setPhase('connecting');
          } else if (newState === AgentState.CONNECTED) {
            if (!finalizedRef.current) setPhase((p) => (p === 'connecting' ? 'connected' : p));
          } else if (newState === AgentState.LISTENING) {
            liveRef.current = true;
            if (!finalizedRef.current) setPhase('listening');
          } else if (newState === AgentState.SPEAKING) {
            liveRef.current = true;
            if (!finalizedRef.current) setPhase('speaking');
          } else if (newState === AgentState.ERROR) {
            if (finalizedRef.current) return;
            if (liveRef.current) {
              finalizeCall({ stopAgent: true });
            } else {
              finalizedRef.current = true;
              setErrorMsg('Could not connect to the voice service. Check your internet connection and try again.');
              setPhase('error');
              if (registered) abortServerSession();
              try {
                agentRef.current?.stop?.();
              } catch {
                // ignore
              }
            }
          }
        },
        transcriptCallback: (msg) => {
          if (runIdRef.current !== runId) return;
          const role = msg?.role === 'user' ? 'user' : 'bot';
          const content = String(msg?.content || '').trim();
          if (!content) return;
          // Mirror finalized turns to the server so the family dashboard updates live during the call.
          apiPost('/api/agent/event', { type: 'message', session_id: sessionId, role, content }).catch(() => {});
          setTranscript((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === role && (last.content === content || content.startsWith(last.content) || last.content.startsWith(content))) {
              if (last.content === content) return prev;
              return [...prev.slice(0, -1), { role, content, ts: Date.now() }];
            }
            return [...prev, { role, content, ts: Date.now() }];
          });
        },
        audioLevelCallback: (level) => {
          if (runIdRef.current !== runId) return;
          levelRef.current = level?.rms || 0;
        },
        // Fired when the agent ends the interaction itself or after stop() closes the call.
        endCallback: () => {
          if (runIdRef.current !== runId) return;
          finalizeCall({ stopAgent: true });
        },
      });
      agentRef.current = agent;

      try {
        await agent.start();
      } catch (err) {
        if (runIdRef.current !== runId) return;
        finalizedRef.current = true;
        if (registered) abortServerSession();
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          setErrorMsg('Microphone access is blocked. Please allow microphone permission in your browser, then retry the call.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg('No microphone was found. Connect a microphone or use a phone, then retry.');
        } else {
          setErrorMsg(err?.message || 'Could not start the voice call. Please retry.');
        }
        setPhase('error');
        return;
      }
      if (runIdRef.current !== runId) return;

      // Watchdog: if the SDK neither connects nor reports an error (e.g. a blocked socket or a silent
      // mic failure), fail visibly instead of leaving the parent staring at "Connecting…".
      setTimeout(() => {
        if (runIdRef.current !== runId || finalizedRef.current || liveRef.current) return;
        finalizedRef.current = true;
        if (registered) abortServerSession();
        setErrorMsg('The call could not connect. Check your internet connection and microphone permission, then try again.');
        setPhase('error');
        try {
          agentRef.current?.stop?.();
        } catch {
          // ignore
        }
      }, 9000);

      // If the socket drops without a formal interaction-end message, still close and sync the call.
      Promise.resolve(agent.waitForDisconnect?.())
        .then(() => {
          if (runIdRef.current === runId && !finalizedRef.current) finalizeCall({ stopAgent: true });
        })
        .catch(() => {});
    } catch (err) {
      if (runIdRef.current !== runId) return;
      finalizedRef.current = true;
      setErrorMsg(err?.message || 'Could not reach the DawaiSaathi server. Please retry.');
      setPhase('error');
    }
  }, [finalizeCall, langName, profile?.language_code]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    startCall();
    return () => {
      document.body.style.overflow = prevOverflow;
      // Invalidate in-flight starts and release the microphone / socket.
      runIdRef.current += 1;
      try {
        agentRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnd = async () => {
    if (finalizedRef.current) return;
    setPhase('ending');
    try {
      await agentRef.current?.stop?.(); // triggers endCallback -> finalizeCall
    } catch {
      // ignore
    }
    if (!finalizedRef.current) await finalizeCall({ stopAgent: false });
  };

  const toggleMute = () => {
    const agent = agentRef.current;
    if (!agent) return;
    try {
      if (muted) {
        agent.unmute();
        setMuted(false);
      } else {
        agent.mute();
        setMuted(true);
      }
    } catch {
      // ignore
    }
  };

  const isDialView = !['ended', 'error', 'unavailable'].includes(phase);
  const triageLevel = liveInfo?.live_call?.triage_level || 'GREEN';
  const redAlert = triageLevel === 'RED';
  const statusTone =
    phase === 'speaking'
      ? 'text-teal-200'
      : phase === 'listening'
      ? 'text-emerald-200'
      : phase === 'connecting' || phase === 'ending'
      ? 'text-amber-200'
      : 'text-white/70';
  const dotTone =
    phase === 'speaking'
      ? 'bg-teal-300'
      : phase === 'listening'
      ? 'bg-emerald-300'
      : phase === 'connecting' || phase === 'ending'
      ? 'bg-amber-300'
      : 'bg-white/40';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Live medicine call with DawaiSaathi for ${parentName}`}
      className="on-dark fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#06120F] text-white outline-none"
    >
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(60% 45% at 50% 18%, rgba(20,184,166,0.22), transparent 70%), radial-gradient(45% 35% at 50% 100%, rgba(16,185,129,0.12), transparent 70%)',
        }}
        aria-hidden="true"
      />

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-5 pt-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-400/20 ring-1 ring-teal-300/40">
            <PhoneCall className="h-4 w-4 text-teal-200" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-200">DawaiSaathi · Live Call</p>
            <p className="text-xs text-white/65">Sarvam Samvaad agent · safety checks by our engine</p>
          </div>
        </div>
        {isDialView ? (
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${dotTone} ${phase === 'speaking' || phase === 'listening' ? 'animate-pulse' : ''}`} />
            <span className="font-mono-num text-xs font-semibold text-white/80">{formatClock(elapsed)}</span>
          </div>
        ) : null}
      </header>

      {/* ---------------- Dial / live call view ---------------- */}
      {isDialView && (
        <>
          <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center px-4 pt-5">
            {/* Avatar */}
            <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center">
              {phase === 'speaking' && (
                <span
                  className="absolute inset-0 animate-ping rounded-full bg-teal-400/25 opacity-40"
                  style={{ animationDuration: '2.2s' }}
                  aria-hidden="true"
                />
              )}
              <span
                className={`absolute -inset-2 rounded-full border ${
                  phase === 'speaking' ? 'border-teal-300/40' : phase === 'listening' ? 'border-emerald-300/25' : 'border-white/10'
                }`}
                aria-hidden="true"
              />
              <span
                className={`absolute -inset-5 rounded-full border ${phase === 'speaking' ? 'border-teal-300/15' : 'border-white/[0.06]'}`}
                aria-hidden="true"
              />
              <span className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-700 text-[34px] font-display font-extrabold text-white shadow-2xl">
                द
              </span>
            </div>

            <h2 className="mt-4 font-display text-[22px] font-extrabold tracking-tight">DawaiSaathi Didi</h2>
            <p role="status" aria-live="polite" className={`mt-1 text-sm font-semibold ${statusTone}`}>
              {STATE_LABEL[phase] || ''}
            </p>
            <p className="mt-0.5 text-xs text-white/65">
              Speaking with {parentName} · {langName}
            </p>

            <div className="mt-3 shrink-0">
              <Waveform levelRef={levelRef} mode={waveMode} />
            </div>

            {/* Red alert from the deterministic engine, surfaced during the call */}
            {redAlert && (
              <div role="alert" className="mt-3 w-full max-w-lg rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-left">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-extrabold text-rose-100">Emergency guidance is being given right now</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-rose-50">
                      {liveInfo?.last_triage?.action_en || 'Emergency services (108) and the family are being alerted.'}{' '}
                      {profile?.child_name?.split(' ')[0] || 'Aarav'}&apos;s dashboard shows this alert live.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Live captions */}
            <div ref={scrollRef} className="mt-4 w-full max-w-lg flex-1 space-y-2.5 overflow-y-auto pb-3 pr-0.5" aria-live="polite">
              {transcript.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center">
                  <p className="text-sm text-white/85">
                    {phase === 'connecting'
                      ? 'Connecting to DawaiSaathi…'
                      : `DawaiSaathi is calling ${firstName}. Say “Namaste” whenever you are ready.`}
                  </p>
                  <p className="mt-1 text-xs text-white/65">
                    Allow microphone access if your browser asks. You can talk naturally and interrupt anytime.
                  </p>
                </div>
              ) : (
                transcript.map((m, i) => (
                  <div key={`${m.ts}-${i}`} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                        m.role === 'user'
                          ? 'rounded-br-md border border-teal-300/25 bg-teal-500/20 text-teal-50'
                          : 'rounded-bl-md border border-white/10 bg-white/[0.07] text-white'
                      }`}
                    >
                      <p className={`mb-0.5 text-xs font-bold uppercase tracking-wider ${m.role === 'user' ? 'text-teal-100' : 'text-white/70'}`}>
                        {m.role === 'user' ? firstName : 'DawaiSaathi'}
                      </p>
                      <p>{m.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Controls */}
          <div
            className="relative z-10 flex items-center justify-center gap-10 px-6 pt-2"
            style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full border transition active:scale-95 ${
                  muted
                    ? 'border-amber-300/50 bg-amber-400/20 text-amber-100'
                    : 'border-white/15 bg-white/[0.08] text-white hover:bg-white/[0.14]'
                }`}
              >
                {muted ? <MicOff className="h-6 w-6" aria-hidden="true" /> : <Mic className="h-6 w-6" aria-hidden="true" />}
              </button>
              <span className="text-xs font-semibold text-white/75">{muted ? 'Muted' : 'Mute'}</span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={handleEnd}
                disabled={phase === 'ending'}
                aria-label="End call"
                className="flex h-[72px] w-[72px] cursor-pointer items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_12px_36px_rgba(244,63,94,0.45)] transition hover:bg-rose-600 active:scale-95 disabled:opacity-60"
              >
                {phase === 'ending' ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" /> : <PhoneOff className="h-7 w-7" aria-hidden="true" />}
              </button>
              <span className="text-xs font-semibold text-white/75">End call</span>
            </div>
          </div>
        </>
      )}

      {/* ---------------- Error view ---------------- */}
      {phase === 'error' && (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/15 ring-1 ring-rose-400/30">
            <PhoneMissed className="h-7 w-7 text-rose-300" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-display font-extrabold">Call could not connect</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-white/65">{errorMsg || 'Something went wrong while starting the call.'}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => (onRetry ? onRetry() : startCall())}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl bg-teal-500 px-5 text-sm font-bold text-white transition hover:bg-teal-400"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-5 text-sm font-bold text-white/80 transition hover:bg-white/[0.1]"
            >
              Back to home
            </button>
          </div>
          <p className="mt-5 max-w-sm text-xs leading-relaxed text-white/65">
            On laptops, allow microphone access in the browser prompt. On phones, use a secure HTTPS link (or localhost).
          </p>
        </div>
      )}

      {/* ---------------- Not configured / unavailable ---------------- */}
      {phase === 'unavailable' && (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/15 ring-1 ring-amber-300/30">
            <PhoneMissed className="h-7 w-7 text-amber-200" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-display font-extrabold">Live voice agent is not configured</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-white/65">
            The server is missing Voice Agents credentials. You can still try the pre-baked demo calls from the Demo menu.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/15"
          >
            Back to home
          </button>
        </div>
      )}

      {/* ---------------- Ended / summary view ---------------- */}
      {phase === 'ended' && (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 pb-8 pt-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-teal-400/15 ring-1 ring-teal-300/35">
            <CheckCircle2 className="h-8 w-8 text-teal-200" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-xl font-display font-extrabold">Call ended</h2>
          <p className="mt-1 text-xs text-white/70">
            {formatClock(elapsed)} · {langName} · {parentName}
          </p>

          <div className="mt-5 w-full max-w-lg space-y-3 text-left">
            {summary && !summary.error ? (
              <>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TriageSummary log={summary} />
                    <span className="text-xs font-semibold text-white/65">
                      {profile?.child_name?.split(' ')[0] || 'Aarav'} will see this on the family dashboard
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-white/85">{summary.english_summary || 'No summary was captured for this call.'}</p>
                  {summary.pipeline_slip?.tool_calls > 0 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-teal-200/80">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Safety engine checked {summary.pipeline_slip.tool_calls} {summary.pipeline_slip.tool_calls === 1 ? 'time' : 'times'} during this call
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {summary.dose_confirmed && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-400/15 px-2 py-1 text-xs font-bold text-emerald-200">
                        <Pill className="h-3 w-3" aria-hidden="true" /> Dose confirmed
                      </span>
                    )}
                    {(summary.food_conflicts_triggered || []).map((fc, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-xs font-bold text-amber-200">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" /> {fc.food_label} + {fc.medication}
                      </span>
                    ))}
                    {summary.pill_discrepancy_flagged && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-400/15 px-2 py-1 text-xs font-bold text-orange-200">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Pill count mismatch: {summary.reported_pill_count} left vs {summary.expected_pill_count} expected
                      </span>
                    )}
                    {summary.triage_level === 'RED' && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-xs font-bold text-rose-200">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Emergency guidance · Call 108 if needed
                      </span>
                    )}
                  </div>
                </div>

                {summary.transcript?.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/65">Conversation</p>
                    <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                      {summary.transcript.map((m, i) => (
                        <p key={i} className="text-[13px] leading-relaxed">
                          <span className={`font-bold ${m.role === 'user' ? 'text-teal-200' : 'text-white/70'}`}>
                            {m.role === 'user' ? firstName : 'DawaiSaathi'}:
                          </span>{' '}
                          <span className="text-white/80">{m.content}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 text-sm text-white/70">
                {summary?.error || 'No speech was captured on this call, so nothing was added to the family dashboard.'}
              </div>
            )}
          </div>

          <div className="mt-6 flex w-full max-w-lg flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-teal-500 px-5 text-sm font-bold text-white transition hover:bg-teal-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Done
            </button>
            <button
              type="button"
              onClick={() => onOpenFamily?.()}
              className="inline-flex min-h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-5 text-sm font-bold text-white/85 transition hover:bg-white/[0.1]"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Open family dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
