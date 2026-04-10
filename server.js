/**
 * server.js — Local HTTP server (Node.js built-in, zero dependencies)
 *
 * Usage:
 *   node server.js          # start
 *   node --watch server.js  # hot reload (Node 18+)
 *
 * Endpoints:
 *   GET  /                         → info
 *   GET  /health                   → health check
 *   POST /api/trigger-payment      → initier un paiement
 *   POST /api/check-status         → vérifier un statut
 *   POST /api/get-faq              → obtenir une réponse FAQ
 *   POST /api/vapi-webhook         → webhook Vapi
 */

import http from 'http';
import { handleTriggerPayment, handleCheckStatus, handleGetFaq } from './lib/handlers.js';

const PORT = process.env.PORT || 3000;

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-vapi-secret',
  });
  res.end(body);
}

async function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

// ─── REQUEST HANDLER ─────────────────────────────────────────────────────────

async function handler(req, res) {
  const { method, url } = req;
  const path = url.split('?')[0];

  console.log(`[${new Date().toISOString()}] ${method} ${path}`);

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-vapi-secret',
    });
    return res.end();
  }

  // ── GET /health ───────────────────────────────────────────────────────────
  if (method === 'GET' && path === '/health') {
    return sendJson(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
  }

  // ── GET / ─────────────────────────────────────────────────────────────────
  if (method === 'GET' && path === '/') {
    return sendJson(res, 200, {
      name: 'AfrIAgenesis Voice Backend',
      version: '1.0.0',
      status: 'running',
      mode: 'sandbox',
      endpoints: [
        'POST /api/trigger-payment',
        'POST /api/check-status',
        'POST /api/get-faq',
        'POST /api/vapi-webhook',
      ],
    });
  }

  // ── POST routes (require body) ────────────────────────────────────────────
  if (method !== 'POST') {
    return sendJson(res, 405, { error: `Method ${method} not allowed on ${path}` });
  }

  let body;
  try {
    body = await parseBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Invalid JSON body' });
  }

  // ── POST /api/trigger-payment ─────────────────────────────────────────────
  if (path === '/api/trigger-payment') {
    const result = await handleTriggerPayment(body);
    return sendJson(res, result.httpStatus, result.body);
  }

  // ── POST /api/check-status ────────────────────────────────────────────────
  if (path === '/api/check-status') {
    const result = await handleCheckStatus(body);
    return sendJson(res, result.httpStatus, result.body);
  }

  // ── POST /api/get-faq ─────────────────────────────────────────────────────
  if (path === '/api/get-faq') {
    const result = handleGetFaq(body);
    return sendJson(res, result.httpStatus, result.body);
  }

  // ── POST /api/vapi-webhook ────────────────────────────────────────────────
  if (path === '/api/vapi-webhook') {
    const { message } = body;

    if (message?.type === 'function-call') {
      const { name, parameters } = message.functionCall || {};
      console.log(`[vapi] Tool call: ${name}`, parameters);

      try {
        let result;
        switch (name) {
          case 'trigger_payment':
            result = (await handleTriggerPayment(parameters || {})).body;
            break;
          case 'check_status':
            result = (await handleCheckStatus(parameters || {})).body;
            break;
          case 'get_faq':
            result = handleGetFaq(parameters || {}).body;
            break;
          default:
            result = { error: `Fonction inconnue : ${name}` };
        }
        return sendJson(res, 200, { result });
      } catch (err) {
        return sendJson(res, 200, { result: { error: err.message } });
      }
    }

    return sendJson(res, 200, { ok: true });
  }

  // ── 404 ───────────────────────────────────────────────────────────────────
  return sendJson(res, 404, { error: `Route not found: ${method} ${path}` });
}

// ─── START SERVER ─────────────────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  try {
    await handler(req, res);
  } catch (err) {
    console.error('[server] Unhandled error:', err);
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n🚀 AfrIAgenesis Voice Backend`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`\n📡 Endpoints:`);
  console.log(`   POST http://localhost:${PORT}/api/trigger-payment`);
  console.log(`   POST http://localhost:${PORT}/api/check-status`);
  console.log(`   POST http://localhost:${PORT}/api/get-faq`);
  console.log(`   POST http://localhost:${PORT}/api/vapi-webhook`);
  console.log(`\n🏥 Health: http://localhost:${PORT}/health`);
  console.log(`\n💡 Mode: sandbox (paiements simulés)\n`);
});

export default server;
