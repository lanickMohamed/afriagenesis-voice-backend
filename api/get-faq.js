/**
 * api/get-faq.js — Vercel Serverless Function
 * POST /api/get-faq
 *
 * Retourne une réponse FAQ par matching mot-clé.
 */

import { handleGetFaq } from '../lib/handlers.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { httpStatus, body } = handleGetFaq(req.body || {});
  return res.status(httpStatus).json(body);
}
