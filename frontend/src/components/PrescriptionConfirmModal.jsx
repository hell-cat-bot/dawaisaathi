import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ScanLine,
} from 'lucide-react';
import Modal from './Modal.jsx';

function mapParsedItems(result) {
  return (result?.parsed_items || []).map((item) => ({
    ...item,
    skip: false,
    manually_fixed: item.ocr_gate_passed,
  }));
}

export default function PrescriptionConfirmModal({
  isOpen,
  initialParseResult,
  onClose,
  onParse,
  onConfirmSave,
  loading,
}) {
  const [rawText, setRawText] = useState('Istamet 50/500, Janumet 50/500, Thyronorm 5? mcg (blurry)');
  const [parseResult, setParseResult] = useState(null);
  const [editableItems, setEditableItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialParseResult) {
      setParseResult(initialParseResult);
      setEditableItems(mapParsedItems(initialParseResult));
    }
  }, [initialParseResult]);

  const applyResult = (res) => {
    if (!res) return;
    setParseResult(res);
    setEditableItems(mapParsedItems(res));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setBusy(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setBusy(false);
      setError('Could not read that file. Try a JPG or PNG photo of the prescription.');
    };
    reader.onload = async () => {
      try {
        const b64 = String(reader.result || '').split(',')[1];
        const res = await onParse({ image_base64: b64, mime_type: file.type });
        applyResult(res);
      } catch {
        setError('Could not scan that image right now. Check the connection and try again, or paste the text instead.');
      } finally {
        setBusy(false);
        e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTextParse = async () => {
    if (!rawText.trim()) {
      setError('Paste the medicines written on the prescription, or upload a photo.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await onParse({ raw_text: rawText });
      applyResult(res);
    } catch {
      setError('Could not read the prescription right now. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const updateItem = (idx, patch) => {
    setEditableItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const working = loading || busy;
  const hasUnresolvedBlur = editableItems.some((it) => !it.skip && !it.manually_fixed);

  return (
    <Modal
      open={isOpen}
      onClose={() => {
        if (!working) onClose?.();
      }}
      labelledBy="rx-dialog-title"
      panelClassName="max-w-2xl"
    >
      <div className="on-dark flex items-start justify-between gap-3 bg-[#18241F] px-5 py-4 text-[#F7F4EC]">
        <div className="flex min-w-0 items-start gap-2.5">
          <ScanLine className="mt-1 h-5 w-5 shrink-0 text-[#86E0BE]" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="rx-dialog-title" className="font-classic-display text-[19px] font-semibold leading-tight">
              Safe prescription intake &amp; verification
            </h2>
            <p className="mt-0.5 font-classic-body text-xs leading-relaxed text-[#D8E2DC]">
              Document AI reads the slip · blurry-OCR gate refuses unclear doses · duplicate-salt check runs before
              saving
            </p>
          </div>
        </div>
        <button
          type="button"
          data-autofocus
          onClick={() => {
            if (!working) onClose?.();
          }}
          disabled={working}
          aria-label="Close prescription intake"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-95 disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto overscroll-contain p-5">
        {/* Upload / text input */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#1D4B3C]/45 bg-[#E9F1EC]/55 p-4 text-center transition hover:bg-[#E9F1EC] focus-within:ring-2 focus-within:ring-[#1D4B3C] focus-within:ring-offset-2 has-[:disabled]:cursor-wait has-[:disabled]:opacity-60">
            <Upload className="h-6 w-6 text-[#1D4B3C]" aria-hidden="true" />
            <span className="font-classic-body text-sm font-semibold text-[#173D31]">Upload clinic slip photo or PDF</span>
            <span className="font-classic-body text-xs text-[#5E6762]">Sarvam Document AI · JPG, PNG or PDF</span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileChange}
              disabled={working}
              className="sr-only"
            />
          </label>

          <div className="flex flex-col gap-2">
            <label htmlFor="rx-raw-text" className="text-xs font-bold text-slate-700">
              Or paste the handwritten note
            </label>
            <textarea
              id="rx-raw-text"
              name="rx-raw-text"
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-500"
              placeholder="e.g. Thyronorm 25 mcg, Istamet 50/500"
            />
            <button
              type="button"
              disabled={working}
              onClick={handleTextParse}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#1D4B3C] px-4 font-classic-body text-sm font-semibold text-[#F7F4EC] transition hover:bg-[#163B2F] active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
            >
              {working ? 'Scanning with Document AI…' : 'Scan & run safety gates'}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-800">
            {error}
          </p>
        )}

        {/* Duplicate-salt collision banner */}
        {parseResult?.duplicate_salt_collisions?.length > 0 && (
          <div
            role="alert"
            className="space-y-2 rounded-2xl border-2 border-rose-500 bg-rose-50 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-rose-900">
              <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
              Duplicate active salt caught
            </div>
            {parseResult.duplicate_salt_collisions.map((c) => (
              <p key={c.active_salt} className="text-sm font-semibold leading-relaxed text-rose-950">
                • <strong>{c.brands.join(' + ')}</strong> both contain{' '}
                <span className="underline">{c.active_salt}</span>. Uncheck one duplicate below before saving.
              </p>
            ))}
          </div>
        )}

        {/* Extracted medicines with blurry-OCR refusal gate */}
        {editableItems.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              A person must verify each medicine before it joins the schedule
            </h3>

            {editableItems.map((item, idx) => {
              const blocked = !item.manually_fixed && !item.skip;
              const doseInputId = `rx-dose-${idx}`;
              const includeId = `rx-include-${idx}`;
              return (
                <div
                  key={item.medication_id || idx}
                  className={`rounded-2xl border-2 p-4 transition ${
                    item.skip
                      ? 'border-slate-200 bg-slate-50 opacity-70'
                      : blocked
                      ? 'border-rose-400 bg-rose-50/70'
                      : 'border-emerald-400 bg-emerald-50/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        id={includeId}
                        type="checkbox"
                        checked={!item.skip}
                        onChange={(e) => updateItem(idx, { skip: !e.target.checked })}
                        className="h-5 w-5 accent-teal-700"
                      />
                      <label htmlFor={includeId} className="cursor-pointer text-sm font-extrabold text-slate-900">
                        {item.brand_name}
                      </label>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        Salts: {(item.active_salts || []).join(' + ') || 'General'}
                      </span>
                    </div>

                    <span
                      className={`font-mono-num rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        blocked ? 'bg-rose-700 text-white' : 'bg-emerald-800 text-white'
                      }`}
                    >
                      OCR {Math.round((item.ocr_confidence || 0) * 100)}% · {blocked ? 'REFUSED' : 'VERIFIED'}
                    </span>
                  </div>

                  {blocked && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-rose-300 bg-white p-3">
                      <div className="flex items-start gap-1.5 text-sm font-bold text-rose-800">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Blurry text — refused: {item.refusal_reason || 'the dose could not be read clearly.'}</span>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[160px] flex-1">
                          <label htmlFor={doseInputId} className="mb-1 block text-xs font-bold text-slate-700">
                            Exact dose printed on the slip
                          </label>
                          <input
                            id={doseInputId}
                            type="text"
                            value={item.dose_display || ''}
                            onChange={(e) => updateItem(idx, { dose_display: e.target.value })}
                            placeholder="e.g. 50 mcg"
                            className="min-h-[44px] w-full rounded-xl border border-rose-300 bg-white px-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => updateItem(idx, { manually_fixed: true, ocr_confidence: 1.0 })}
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white transition hover:bg-emerald-900 active:scale-[0.99]"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Confirm exact dose
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              disabled={hasUnresolvedBlur || working}
              onClick={() => onConfirmSave(editableItems)}
              className="min-h-[52px] w-full cursor-pointer rounded-full bg-[#1D4B3C] px-4 font-classic-body text-sm font-semibold text-[#F7F4EC] transition hover:bg-[#163B2F] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#DDD6C8] disabled:text-[#68716C]"
            >
              {hasUnresolvedBlur
                ? 'Confirm or uncheck the blurry item above to unlock saving'
                : working
                ? 'Saving…'
                : 'Approve & add verified medicines to the schedule'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
