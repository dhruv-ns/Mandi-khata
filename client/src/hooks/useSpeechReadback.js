import { useCallback, useEffect, useState } from 'react';

const LANG_TO_LOCALE = {
  hi: 'hi-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  bn: 'bn-IN',
  en: 'en-IN',
};

/**
 * Optional browser SpeechSynthesis read-back helper with regional Indian voice support.
 * Gracefully degrades when SpeechSynthesis or specific regional voices are unavailable.
 */
export function useSpeechReadback(enabled = true, defaultLang = 'hi') {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text, langCode = null) => {
      if (!supported || !enabled || !text) return false;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices() || [];
        const targetCode = (langCode || defaultLang || 'hi').toLowerCase();
        const targetLocale = LANG_TO_LOCALE[targetCode] || 'hi-IN';

        const regionalVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(targetCode));
        const hiVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
        const enInVoice = voices.find((v) => v.lang && v.lang.toLowerCase() === 'en-in');

        if (regionalVoice) {
          utterance.voice = regionalVoice;
          utterance.lang = regionalVoice.lang;
        } else if (hiVoice) {
          utterance.voice = hiVoice;
          utterance.lang = hiVoice.lang;
        } else if (enInVoice) {
          utterance.voice = enInVoice;
          utterance.lang = enInVoice.lang;
        } else {
          utterance.lang = targetLocale;
        }
        utterance.rate = 0.98;
        utterance.onstart = () => setSpeaking(true);
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        setSpeaking(false);
        return false;
      }
    },
    [supported, enabled, defaultLang]
  );

  useEffect(() => stop, [stop]);

  return { supported, speaking, speak, stop };
}
