import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import {
  enqueueOfflineTransaction,
  readOfflineQueue,
  removeFromOfflineQueue,
} from '../services/offlineQueue';
import { useBrowserMic } from './useBrowserMic';
import { useSpeechReadback } from './useSpeechReadback';

export function useVoiceAssistant({ settings, onDataChanged, onNavigate, onOpenReceipt, onCloseModals }) {
  const [commandText, setCommandTextState] = useState('');
  const [inputSource, setInputSource] = useState('voice');
  const [handsFreeAutoSend, setHandsFreeAutoSend] = useState(true);
  const [autoSendPending, setAutoSendPending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDraft, setPendingDraft] = useState(null);
  const [pendingUndo, setPendingUndo] = useState(null);
  const [lastSavedTx, setLastSavedTx] = useState(null);
  const [banner, setBanner] = useState(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlineQueue, setOfflineQueue] = useState(() => readOfflineQueue());
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste! Mandi Khata taiyaar hai. Built-in Mic button dabayein ya Wispr Flow se bolein — confirm karne ke liye bas "Haan" ya "Save karo" bolein.',
    },
  ]);

  const activeInputRef = useRef(null);
  const autoSendTimerRef = useRef(null);
  const prevLenRef = useRef(0);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (settings?.tts_enabled !== undefined) {
      setTtsEnabled(settings.tts_enabled !== 'false');
    }
  }, [settings?.tts_enabled]);

  const { supported: ttsSupported, speak, stop } = useSpeechReadback(ttsEnabled, settings?.preferred_language || 'hi');

  const clearAutoSendTimer = useCallback(() => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    setAutoSendPending(false);
  }, []);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => {
      const el = activeInputRef.current;
      if (el && typeof el.focus === 'function') {
        el.focus();
      }
    });
  }, []);

  const appendMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...msg }]);
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    const current = readOfflineQueue();
    if (current.length === 0 || !navigator.onLine) return;
    setSyncingOffline(true);
    let syncedCount = 0;
    const rejected = [];

    for (const item of current) {
      try {
        await api.createTransaction({
          ...item.payload,
          idempotencyKey: item.idempotencyKey,
        });
        removeFromOfflineQueue(item.queueId);
        syncedCount += 1;
      } catch (err) {
        if (err.status >= 400 && err.status < 500) {
          removeFromOfflineQueue(item.queueId);
          rejected.push(err.message);
        } else {
          break;
        }
      }
    }

    setOfflineQueue(readOfflineQueue());
    setSyncingOffline(false);
    if (rejected.length > 0) {
      setBanner({ type: 'error', text: `Offline entry rejected: ${rejected[0]}` });
    } else if (syncedCount > 0) {
      setBanner({ type: 'success', text: `Synced ${syncedCount} offline transaction(s) to server.` });
      onDataChanged?.();
    }
  }, [onDataChanged]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncOfflineQueue]);

  const submitCommand = useCallback(
    async (explicitText = null) => {
      clearAutoSendTimer();
      const raw = explicitText !== null ? explicitText : commandText;
      const trimmed = String(raw || '').trim();
      if (!trimmed || submittingRef.current) return;

      submittingRef.current = true;
      setSubmitting(true);
      setBanner(null);
      setLastSavedTx(null);
      setCommandTextState('');
      prevLenRef.current = 0;
      appendMessage({ role: 'user', text: trimmed, source: inputSource });

      try {
        const res = await api.parseCommand({
          text: trimmed,
          source: inputSource,
          draftId: pendingDraft?.draftId || null,
          pendingUndoTxId: pendingUndo?.targetTransaction?.id || null,
        });

        if (res.spokenResponse && ttsEnabled) {
          speak(res.spokenResponse, res.detectedLanguage);
        }

        if (res.mode === 'pending_confirmation') {
          setPendingUndo(null);
          setPendingDraft({
            draftId: res.draftId,
            parsed: res.parsed,
            spokenResponse: res.spokenResponse,
          });
          appendMessage({
            role: 'assistant',
            text: res.spokenResponse,
            badge: res.parsed.isCorrection ? 'Updated Draft' : 'Say "Haan" to Confirm',
          });
        } else if (res.mode === 'committed') {
          setPendingDraft(null);
          setLastSavedTx(res.transaction);
          setBanner({ type: 'success', text: res.spokenResponse });
          onDataChanged?.();
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Saved via Voice' });
        } else if (res.mode === 'container_committed') {
          setPendingDraft(null);
          setBanner({ type: 'success', text: res.spokenResponse });
          onDataChanged?.();
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Crate / Bori Updated' });
        } else if (res.mode === 'cancelled') {
          setPendingDraft(null);
          setBanner({ type: 'info', text: res.spokenResponse });
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Cancelled' });
        } else if (res.mode === 'undo_confirmation') {
          setPendingDraft(null);
          setPendingUndo({
            targetTransaction: res.targetTransaction,
            spokenResponse: res.spokenResponse,
          });
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Say "Haan" to Reverse' });
        } else if (res.mode === 'undone') {
          setPendingUndo(null);
          setBanner({ type: 'success', text: res.spokenResponse });
          onDataChanged?.();
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Reversed via Voice' });
        } else if (res.mode === 'undo_cancelled') {
          setPendingUndo(null);
          setBanner({ type: 'info', text: res.spokenResponse });
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Undo Cancelled' });
        } else if (res.mode === 'navigate') {
          setBanner({ type: 'success', text: res.spokenResponse });
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Voice Navigation' });
          onNavigate?.(res.target, res.partyId ? { openLedgerPartyId: res.partyId } : {});
        } else if (res.mode === 'open_receipt') {
          setBanner({ type: 'success', text: res.spokenResponse });
          appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Receipt Opened' });
          onOpenReceipt?.(res.transactionId);
        } else if (res.mode === 'close_modal') {
          onCloseModals?.();
          appendMessage({ role: 'assistant', text: res.spokenResponse });
        } else if (res.mode === 'clarification') {
          setBanner({ type: 'error', text: res.spokenResponse });
          appendMessage({
            role: 'assistant',
            text: res.spokenResponse,
            badge: 'Needs Clarification',
            isWarning: true,
          });
        } else {
          setBanner({ type: 'info', text: res.spokenResponse });
          appendMessage({
            role: 'assistant',
            text: res.spokenResponse,
            badge: res.mode === 'query' ? 'Live Database Answer' : undefined,
          });
        }
      } catch (err) {
        const offlineHint = !navigator.onLine ? ' (Network offline — use manual Quick Entry to queue offline)' : '';
        setBanner({ type: 'error', text: `${err.message}${offlineHint}` });
        appendMessage({ role: 'assistant', text: `Error: ${err.message}${offlineHint}`, isWarning: true });
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        if (handsFreeAutoSend) {
          setTimeout(focusInput, 80);
        }
      }
    },
    [
      appendMessage,
      clearAutoSendTimer,
      commandText,
      focusInput,
      handsFreeAutoSend,
      inputSource,
      onCloseModals,
      onDataChanged,
      onNavigate,
      onOpenReceipt,
      pendingDraft,
      pendingUndo,
      speak,
      ttsEnabled,
    ]
  );

  const handleCommandTextChange = useCallback(
    (nextValue, { forceImmediateBurst = false } = {}) => {
      const delta = nextValue.length - prevLenRef.current;
      prevLenRef.current = nextValue.length;
      setCommandTextState(nextValue);

      clearAutoSendTimer();
      if (!handsFreeAutoSend || !nextValue.trim()) return;

      const isWisprBurst = forceImmediateBurst || delta >= 4;
      const delayMs = isWisprBurst ? 1300 : 2100;
      setAutoSendPending(true);
      autoSendTimerRef.current = setTimeout(() => {
        submitCommand(nextValue);
      }, delayMs);
    },
    [clearAutoSendTimer, handsFreeAutoSend, submitCommand]
  );

  const browserMic = useBrowserMic({
    lang: settings?.preferred_language || 'hi',
    onTranscript: (text, isFinal) => {
      setInputSource('voice');
      setCommandTextState(text);
      prevLenRef.current = text.length;
      if (isFinal && handsFreeAutoSend) {
        handleCommandTextChange(text, { forceImmediateBurst: true });
      }
    },
    onError: (msg) => setBanner({ type: 'error', text: msg }),
  });

  const setPrefillText = useCallback(
    (text) => {
      clearAutoSendTimer();
      prevLenRef.current = text.length;
      setCommandTextState(text);
      focusInput();
    },
    [clearAutoSendTimer, focusInput]
  );

  const queueOrCommitTransaction = useCallback(
    async (txPayload) => {
      if (!navigator.onLine) {
        enqueueOfflineTransaction(txPayload);
        setOfflineQueue(readOfflineQueue());
        setBanner({ type: 'info', text: 'Offline Mode: Transaction saved locally and will auto-sync when online.' });
        return { queuedOffline: true };
      }
      try {
        const res = await api.createTransaction(txPayload);
        onDataChanged?.();
        return { queuedOffline: false, ...res };
      } catch (err) {
        if (!navigator.onLine || err.message?.includes('Failed to fetch')) {
          enqueueOfflineTransaction(txPayload);
          setOfflineQueue(readOfflineQueue());
          setBanner({ type: 'info', text: 'Connection lost: Transaction queued locally for auto-sync.' });
          return { queuedOffline: true };
        }
        throw err;
      }
    },
    [onDataChanged]
  );

  const confirmDraft = useCallback(
    async (overrides = {}) => {
      if (!pendingDraft || submittingRef.current) return;
      clearAutoSendTimer();
      submittingRef.current = true;
      setSubmitting(true);
      setBanner(null);

      try {
        if (!navigator.onLine && pendingDraft.parsed.intent !== 'container_movement') {
          enqueueOfflineTransaction({
            type: overrides.intent || pendingDraft.parsed.intent,
            partyId: overrides.partyId ?? pendingDraft.parsed.partyId,
            commodityId: overrides.commodityId ?? pendingDraft.parsed.commodityId,
            quantity: overrides.quantity ?? pendingDraft.parsed.quantity,
            unit: overrides.unit ?? pendingDraft.parsed.unit,
            rate: overrides.rate ?? pendingDraft.parsed.rate,
            rateUnit: overrides.rateUnit ?? pendingDraft.parsed.rateUnit,
            paidAmount: overrides.paidAmount ?? pendingDraft.parsed.paidAmount,
            applyMandiCharges: overrides.applyMandiCharges ?? pendingDraft.parsed.applyMandiCharges,
            originalTranscript: pendingDraft.parsed.originalTranscript,
            idempotencyKey: `draft-${pendingDraft.draftId}`,
          });
          setOfflineQueue(readOfflineQueue());
          setPendingDraft(null);
          setBanner({ type: 'info', text: 'Offline Mode: Entry queued locally and will auto-sync when online.' });
          return;
        }

        const res = await api.confirmDraft({
          draftId: pendingDraft.draftId,
          overrides,
          idempotencyKey: `draft-${pendingDraft.draftId}`,
        });
        setPendingDraft(null);
        if (res.transaction) setLastSavedTx(res.transaction);
        setBanner({ type: 'success', text: res.spokenResponse });
        appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Saved & Synced' });
        if (ttsEnabled) speak(res.spokenResponse);
        onDataChanged?.();
      } catch (err) {
        setBanner({ type: 'error', text: err.message });
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        if (handsFreeAutoSend) setTimeout(focusInput, 80);
      }
    },
    [appendMessage, clearAutoSendTimer, focusInput, handsFreeAutoSend, onDataChanged, pendingDraft, speak, ttsEnabled]
  );

  const cancelDraft = useCallback(async () => {
    if (!pendingDraft) return;
    await api.cancelDraft({ draftId: pendingDraft.draftId }).catch(() => {});
    setPendingDraft(null);
    appendMessage({ role: 'assistant', text: 'Pending transaction cancel kar diya gaya hai.' });
    if (handsFreeAutoSend) setTimeout(focusInput, 80);
  }, [appendMessage, focusInput, handsFreeAutoSend, pendingDraft]);

  const confirmUndo = useCallback(async () => {
    if (!pendingUndo || submittingRef.current) return;
    clearAutoSendTimer();
    submittingRef.current = true;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await api.undoConfirm({
        transactionId: pendingUndo.targetTransaction.id,
        reason: 'Confirmed via Mandi Khata Assistant',
        source: inputSource,
      });
      setPendingUndo(null);
      setBanner({ type: 'success', text: res.spokenResponse });
      appendMessage({ role: 'assistant', text: res.spokenResponse, badge: 'Reversed' });
      if (ttsEnabled) speak(res.spokenResponse);
      onDataChanged?.();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      if (handsFreeAutoSend) setTimeout(focusInput, 80);
    }
  }, [appendMessage, clearAutoSendTimer, focusInput, handsFreeAutoSend, inputSource, onDataChanged, pendingUndo, speak, ttsEnabled]);

  const dismissUndo = useCallback(() => {
    setPendingUndo(null);
    if (handsFreeAutoSend) setTimeout(focusInput, 80);
  }, [focusInput, handsFreeAutoSend]);

  useEffect(() => () => clearAutoSendTimer(), [clearAutoSendTimer]);

  return {
    activeInputRef,
    commandText,
    handleCommandTextChange,
    setPrefillText,
    inputSource,
    setInputSource,
    handsFreeAutoSend,
    setHandsFreeAutoSend,
    autoSendPending,
    clearAutoSendTimer,
    submitting,
    pendingDraft,
    pendingUndo,
    lastSavedTx,
    banner,
    setBanner,
    messages,
    ttsEnabled,
    setTtsEnabled,
    ttsSupported,
    stopSpeech: stop,
    browserMic,
    isOnline,
    offlineQueueCount: offlineQueue.length,
    syncingOffline,
    syncOfflineQueue,
    queueOrCommitTransaction,
    focusInput,
    submitCommand,
    confirmDraft,
    cancelDraft,
    confirmUndo,
    dismissUndo,
  };
}
