/**
 * api/vapi-webhook.js — Vercel Serverless Function
 * POST /api/vapi-webhook
 *
 * Point d'entrée unique pour tous les tool calls Vapi.
 * Vapi envoie: { message: { type: "function-call", functionCall: { name, parameters } } }
 *
 * Documentation Vapi: https://docs.vapi.ai/tools/server-tools
 */

import { handleTriggerPayment, handleCheckStatus, handleGetFaq } from '../lib/handlers.js';

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-vapi-secret');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  // ── OPTIONAL: Vapi secret validation ─────────────────────────────────────
  // Décommente si tu configures serverUrlSecret dans Vapi
  // const vapiSecret = req.headers['x-vapi-secret'];
  // if (process.env.VAPI_WEBHOOK_SECRET && vapiSecret !== process.env.VAPI_WEBHOOK_SECRET) {
  //   return res.status(401).json({ error: 'Unauthorized' });
  // }

  const { message } = req.body || {};

  console.log('[vapi-webhook] Event received:', JSON.stringify(req.body, null, 2));

  // ── TOOL CALL (function-call) ─────────────────────────────────────────────
  if (message?.type === 'function-call') {
    const { functionCall } = message;

    if (!functionCall || !functionCall.name) {
      return res.status(400).json({ error: 'Invalid function-call payload.' });
    }

    const { name, parameters } = functionCall;
    console.log(`[vapi-webhook] Tool call: ${name}`, parameters);

    try {
      let result;

      switch (name) {
        case 'trigger_payment': {
          const response = await handleTriggerPayment(parameters || {});
          result = response.body;
          break;
        }

        case 'check_status': {
          const response = await handleCheckStatus(parameters || {});
          result = response.body;
          break;
        }

        case 'get_faq': {
          const response = handleGetFaq(parameters || {});
          result = response.body;
          break;
        }

        default:
          console.warn(`[vapi-webhook] Unknown function: ${name}`);
          result = {
            error: `Fonction inconnue : ${name}. Fonctions disponibles : trigger_payment, check_status, get_faq.`,
          };
      }

      // Vapi attend { result: <any> }
      return res.status(200).json({ result });

    } catch (err) {
      console.error(`[vapi-webhook] Error in ${name}:`, err);
      return res.status(200).json({
        result: {
          error: `Erreur lors de l'exécution de ${name}: ${err.message}`,
        },
      });
    }
  }

  // ── STATUS UPDATE EVENTS ──────────────────────────────────────────────────
  if (message?.type === 'status-update') {
    const { status, endedReason } = message;
    console.log(`[vapi-webhook] Call status: ${status}`, endedReason ? `(${endedReason})` : '');
    return res.status(200).json({ ok: true });
  }

  // ── END OF CALL REPORT ────────────────────────────────────────────────────
  if (message?.type === 'end-of-call-report') {
    const { summary, transcript, recordingUrl } = message;
    console.log('[vapi-webhook] Call ended. Summary:', summary);
    // TODO: Sauvegarder le transcript en base pour analytics
    return res.status(200).json({ ok: true });
  }

  // ── SPEECH EVENTS (ignorés silencieusement) ───────────────────────────────
  if (['speech-update', 'transcript', 'hang', 'model-output'].includes(message?.type)) {
    return res.status(200).json({ ok: true });
  }

  // ── UNKNOWN EVENT ─────────────────────────────────────────────────────────
  console.log('[vapi-webhook] Unhandled event type:', message?.type);
  return res.status(200).json({ ok: true });
}
