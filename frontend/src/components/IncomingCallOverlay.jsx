import React, { useState, useEffect, useRef } from 'react';
import {
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Send,
  AlertTriangle,
  ShieldAlert,
  Phone,
  CheckCircle2,
  CupSoda,
} from 'lucide-react';
import { speakMotherTongue, stopSpeaking } from '../lib/api.js';

// Natural, warm 1-question-at-a-time opening greetings (NEVER interrogating with 3 questions at once!)
const NATIVE_GREETINGS = {
  'hi-IN': 'नमस्ते माँ, कैसी हैं आप? आज सुबह की दवाई ले ली?',
  'ta-IN': 'வணக்கம் அம்மா, எப்படி இருக்கிறீர்கள்? இன்று காலை மாத்திரை எடுத்துக்கொண்டீர்களா?',
  'bn-IN': 'নমস্কার মা, কেমন আছেন? আজ সকালের ওষুধটা খেয়েছেন?',
  'mr-IN': 'नमस्कार आई, कशा आहात? आज सकाळची गोळी घेतलीत का?',
  'te-IN': 'నమస్కారం అమ్మా, ఎలా ఉన్నారు? ఈరోజు ఉదయం మందు వేసుకున్నారా?',
  'kn-IN': 'ನಮಸ್ಕಾರ ಅಮ್ಮ, ಹೇಗಿದ್ದೀರಾ? ಇಂದು ಬೆಳಗಿನ ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿದ್ದೀರಾ?',
  'gu-IN': 'નમસ્તે મા, કેમ છો? આજે સવારની દવા લીધી?',
  'ml-IN': 'നമസ്കാരം അമ്മ, സുഖമാണോ? ഇന്ന് രാവിലത്തെ മരുന്ന് കഴിച്ചോ?',
  'pa-IN': 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਮਾਂ, ਕਿਵੇਂ ਹੋ? ਅੱਜ ਸਵੇਰ ਦੀ ਦਵਾਈ ਲੈ ਲਈ?',
  'as-IN': 'নমস্কাৰ মা, কেনে আছে? আজি পুৱাৰ দৰৱটো খালেনে?',
};

const QUICK_UTTERANCES = [
  { label: '1. Yes, took Thyronorm', text: 'हाँ बेटा, सुबह थायरोनॉर्म की गोली ले ली।' },
  { label: '2. Had Kadak Chai right after', text: 'गोली के तुरंत बाद कड़क चाय और पराठा खा लिया।' },
  { label: '3. 6 pills left in strip', text: 'पत्ते में अभी 6 गोली बची हुई हैं।' },
  { label: 'Red Alert: Dizzy + Sweating', text: 'खाना नहीं खाया, ग्लाइकोमेट ली और अब चक्कर और पसीना आ रहा है।' },
];

/** Encode Float32 PCM chunks into a clean 16 kHz mono 16-bit WAV Blob for Sarvam Saaras v4 ASR. */
function encodeWav16k(float32Chunks, inputSampleRate) {
  const totalLen = float32Chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of float32Chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.round(merged.length / ratio));
  const resampled = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(merged.length - 1, Math.floor(i * ratio));
    resampled[i] = merged[idx];
  }

  const buffer = new ArrayBuffer(44 + outLen * 2);
  const view = new DataView(buffer);
  const writeStr = (pos, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLen * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, outLen * 2, true);

  let pos = 44;
  for (let i = 0; i < outLen; i++) {
    const s = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export default function IncomingCallOverlay({
  isOpen,
  pendingScenario,
  profile,
  onClose,
  onSubmitTurn,
  callResult,
  loading,
}) {
  const [answered, setAnswered] = useState(false);
  const [transcriptInput, setTranscriptInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micStatus, setMicStatus] = useState('');
  const [turns, setTurns] = useState([]);
  const [callSlots, setCallSlots] = useState({ dose_checked: false, food_checked: false, pills_checked: false });
  const [voicePlaying, setVoicePlaying] = useState(false);

  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const streamRef = useRef(null);
  const pcmChunksRef = useRef([]);
  const timerRef = useRef(null);
  const lastLogIdRef = useRef(null);
  const scrollEndRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const langCode = profile?.language_code || 'hi-IN';
  const openingGreeting = NATIVE_GREETINGS[langCode] || NATIVE_GREETINGS['hi-IN'];

  function closeOverlay() {
    cleanupAudioCapture();
    stopSpeaking();
    onCloseRef.current?.();
  }

  // Move focus into the demo call dialog, keep Tab inside it, close on Escape
  // and lock background scroll while it is open.
  useEffect(() => {
    if (!isOpen) return undefined;
    const node = dialogRef.current;
    if (!node) return undefined;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const preferred = node.querySelector('[data-autofocus]') || node;
      preferred.focus({ preventScroll: true });
    }, 30);

    const getFocusable = () =>
      Array.from(
        node.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeOverlay();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (!items.length) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !node.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !node.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (opener && typeof opener.focus === 'function' && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  // The Answer button disappears once answered — hand focus to the primary in-call control.
  useEffect(() => {
    if (!isOpen || !answered) return;
    dialogRef.current?.querySelector('[data-focus-answered]')?.focus({ preventScroll: true });
  }, [answered, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      cleanupAudioCapture();
      setAnswered(false);
      setTranscriptInput('');
      setRecording(false);
      setRecordSeconds(0);
      setMicStatus('');
      setTurns([]);
      setCallSlots({ dose_checked: false, food_checked: false, pills_checked: false });
      lastLogIdRef.current = null;
      stopSpeaking();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!callResult) return;
    if (callResult.asr_failed) {
      setMicStatus(callResult.error || 'Could not hear clearly — please try speaking again.');
      return;
    }
    if (callResult.call_slots) {
      setCallSlots(callResult.call_slots);
    }
    if (callResult.log && callResult.log.log_id !== lastLogIdRef.current) {
      lastLogIdRef.current = callResult.log.log_id;
      setMicStatus('');
      setTurns((prev) => [...prev, callResult]);
      if (callResult.log.assistant_reply) {
        setVoicePlaying(true);
        speakMotherTongue(
          callResult.log.assistant_reply,
          callResult.log.language || langCode,
          callResult.log.audio_b64 || null
        ).finally(() => setVoicePlaying(false));
      }
    }
  }, [callResult, langCode]);

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    scrollEndRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }, [turns, loading]);

  if (!isOpen) return null;

  function cleanupAudioCapture() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      try { processorRef.current.disconnect(); } catch {}
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close(); } catch {}
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  function buildHistory() {
    const history = [{ role: 'assistant', content: openingGreeting }];
    for (const t of turns) {
      if (t.log?.parent_utterance) history.push({ role: 'user', content: t.log.parent_utterance });
      if (t.log?.assistant_reply) history.push({ role: 'assistant', content: t.log.assistant_reply });
    }
    return history;
  }

  const handleAnswer = async () => {
    setAnswered(true);
    if (pendingScenario) {
      await onSubmitTurn({ scenario_id: pendingScenario });
    } else {
      setVoicePlaying(true);
      await speakMotherTongue(openingGreeting, langCode, null);
      setVoicePlaying(false);
    }
  };

  /** Start or Stop real 16kHz WAV capture and send directly to Sarvam Saaras v4 ASR! */
  const toggleLiveMic = async () => {
    if (recording) {
      const sampleRate = audioCtxRef.current?.sampleRate || 48000;
      const chunks = [...pcmChunksRef.current];
      pcmChunksRef.current = [];
      cleanupAudioCapture();
      setRecording(false);
      setRecordSeconds(0);

      if (!chunks.length) {
        setMicStatus('No audio captured — tap Speak, talk for 2–3 seconds, then tap Stop & Send.');
        return;
      }

      setMicStatus('Transcribing with Sarvam Saaras v4 ASR…');
      const wavBlob = encodeWav16k(chunks, sampleRate);
      const reader = new FileReader();
      reader.onloadend = async () => {
        const b64 = String(reader.result || '').split(',')[1];
        if (!b64) {
          setMicStatus('Failed to encode audio — please try again.');
          return;
        }
        await onSubmitTurn({
          audio_base64: b64,
          mime_type: 'audio/wav',
          language_code: langCode,
          call_slots: callSlots,
          conversation_history: buildHistory(),
        });
      };
      reader.readAsDataURL(wavBlob);
      return;
    }

    stopSpeaking();
    setMicStatus('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);

      pcmChunksRef.current = [];
      processor.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        pcmChunksRef.current.push(new Float32Array(input));
      };

      source.connect(processor);
      processor.connect(ctx.destination);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      processorRef.current = processor;

      setRecording(true);
      setRecordSeconds(0);
      setMicStatus('Mic is LIVE — speak naturally, then tap Stop & Send.');
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch (err) {
      cleanupAudioCapture();
      setRecording(false);
      setMicStatus(`Microphone permission error (${err.message || 'blocked'}). Allow mic in browser or type below.`);
    }
  };

  const handleSendText = async (overrideText) => {
    const text = (overrideText ?? transcriptInput).trim();
    if (!text) return;
    setTranscriptInput('');
    setMicStatus('');
    await onSubmitTurn({
      transcript: text,
      language_code: langCode,
      call_slots: callSlots,
      conversation_history: buildHistory(),
    });
  };

  const callerName = profile?.family_voice_enabled
    ? `${profile.child_name} (Family Voice)`
    : 'DawaiSaathi Care Call';

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-call-title"
      className="on-dark fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950/85 p-4 outline-none backdrop-blur-sm"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-[2.25rem] border border-teal-700/50 bg-gradient-to-b from-teal-950 via-slate-950 to-slate-950 text-white shadow-2xl">
        {!answered ? (
          <div className="flex min-h-[min(520px,78dvh)] flex-col items-center justify-between p-6 text-center sm:p-8">
            <div className="mt-3 space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-100">
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Sarvam voice pipeline · Saaras v4 + Bulbul · {profile?.language_name || 'Hindi'}
              </span>
              <h2 id="demo-call-title" className="mt-3 text-3xl font-extrabold tracking-tight">
                {callerName}
              </h2>
              <p className="text-sm text-teal-100">
                {pendingScenario === 'dizzy_red_alert'
                  ? 'Urgent Tamil Symptom Check-In'
                  : 'Natural Morning Voice Check-In'}
              </p>
            </div>

            <div className="my-6 flex flex-col items-center">
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-emerald-400/60 bg-teal-800/80 animate-ring-pulse motion-reduce:animate-none">
                <PhoneCall className="h-12 w-12 text-emerald-300" aria-hidden="true" />
              </div>
              <p className="mt-5 text-base font-semibold text-slate-100">
                &ldquo;माँ, दवाई का समय हो गया…&rdquo;
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-3 sm:gap-4">
              <button
                type="button"
                onClick={closeOverlay}
                className="flex min-h-[64px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-rose-700 text-base font-extrabold text-white transition hover:bg-rose-800 active:scale-[0.98]"
              >
                <PhoneOff className="h-5 w-5" aria-hidden="true" />
                Decline
              </button>
              <button
                type="button"
                data-autofocus
                onClick={handleAnswer}
                className="flex min-h-[64px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-extrabold text-white shadow-lg shadow-emerald-900/50 transition hover:bg-emerald-500 active:scale-[0.98]"
              >
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                Answer
              </button>
            </div>
          </div>
        ) : (
          <div className="flex max-h-[92dvh] flex-col p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
                  <h2 id="demo-call-title" className="truncate text-base font-extrabold">
                    {callerName}
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-teal-200">
                  Check-in progress: {callSlots.dose_checked ? '✓ Dose' : '○ Dose'} · {callSlots.food_checked ? '✓ Meal/Chai' : '○ Meal/Chai'} · {callSlots.pills_checked ? '✓ Strip Count' : '○ Strip Count'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeOverlay}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 text-xs font-extrabold text-white transition hover:bg-rose-600 active:scale-[0.98]"
              >
                <PhoneOff className="h-4 w-4" aria-hidden="true" />
                End call
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain py-4">
              <div className="rounded-2xl bg-teal-900/50 border border-teal-700/50 p-3.5 text-sm text-teal-50">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-teal-200">
                    DawaiSaathi (Bulbul · {profile?.language_name || 'Hindi'})
                  </span>
                  <button
                    type="button"
                    onClick={() => speakMotherTongue(openingGreeting, langCode, null)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-xs font-bold text-emerald-200 hover:text-emerald-100"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    Replay
                  </button>
                </div>
                {openingGreeting}
              </div>

              {turns.map((turn, idx) => (
                <div key={turn.log?.log_id || idx} className="space-y-2.5">
                  <div className="ml-6 rounded-2xl border border-slate-700 bg-slate-800/90 p-3.5 text-sm text-white">
                    <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-300">
                      Parent ({turn.log.language})
                    </span>
                    &ldquo;{turn.log.parent_utterance}&rdquo;
                  </div>

                  {turn.food_conflicts?.length > 0 && (
                    <div className="space-y-1 rounded-2xl border border-amber-400/50 bg-amber-500/20 p-3 text-xs text-amber-50">
                      <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                        <CupSoda className="h-4 w-4" aria-hidden="true" />
                        Indian Food × Drug Conflict Caught
                      </div>
                      {turn.food_conflicts.map((fc, i) => (
                        <p key={i}>
                          <strong>{fc.food_label} + {fc.medication}:</strong> {fc.guidance_given}
                        </p>
                      ))}
                    </div>
                  )}

                  {turn.ledger?.pill_discrepancy_flagged && (
                    <div className="rounded-2xl border border-rose-400/50 bg-rose-500/20 p-3 text-xs text-rose-50">
                      <div className="mb-1 flex items-center gap-1.5 font-extrabold text-rose-200">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        Blister-Pack Pill Discrepancy Flagged
                      </div>
                      <p>{turn.ledger.discrepancy_note}</p>
                    </div>
                  )}

                  {turn.triage?.triage_level === 'RED' && (
                    <div role="alert" className="space-y-2 rounded-2xl border-2 border-rose-300 bg-rose-800/95 p-3.5 text-xs text-white">
                      <div className="flex items-center gap-1.5 text-sm font-extrabold">
                        <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                        RED TRIAGE ALERT — CALL 108 IMMEDIATELY
                      </div>
                      <p>{turn.triage.action_en}</p>
                      <a
                        href="tel:108"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 text-sm font-extrabold text-rose-800"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        Tap to call 108 emergency
                      </a>
                    </div>
                  )}

                  <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/80 p-3.5 text-sm text-emerald-50">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-200">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Sarvam Bulbul reply
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakMotherTongue(
                            turn.log.assistant_reply,
                            turn.log.language || langCode,
                            turn.log.audio_b64 || null
                          )
                        }
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-xs font-bold text-emerald-200 hover:text-emerald-100"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        {voicePlaying ? 'Speaking…' : 'Replay voice'}
                      </button>
                    </div>
                    <p className="leading-relaxed">{turn.log.assistant_reply}</p>
                    {turn.log.pipeline_slip && (
                      <p className="font-mono mt-2 text-xs text-emerald-100/85">
                        ASR: {turn.log.pipeline_slip.saaras_asr_ms ?? '-'}ms · 105B: {turn.log.pipeline_slip.sarvam_105b_ms ?? '-'}ms · Brain: {turn.log.pipeline_slip.safety_brain_ms ?? '-'}ms · Bulbul: {turn.log.pipeline_slip.bulbul_tts_ms ?? '-'}ms
                      </p>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div role="status" className="rounded-2xl border border-teal-700/60 bg-slate-900 p-4 text-center text-sm font-semibold text-teal-200 motion-safe:animate-pulse">
                  Listening &amp; thinking with Sarvam AI…
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            <div className="space-y-2.5 border-t border-slate-800 pt-3">
              {micStatus && (
                <p role="status" className="rounded-xl border border-amber-600/60 bg-amber-950/60 px-3 py-2 text-center text-xs font-semibold text-amber-100">
                  {micStatus}
                </p>
              )}

              <button
                type="button"
                data-focus-answered
                disabled={loading}
                onClick={toggleLiveMic}
                className={`flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-white transition active:scale-[0.99] disabled:opacity-50 ${
                  recording
                    ? 'bg-rose-700 ring-2 ring-rose-300 hover:bg-rose-800'
                    : 'bg-emerald-700 hover:bg-emerald-600'
                }`}
              >
                {recording ? (
                  <>
                    <MicOff className="h-5 w-5 motion-safe:animate-pulse" aria-hidden="true" />
                    Recording 0:{String(recordSeconds).padStart(2, '0')} — Tap to Stop &amp; Send
                  </>
                ) : (
                  <>
                    <Mic className="h-5 w-5" aria-hidden="true" />
                    Tap to speak (live mic · Sarvam Saaras v4)
                  </>
                )}
              </button>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_UTTERANCES.map((u) => (
                  <button
                    key={u.label}
                    type="button"
                    disabled={loading || recording}
                    onClick={() => handleSendText(u.text)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-slate-600 bg-slate-800 px-3 text-left text-xs font-semibold text-teal-100 transition hover:bg-teal-800 disabled:opacity-50"
                  >
                    {u.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="demo-call-reply" className="sr-only">
                  Type the parent&apos;s reply
                </label>
                <input
                  id="demo-call-reply"
                  name="demo-call-reply"
                  type="text"
                  autoComplete="off"
                  value={transcriptInput}
                  onChange={(e) => setTranscriptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendText();
                  }}
                  placeholder="Or type the parent's reply…"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-600 bg-slate-900 px-3.5 text-sm text-white placeholder:text-slate-400"
                />
                <button
                  type="button"
                  disabled={loading || !transcriptInput.trim()}
                  onClick={() => handleSendText()}
                  aria-label="Send reply"
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-600 active:scale-95 disabled:opacity-40"
                >
                  <Send className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
