/**
 * api/trigger-payment.js — Vercel Serverless Function
 * POST /api/trigger-payment
 *
 * Initie un paiement Mobile Money / carte / PAPSS.
 */

import { handleTriggerPayment } from '../lib/handlers.js';

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { httpStatus, body } = await handleTriggerPayment(req.body || {});
  return res.status(httpStatus).json(body);
}
