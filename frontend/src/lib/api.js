export async function apiGet(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

let currentAudio = null;

export function stopSpeaking() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/** Play real Sarvam Bulbul v4 Flash MP3 audio (fetching /api/tts if audioB64 not already attached). */
export async function speakMotherTongue(text, languageCode = 'hi-IN', audioB64 = null) {
  if (typeof window === 'undefined') return { source: 'none' };
  stopSpeaking();

  let b64 = audioB64;
  if (!b64 && text) {
    try {
      const tts = await apiPost('/api/tts', { text, language_code: languageCode });
      if (tts?.audio_b64) b64 = tts.audio_b64;
    } catch {
      // Fall through only if backend TTS unavailable
    }
  }

  if (b64) {
    try {
      const audio = new Audio(`data:audio/mp3;base64,${b64}`);
      currentAudio = audio;
      await audio.play();
      return { source: 'sarvam_bulbul' };
    } catch {
      return { source: 'autoplay_blocked', audio_b64: b64 };
    }
  }

  // Last-resort offline fallback only when no Sarvam API key is configured
  if ('speechSynthesis' in window && text) {
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = languageCode;
      utter.rate = 0.92;
      window.speechSynthesis.speak(utter);
      return { source: 'browser_fallback' };
    } catch {
      // ignore
    }
  }
  return { source: 'none' };
}
