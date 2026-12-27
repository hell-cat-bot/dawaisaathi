import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { apiGet, apiPost } from './lib/api.js';
import TopBar from './components/TopBar.jsx';
import ParentDashboard from './components/ParentDashboard.jsx';
import ChildDashboard from './components/ChildDashboard.jsx';
import FamilyLedger from './components/FamilyLedger.jsx';
import FamilyNightWatch from './components/FamilyNightWatch.jsx';
import FamilyLayoutSwitch from './components/FamilyLayoutSwitch.jsx';
import CallScreen from './components/CallScreen.jsx';
import IncomingCallOverlay from './components/IncomingCallOverlay.jsx';
import PrescriptionConfirmModal from './components/PrescriptionConfirmModal.jsx';
import SymptomTriageModal from './components/SymptomTriageModal.jsx';
import Modal from './components/Modal.jsx';

const FAMILY_TEMPLATES = ['classic', 'ledger', 'night'];

function viewFromLocation() {
  if (typeof window === 'undefined') return 'parent';
  const v = new URLSearchParams(window.location.search).get('view');
  if (v === 'family' || v === 'split') return v;
  return 'parent';
}

/** The template in the URL, else the one this browser picked last, else the original. */
function initialFamilyTemplate() {
  if (typeof window === 'undefined') return 'classic';
  const fromUrl = new URLSearchParams(window.location.search).get('tpl');
  if (FAMILY_TEMPLATES.includes(fromUrl)) return fromUrl;
  try {
    const saved = window.localStorage.getItem('ds_family_template');
    if (FAMILY_TEMPLATES.includes(saved)) return saved;
  } catch {
    // storage can be blocked in private mode — fall back to the original layout
  }
  return 'classic';
}

/** Back/Forward must follow the URL literally so history entries never inherit a stale template. */
function templateFromLocation() {
  if (typeof window === 'undefined') return 'classic';
  const fromUrl = new URLSearchParams(window.location.search).get('tpl');
  return FAMILY_TEMPLATES.includes(fromUrl) ? fromUrl : 'classic';
}

function syncUrl(view, template) {
  const url = new URL(window.location.href);
  if (view === 'family' || view === 'split') url.searchParams.set('view', view);
  else url.searchParams.delete('view');
  if (view === 'family' && template && template !== 'classic') url.searchParams.set('tpl', template);
  else url.searchParams.delete('tpl');
  window.history.pushState({ view, template }, '', url);
}

export default function App() {
  const [state, setState] = useState(null);
  const [view, setView] = useState(viewFromLocation);
  const [familyTemplate, setFamilyTemplate] = useState(initialFamilyTemplate);
  const [callOpen, setCallOpen] = useState(false);
  const [callKey, setCallKey] = useState(0);
  const [demoCallOpen, setDemoCallOpen] = useState(false);
  const [pendingScenario, setPendingScenario] = useState(null);
  const [callResult, setCallResult] = useState(null);
  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [rxParseResult, setRxParseResult] = useState(null);
  const [symptomModalOpen, setSymptomModalOpen] = useState(false);
  const [triageResult, setTriageResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const loadState = useCallback(async () => {
    try {
      const data = await apiGet('/api/dashboard/state');
      setState(data);
    } catch {
      // server may be starting up; polling will retry
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // The active view and family layout live in the URL (?view=family&tpl=…) so they can be shared and Back works.
  useEffect(() => {
    const onPopState = () => {
      setView(viewFromLocation());
      setFamilyTemplate(templateFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title =
      view === 'family'
        ? 'Family dashboard · DawaiSaathi'
        : view === 'split'
        ? 'Live split view · DawaiSaathi'
        : 'DawaiSaathi — Mother-Tongue Medicine Companion';
  }, [view]);

  // Browser chrome and overscroll follow the active family layout (warm paper, night pine, or the default off-white).
  useEffect(() => {
    const skin = view === 'family' ? familyTemplate : 'classic';
    const color = skin === 'night' ? '#061317' : skin === 'ledger' ? '#F2EBDE' : '#F3F0E8';
    document.body.style.backgroundColor = color;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
  }, [view, familyTemplate]);

  const changeView = useCallback(
    (next) => {
      const target = next === 'family' || next === 'split' ? next : 'parent';
      setView(target);
      syncUrl(target, familyTemplate);
    },
    [familyTemplate]
  );

  const changeFamilyTemplate = useCallback((next) => {
    const tpl = FAMILY_TEMPLATES.includes(next) ? next : 'classic';
    setFamilyTemplate(tpl);
    try {
      window.localStorage.setItem('ds_family_template', tpl);
    } catch {
      // ignore blocked storage
    }
    syncUrl('family', tpl);
  }, []);

  // Periodic refresh keeps the family dashboard live (the call screen polls faster on its own).
  // Family and Split views poll faster so live calls and alerts appear immediately.
  useEffect(() => {
    if (callOpen) return undefined;
    const id = setInterval(loadState, view === 'family' || view === 'split' ? 2500 : 6000);
    return () => clearInterval(id);
  }, [callOpen, loadState, view]);

  const handleRunScenario = async (scenarioId) => {
    if (scenarioId === 'blurry_duplicate_rx') {
      setBusy(true);
      try {
        const res = await apiPost('/api/rx/parse', { scenario_id: 'blurry_duplicate_rx' });
        setRxParseResult(res);
        setRxModalOpen(true);
        await loadState();
      } finally {
        setBusy(false);
      }
      return;
    }

    // Pre-baked voice scenarios (REST pipeline replay, no live agent minutes)
    setCallResult(null);
    setPendingScenario(scenarioId);
    setDemoCallOpen(true);
  };

  const handleCallTurn = async (payload) => {
    setBusy(true);
    try {
      const res = await apiPost('/api/call/turn', payload);
      setCallResult(res);
      if (res.state) setState(res.state);
      setPendingScenario(null);
    } finally {
      setBusy(false);
    }
  };

  const handleRxParse = async (payload) => {
    setBusy(true);
    try {
      const res = await apiPost('/api/rx/parse', payload);
      setRxParseResult(res);
      await loadState();
      return res;
    } finally {
      setBusy(false);
    }
  };

  const handleRxConfirmSave = async (medications) => {
    setBusy(true);
    try {
      const res = await apiPost('/api/rx/confirm', { medications });
      if (res.state) setState(res.state);
      setRxModalOpen(false);
      setRxParseResult(null);
      showToast('Verified medicines added to the schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleSymptomSubmit = async (payload) => {
    setBusy(true);
    try {
      const res = await apiPost('/api/triage/symptom', payload);
      setTriageResult(res.triage);
      if (res.state) setState(res.state);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRefill = async (medicationId) => {
    try {
      const res = await apiPost('/api/refill/confirm', { medication_id: medicationId, packs_added: 1 });
      if (res.state) setState(res.state);
      showToast('Refill added to the strip — supply and alert updated.');
    } catch {
      showToast('Could not add the refill. Check the server and try again.');
    }
  };

  const handleChangeLanguage = async (languageCode) => {
    await apiPost('/api/profile/update', { language_code: languageCode });
    await loadState();
  };

  const handleStartLiveCall = () => {
    setDemoCallOpen(false);
    setCallKey((k) => k + 1);
    setCallOpen(true);
  };

  const handleReset = async () => {
    if (callOpen) setCallOpen(false);
    const res = await apiPost('/api/demo/reset');
    if (res.state) setState(res.state);
    setCallResult(null);
    setTriageResult(null);
    setRxParseResult(null);
    setPendingScenario(null);
    showToast('Household reset to the seeded morning.');
  };

  const confirmReset = async () => {
    setResetting(true);
    try {
      await handleReset();
      setResetOpen(false);
    } catch {
      showToast('Could not reset the household. Check the server and try again.');
    } finally {
      setResetting(false);
    }
  };

  // Stable callbacks so the voice agent's captured closures never go stale.
  const handleCallStateUpdate = useCallback((st) => setState(st), []);
  const handleCallEnded = useCallback(() => {
    loadState();
  }, [loadState]);
  const handleCallClose = useCallback(() => {
    setCallOpen(false);
    loadState();
  }, [loadState]);
  const handleOpenFamily = useCallback(() => {
    setCallOpen(false);
    changeView('family');
    loadState();
  }, [changeView, loadState]);
  const handleCallRetry = useCallback(() => setCallKey((k) => k + 1), []);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#1D4B3C] focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <TopBar
        view={view}
        onChangeView={changeView}
        onRunScenario={handleRunScenario}
        onReset={() => setResetOpen(true)}
        busyScenario={busy ? 'running' : null}
        appearance={
          view === 'family' ? (familyTemplate === 'ledger' ? 'paper' : familyTemplate === 'night' ? 'night' : 'default') : 'default'
        }
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-white/10 bg-[#18241F] px-4 py-2.5 text-center text-xs font-semibold text-[#F7F4EC] shadow-[0_18px_40px_-16px_rgba(15,24,20,0.6)]"
        >
          {toast}
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {!state ? (
          <div className="mx-auto w-full max-w-[440px] space-y-4 px-4 pb-10 pt-7" aria-busy="true" aria-label="Loading DawaiSaathi">
            <div className="space-y-2 px-1">
              <div className="h-3 w-28 rounded-full bg-[#E4DED2]" />
              <div className="h-8 w-56 rounded-xl bg-[#E4DED2]" />
            </div>
            <div className="h-56 rounded-[26px] bg-[#1D4B3C]/12" />
            <div className="h-72 rounded-[26px] border border-[#E1DBCE] bg-[#FDFCF9]" />
          </div>
        ) : view === 'parent' ? (
          <div className="theme-classic classic-canvas min-h-[calc(100vh-4rem)]">
            <div className="mx-auto w-full max-w-[448px] px-4 pb-12 pt-5 sm:pt-7">
              <ParentDashboard
                state={state}
                onStartLiveCall={handleStartLiveCall}
                onOpenRxModal={() => {
                  setRxParseResult(null);
                  setRxModalOpen(true);
                }}
                onOpenSymptomModal={() => {
                  setTriageResult(null);
                  setSymptomModalOpen(true);
                }}
                onChangeLanguage={handleChangeLanguage}
              />
            </div>
          </div>
        ) : view === 'split' ? (
          <div className="theme-classic classic-canvas min-h-[calc(100vh-4rem)] font-classic-body text-[#18241F]">
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-8 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start">
              {/* Parent phone frame (sticky on desktop so live updates stay in view) */}
              <div className="lg:sticky lg:top-[5.25rem]">
                <p className="mb-2.5 flex items-center justify-between px-1 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#68716C]">
                  <span>Parent phone · {state.profile.parent_name.split(' ')[0]}</span>
                  <span className="text-[#1D4B3C]">{state.profile.language_name}</span>
                </p>
                <div className="rounded-[38px] border border-[#D9D1C2] bg-[#18241F] p-2.5 shadow-[0_30px_70px_-30px_rgba(24,36,31,0.55)]">
                  <div className="mx-auto mb-2 h-1 w-16 rounded-full bg-white/20" aria-hidden="true" />
                  <div className="max-h-[calc(100vh-9.5rem)] overflow-y-auto overscroll-contain rounded-[28px] bg-[#F3F0E8] p-3.5">
                    <ParentDashboard
                      state={state}
                      onStartLiveCall={handleStartLiveCall}
                      onOpenRxModal={() => {
                        setRxParseResult(null);
                        setRxModalOpen(true);
                      }}
                      onOpenSymptomModal={() => {
                        setTriageResult(null);
                        setSymptomModalOpen(true);
                      }}
                      onChangeLanguage={handleChangeLanguage}
                    />
                  </div>
                </div>
              </div>

              {/* Live Family dashboard (Original soft-cards) */}
              <div className="min-w-0">
                <ChildDashboard state={state} onConfirmRefill={handleConfirmRefill} />
                <footer className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#DDD6C8] pt-5 font-mono text-xs uppercase tracking-[0.11em] text-[#7A827D]">
                  <span>Sarvam Samvaad · 105B · Saaras v4 · Bulbul · Prism · Translate · Document AI</span>
                  <span>Deterministic safety engine</span>
                </footer>
              </div>
            </div>
          </div>
        ) : familyTemplate === 'ledger' ? (
          <FamilyLedger state={state} onConfirmRefill={handleConfirmRefill} onTemplateChange={changeFamilyTemplate} />
        ) : familyTemplate === 'night' ? (
          <FamilyNightWatch state={state} onConfirmRefill={handleConfirmRefill} onTemplateChange={changeFamilyTemplate} />
        ) : (
          <div className="theme-classic classic-canvas font-classic-body text-[#18241F]">
            <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-4 sm:px-6 sm:pt-5">
              <FamilyLayoutSwitch variant="classic" value="classic" onChange={changeFamilyTemplate} />
              <div className="mt-6">
                <ChildDashboard state={state} onConfirmRefill={handleConfirmRefill} />
              </div>
              <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#DDD6C8] pt-5 font-mono text-xs uppercase tracking-[0.11em] text-[#7A827D]">
                <span>Sarvam Samvaad · 105B · Saaras v4 · Bulbul · Prism · Translate · Document AI</span>
                <span>Safety arithmetic stays in the deterministic engine</span>
              </footer>
            </div>
          </div>
        )}
      </main>

      {/* Live two-way phone call with the Sarvam Voice Agent */}
      {callOpen && (
        <CallScreen
          key={callKey}
          profile={state?.profile}
          onClose={handleCallClose}
          onOpenFamily={handleOpenFamily}
          onStateUpdate={handleCallStateUpdate}
          onCallEnded={handleCallEnded}
          onRetry={handleCallRetry}
        />
      )}

      {/* Pre-baked REST scenario replay (opened from the Demo menu) */}
      <IncomingCallOverlay
        isOpen={demoCallOpen}
        pendingScenario={pendingScenario}
        profile={state?.profile}
        onClose={() => {
          setDemoCallOpen(false);
          loadState();
        }}
        onSubmitTurn={handleCallTurn}
        callResult={callResult}
        loading={busy}
      />

      <PrescriptionConfirmModal
        isOpen={rxModalOpen}
        initialParseResult={rxParseResult}
        onClose={() => setRxModalOpen(false)}
        onParse={handleRxParse}
        onConfirmSave={handleRxConfirmSave}
        loading={busy}
      />

      <SymptomTriageModal
        isOpen={symptomModalOpen}
        onClose={() => setSymptomModalOpen(false)}
        onSubmit={handleSymptomSubmit}
        result={triageResult}
        loading={busy}
      />

      {/* Destructive reset needs an explicit confirmation */}
      <Modal
        open={resetOpen}
        onClose={() => {
          if (!resetting) setResetOpen(false);
        }}
        labelledBy="reset-dialog-title"
        panelClassName="max-w-md"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAEEE8] text-[#A8432C]">
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="reset-dialog-title" className="font-classic-display text-[22px] font-semibold leading-tight tracking-tight text-[#18241F]">
                Reset the demo household?
              </h2>
              <p className="mt-1.5 font-classic-body text-sm leading-relaxed text-[#5E6762]">
                This clears today&apos;s confirmed doses, call summaries and any live call state.{' '}
                {state?.profile?.parent_name || 'The parent'}&apos;s schedule returns to the seeded morning.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              data-autofocus
              onClick={() => setResetOpen(false)}
              disabled={resetting}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-[#DDD6C8] bg-[#FDFCF9] px-4 font-classic-body text-sm font-semibold text-[#26332D] transition hover:bg-white disabled:opacity-50"
            >
              Keep my state
            </button>
            <button
              type="button"
              onClick={confirmReset}
              disabled={resetting}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#A8432C] px-4 font-classic-body text-sm font-semibold text-white transition hover:bg-[#8F331F] active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
            >
              {resetting ? 'Resetting…' : 'Reset household'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
