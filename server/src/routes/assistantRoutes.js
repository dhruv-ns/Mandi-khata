import crypto from 'node:crypto';
import express from 'express';
import { parseMandiCommand } from '../parser/commandParser.js';
import {
  commitTransaction,
  executeBusinessQuery,
  getLatestReversibleTransaction,
  recordContainerMovement,
  reverseTransaction,
} from '../services/transactionService.js';
import { AppError, formatINR } from '../utils/errors.js';

export function createAssistantRouter(getDb) {
  const router = express.Router();

  router.post('/parse', (req, res, next) => {
    try {
      const db = getDb();
      const { text, source = 'text', draftId = null, pendingUndoTxId = null } = req.body || {};
      if (typeof text !== 'string' || !text.trim()) {
        throw new AppError(400, 'EMPTY_COMMAND', 'Please enter or dictate a command first.');
      }

      const parties = db.all('SELECT * FROM parties WHERE is_active = 1');
      const commodities = db.all('SELECT * FROM commodities WHERE is_active = 1');

      let pendingDraft = null;
      if (draftId) {
        const row = db.get("SELECT * FROM pending_drafts WHERE id = ? AND status = 'pending'", draftId);
        if (row) {
          pendingDraft = { ...row, payload: JSON.parse(row.payload) };
        }
      }

      const pendingUndo = pendingUndoTxId ? db.get("SELECT * FROM transactions WHERE id = ? AND status = 'confirmed'", Number(pendingUndoTxId)) : null;

      const parsed = parseMandiCommand(text, { parties, commodities, pendingDraft, pendingUndo });

      // Handle confirm/cancel shortcuts if a pending undo was active
      if (parsed.intent === 'confirm_undo' && pendingUndo) {
        const result = reverseTransaction(db, pendingUndo.id, {
          reason: `Confirmed via ${source}: ${text.trim()}`,
          source,
        });
        return res.json({
          mode: 'undone',
          intent: 'undo',
          ...result,
          spokenResponse: `Transaction ${result.reversedTransaction.receipt_number} reverse ho gaya hai. Stock aur party balance wapas update kar diya gaya hai.`,
        });
      }

      if (parsed.intent === 'cancel_undo' && pendingUndo) {
        return res.json({
          mode: 'undo_cancelled',
          intent: 'cancel_undo',
          spokenResponse: 'Undo cancel kar diya gaya hai. Transaction safe hai.',
        });
      }

      // Handle confirm/cancel shortcuts if a pending draft was active
      if (parsed.intent === 'confirm_pending' && pendingDraft) {
        if (pendingDraft.payload.intent === 'container_movement') {
          const contRes = recordContainerMovement(db, {
            partyId: pendingDraft.payload.partyId,
            containerType: pendingDraft.payload.containerType,
            direction: pendingDraft.payload.direction,
            qty: pendingDraft.payload.quantity,
            notes: pendingDraft.original_transcript,
            source: pendingDraft.source || source,
          });
          db.run("UPDATE pending_drafts SET status = 'committed', updated_at = datetime('now') WHERE id = ?", pendingDraft.id);
          return res.json({
            mode: 'container_committed',
            intent: 'container_movement',
            containerResult: contRes,
            spokenResponse: `${contRes.party.name} ke liye ${pendingDraft.payload.quantity} ${pendingDraft.payload.containerType} ${pendingDraft.payload.direction} record ho gaya. Current crates balance: ${contRes.party.crates_balance}.`,
          });
        }

        const result = commitTransaction(db, {
          ...pendingDraft.payload,
          type: pendingDraft.payload.intent,
          source: pendingDraft.source || source,
          originalTranscript: pendingDraft.original_transcript,
          draftId: pendingDraft.id,
          idempotencyKey: `draft-${pendingDraft.id}`,
        });
        return res.json({
          mode: 'committed',
          intent: pendingDraft.payload.intent,
          transaction: result.transaction,
          spokenResponse: buildCommitSpokenResponse(result.transaction),
        });
      }

      if (parsed.intent === 'cancel_pending' && pendingDraft) {
        db.run("UPDATE pending_drafts SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?", pendingDraft.id);
        return res.json({
          mode: 'cancelled',
          intent: 'cancel_pending',
          spokenResponse: 'Pending transaction cancel kar diya gaya hai.',
        });
      }

      // Handle Voice Navigation & Modal actions
      if (parsed.intent === 'navigate') {
        const spokenResponse = parsed.party
          ? `${parsed.party} ka khata khol rahe hain.`
          : `${parsed.target} screen khol rahe hain.`;
        return res.json({
          mode: 'navigate',
          intent: 'navigate',
          target: parsed.target,
          partyId: parsed.partyId || null,
          party: parsed.party || null,
          spokenResponse,
        });
      }

      if (parsed.intent === 'open_receipt') {
        const tx = parsed.partyId
          ? db.get(
              "SELECT id, receipt_number, party_id FROM transactions WHERE party_id = ? AND status = 'confirmed' AND type != 'reversal' ORDER BY id DESC LIMIT 1",
              parsed.partyId
            )
          : db.get(
              "SELECT id, receipt_number, party_id FROM transactions WHERE status = 'confirmed' AND type != 'reversal' ORDER BY id DESC LIMIT 1"
            );
        if (!tx) {
          return res.json({
            mode: 'info',
            intent: 'open_receipt',
            spokenResponse: 'Receipt dikhane ke liye koi transaction nahi mila.',
          });
        }
        return res.json({
          mode: 'open_receipt',
          intent: 'open_receipt',
          transactionId: tx.id,
          receiptNumber: tx.receipt_number,
          spokenResponse: `Receipt ${tx.receipt_number} khol rahe hain.`,
        });
      }

      if (parsed.intent === 'close_modal') {
        return res.json({
          mode: 'close_modal',
          intent: 'close_modal',
          spokenResponse: 'Band kar diya gaya hai.',
        });
      }

      // Handle Undo request -> return reversible transaction preview for confirmation
      if (parsed.intent === 'undo') {
        const latest = getLatestReversibleTransaction(db);
        if (!latest) {
          return res.json({
            mode: 'info',
            intent: 'undo',
            spokenResponse: 'Reverse karne ke liye koi recent confirmed transaction nahi mila.',
          });
        }
        return res.json({
          mode: 'undo_confirmation',
          intent: 'undo',
          targetTransaction: latest,
          spokenResponse: `Kya aap transaction ${latest.receipt_number} (${latest.type.replace('_', ' ')}, ${latest.party_name || latest.commodity_name || ''}, ${formatINR(latest.total_amount)}) reverse karna chahte hain? Bolein "Haan" ya "Cancel".`,
        });
      }

      // Handle Business Queries directly from SQLite
      if (parsed.isQuery) {
        const queryResult = executeBusinessQuery(db, parsed);
        return res.json({
          mode: 'query',
          intent: parsed.intent,
          parsed,
          spokenResponse: queryResult.answer,
          data: queryResult.data,
        });
      }

      // Missing fields or ambiguous command -> ask for clarification without creating a draft
      if (parsed.needsClarification) {
        return res.json({
          mode: 'clarification',
          intent: parsed.intent,
          parsed: sanitizeParsed(parsed),
          spokenResponse: parsed.clarificationPrompt,
        });
      }

      // Valid transactional command -> create or update pending draft (never auto-commit!)
      const activeDraftId = parsed.isCorrection && pendingDraft ? pendingDraft.id : crypto.randomUUID();
      const payloadToStore = sanitizeParsed(parsed);
      const originalTranscript =
        parsed.isCorrection && pendingDraft
          ? `${pendingDraft.original_transcript} -> [Correction: ${parsed.originalTranscript}]`
          : parsed.originalTranscript;

      if (parsed.isCorrection && pendingDraft) {
        db.run(
          "UPDATE pending_drafts SET intent = ?, payload = ?, original_transcript = ?, updated_at = datetime('now') WHERE id = ?",
          payloadToStore.intent,
          JSON.stringify(payloadToStore),
          originalTranscript,
          activeDraftId
        );
      } else {
        db.run(
          `INSERT INTO pending_drafts (id, business_id, intent, payload, original_transcript, source, status)
           VALUES (?, 1, ?, ?, ?, ?, 'pending')`,
          activeDraftId,
          payloadToStore.intent,
          JSON.stringify(payloadToStore),
          originalTranscript,
          source === 'voice' ? 'voice' : 'text'
        );
      }

      return res.json({
        mode: 'pending_confirmation',
        draftId: activeDraftId,
        intent: payloadToStore.intent,
        detectedLanguage: parsed.detectedLanguage || 'hi',
        parsed: payloadToStore,
        spokenResponse: parsed.spokenResponse,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/confirm', (req, res, next) => {
    try {
      const db = getDb();
      const { draftId, overrides = {}, idempotencyKey = null } = req.body || {};

      let draft = null;
      if (draftId) {
        draft = db.get('SELECT * FROM pending_drafts WHERE id = ?', draftId);
        if (!draft) {
          throw new AppError(404, 'DRAFT_NOT_FOUND', 'Pending transaction draft not found.');
        }
        if (draft.status === 'committed') {
          throw new AppError(409, 'DUPLICATE_DRAFT', 'This transaction has already been saved.');
        }
        if (draft.status === 'cancelled') {
          throw new AppError(409, 'CANCELLED_DRAFT', 'This transaction draft was cancelled.');
        }
      }

      const base = draft ? JSON.parse(draft.payload) : {};
      if ((overrides.intent || base.intent) === 'container_movement') {
        const contRes = recordContainerMovement(db, {
          partyId: overrides.partyId !== undefined ? overrides.partyId : base.partyId,
          containerType: overrides.containerType || base.containerType || 'crate',
          direction: overrides.direction || base.direction || 'issued',
          qty: overrides.quantity !== undefined ? Number(overrides.quantity) : base.quantity,
          notes: draft?.original_transcript || overrides.notes || '',
          source: draft?.source || overrides.source || 'text',
        });
        if (draft) {
          db.run("UPDATE pending_drafts SET status = 'committed', updated_at = datetime('now') WHERE id = ?", draft.id);
        }
        return res.status(201).json({
          mode: 'container_committed',
          containerResult: contRes,
          spokenResponse: `${contRes.party.name} ke liye ${base.quantity} ${base.containerType} ${base.direction} record ho gaya.`,
        });
      }

      const merged = {
        type: overrides.intent || overrides.type || base.intent,
        partyId: overrides.partyId !== undefined ? overrides.partyId : base.partyId,
        commodityId: overrides.commodityId !== undefined ? overrides.commodityId : base.commodityId,
        quantity: overrides.quantity !== undefined ? Number(overrides.quantity) : base.quantity,
        unit: overrides.unit !== undefined ? overrides.unit : base.unit,
        rate: overrides.rate !== undefined ? Number(overrides.rate) : base.rate,
        rateUnit: overrides.rateUnit !== undefined ? overrides.rateUnit : base.rateUnit,
        paidAmount: overrides.paidAmount !== undefined ? Number(overrides.paidAmount) : base.paidAmount,
        paymentMode: overrides.paymentMode !== undefined ? overrides.paymentMode : base.paymentMode,
        amount:
          overrides.amount !== undefined
            ? Number(overrides.amount)
            : overrides.paidAmount !== undefined && ['payment_received', 'payment_made'].includes(overrides.intent || overrides.type || base.intent)
              ? Number(overrides.paidAmount)
              : base.amount,
        applyMandiCharges: overrides.applyMandiCharges !== undefined ? Boolean(overrides.applyMandiCharges) : Boolean(base.applyMandiCharges),
        arhatPct: overrides.arhatPct !== undefined ? overrides.arhatPct : base.arhatPct,
        hamaliAmount: overrides.hamaliAmount !== undefined ? overrides.hamaliAmount : base.hamaliAmount,
        tulaiAmount: overrides.tulaiAmount !== undefined ? overrides.tulaiAmount : base.tulaiAmount,
        bardanAmount: overrides.bardanAmount !== undefined ? overrides.bardanAmount : base.bardanAmount,
        apmcCessPct: overrides.apmcCessPct !== undefined ? overrides.apmcCessPct : base.apmcCessPct,
        peshgiDeducted: overrides.peshgiDeducted !== undefined ? Number(overrides.peshgiDeducted) : Number(base.peshgiDeducted || 0),
        lotNumber: overrides.lotNumber !== undefined ? overrides.lotNumber : base.lotNumber || '',
        vehicleNumber: overrides.vehicleNumber !== undefined ? overrides.vehicleNumber : base.vehicleNumber || '',
        notes: overrides.notes !== undefined ? overrides.notes : base.notes || '',
        source: draft?.source || overrides.source || 'text',
        originalTranscript: draft?.original_transcript || overrides.originalTranscript || '',
        draftId: draft?.id || null,
        idempotencyKey: idempotencyKey || (draft ? `draft-${draft.id}` : null),
      };

      const result = commitTransaction(db, merged);
      const tx = result.transaction;
      const spokenResponse = buildCommitSpokenResponse(tx);

      return res.status(result.duplicate ? 200 : 201).json({
        duplicate: result.duplicate,
        transaction: tx,
        spokenResponse,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/cancel', (req, res, next) => {
    try {
      const db = getDb();
      const { draftId } = req.body || {};
      if (draftId) {
        db.run("UPDATE pending_drafts SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?", draftId);
      }
      res.json({ cancelled: true, spokenResponse: 'Draft cancel kar diya gaya hai.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/undo-confirm', (req, res, next) => {
    try {
      const db = getDb();
      const { transactionId, reason = 'Voice/text undo confirmation', source = 'text' } = req.body || {};
      const targetId = transactionId || getLatestReversibleTransaction(db)?.id;
      if (!targetId) {
        throw new AppError(404, 'NO_REVERSIBLE_TX', 'No confirmed transaction available to reverse.');
      }
      const result = reverseTransaction(db, targetId, { reason, source });
      res.json({
        ...result,
        spokenResponse: `Transaction ${result.reversedTransaction.receipt_number} reverse ho gaya hai. Stock aur party balance wapas update kar diya gaya hai.`,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

function buildCommitSpokenResponse(tx) {
  if (tx.type === 'sale') {
    return `${tx.party_name} ko ${tx.quantity} ${tx.unit} ${tx.commodity_name} ki sale (${formatINR(tx.total_amount)}) save ho gayi hai. Stock aur khata update ho gaya.`;
  }
  if (tx.type === 'purchase') {
    return `${tx.party_name} se ${tx.quantity} ${tx.unit} ${tx.commodity_name} ki purchase (${formatINR(tx.total_amount)}) save ho gayi hai.`;
  }
  if (tx.type === 'farmer_patti') {
    return `${tx.party_name} ki Kisan Patti (${formatINR(tx.total_amount)} net payable) save ho gayi hai.`;
  }
  if (tx.type === 'payment_received') {
    return `${tx.party_name} se ${formatINR(tx.total_amount)} payment received save ho gaya hai.`;
  }
  if (tx.type === 'payment_made') {
    return `${tx.party_name} ko ${formatINR(tx.total_amount)} payment made save ho gaya hai.`;
  }
  if (tx.type === 'stock_received') {
    return `${tx.quantity} ${tx.unit} ${tx.commodity_name} inventory mein add ho gaya hai.`;
  }
  return `Transaction ${tx.receipt_number} save ho gaya hai.`;
}

function sanitizeParsed(parsed) {
  const copy = { ...parsed };
  delete copy._commodityObj;
  delete copy.partyCandidates;
  return copy;
}

