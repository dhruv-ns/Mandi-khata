import { useCallback, useEffect, useRef, useState } from 'react';

const LANG_TO_SR = {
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
 * Optional built-in Browser Web Speech API (SpeechRecognition) hook.
 * Works alongside Wispr Flow; degrades cleanly when unsupported.
 */
export function useBrowserMic({ lang = 'hi', onTranscript, onError }) {
  const SpeechRecognitionCtor =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const supported = Boolean(SpeechRecognitionCtor);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const recognitionRef = useRef(null);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!SpeechRecognitionCtor) {
      setMicError('Browser SpeechRecognition unsupported here. Please use Wispr Flow or type.');
      return false;
    }
    setMicError('');
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = LANG_TO_SR[lang] || 'hi-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setListening(true);
    rec.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) isFinal = true;
      }
      if (transcript.trim()) {
        onTranscript?.(transcript.trim(), isFinal);
      }
    };
    rec.onerror = (event) => {
      const msg =
        event.error === 'not-allowed'
          ? 'Microphone permission denied. Allow mic access or use Wispr Flow / typing.'
          : event.error === 'no-speech'
            ? 'No speech detected. Try speaking closer to the mic.'
            : `Mic error (${event.error}). You can still use Wispr Flow or type.`;
      setMicError(msg);
      onError?.(msg);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      return true;
    } catch (err) {
      setMicError(err.message || 'Could not start microphone.');
      setListening(false);
      return false;
    }
  }, [SpeechRecognitionCtor, lang, onTranscript, onError]);

  useEffect(() => () => {
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore
    }
  }, []);

  return { supported, listening, micError, start, stop };
}

