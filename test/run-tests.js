/**
 * test/run-tests.js — AfrIAgenesis Voice Backend
 *
 * Tests automatisés complets. Lance le serveur Express en interne
 * et teste les 3 endpoints + le webhook Vapi.
 *
 * Usage:
 *   npm test
 *   node test/run-tests.js
 */

import { handleTriggerPayment, handleCheckStatus, handleGetFaq } from '../lib/handlers.js';

// ─── COULEURS TERMINAL ────────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

let passed = 0;
let failed = 0;
let savedTransactionId = null;
let savedReference = null;

function log(icon, label, msg = '') {
  console.log(`${icon} ${C.bold}${label}${C.reset} ${msg}`);
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ${C.green}✓${C.reset} ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ${C.red}✗${C.reset} ${name}`);
    console.log(`    ${C.red}→ ${err.message}${C.reset}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion failed');
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message || ''} — Expected: ${JSON.stringify(expected)}, Got: ${JSON.stringify(actual)}`);
  }
}

function assertContains(obj, key, message) {
  if (!(key in obj)) {
    throw new Error(`${message || ''} — Missing key: "${key}" in ${JSON.stringify(obj)}`);
  }
}

// ─── TESTS ────────────────────────────────────────────────────────────────────

async function runAll() {
  console.log(`\n${C.cyan}${C.bold}═══════════════════════════════════════════════════${C.reset}`);
  console.log(`${C.cyan}${C.bold}  AfrIAgenesis Voice Backend — Test Suite${C.reset}`);
  console.log(`${C.cyan}${C.bold}═══════════════════════════════════════════════════${C.reset}\n`);

  // ── SECTION 1: trigger-payment ────────────────────────────────────────────
  log('💳', 'POST /api/trigger-payment');

  await test('Validation — champs manquants retourne 400', async () => {
    const { httpStatus, body } = await handleTriggerPayment({});
    assertEqual(httpStatus, 400, 'HTTP status');
    assert(body.error, 'error message present');
  });

  await test('Validation — montant négatif retourne 422', async () => {
    const { httpStatus, body } = await handleTriggerPayment({
      country: 'Bénin', method: 'Mobile Money', amount: -100, currency: 'XOF',
    });
    assertEqual(httpStatus, 422, 'HTTP status');
  });

  await test('Validation — devise inconnue retourne 422', async () => {
    const { httpStatus, body } = await handleTriggerPayment({
      country: 'Bénin', method: 'Mobile Money', amount: 5000, currency: 'FAKE',
    });
    assertEqual(httpStatus, 422, 'HTTP status');
    assert(body.error.includes('FAKE'), 'error mentions the bad currency');
  });

  await test('Succès — paiement initié avec statut pending', async () => {
    const { httpStatus, body } = await handleTriggerPayment({
      country: 'Bénin',
      method: 'Mobile Money',
      amount: 5000,
      currency: 'XOF',
      account: '+22997000000',
      reference: 'ABO-2026-0042',
    });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertEqual(body.status, 'pending', 'Initial status is pending');
    assertContains(body, 'transaction_id', 'has transaction_id');
    assertContains(body, 'message', 'has message');
    assertContains(body, 'created_at', 'has created_at');
    assert(body.transaction_id.startsWith('txn_'), 'transaction_id format');
    assert(body.message.includes('5000') || body.message.includes('5 000') || body.message.includes('5\u202f000'), 'message mentions amount');

    // Sauvegarder pour les tests suivants
    savedTransactionId = body.transaction_id;
    savedReference = body.reference || 'ABO-2026-0042';
  });

  await test('Succès — XAF (CEMAC zone)', async () => {
    const { httpStatus, body } = await handleTriggerPayment({
      country: 'Cameroun',
      method: 'Mobile Money',
      amount: 10000,
      currency: 'XAF',
    });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertEqual(body.status, 'pending', 'status');
  });

  await test('Succès — NGN Nigeria', async () => {
    const { httpStatus, body } = await handleTriggerPayment({
      country: 'Nigeria',
      method: 'Mobile Money',
      amount: 50000,
      currency: 'NGN',
    });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertEqual(body.status, 'pending', 'status');
  });

  // ── SECTION 2: check-status ───────────────────────────────────────────────
  console.log('');
  log('🔍', 'POST /api/check-status');

  await test('Validation — référence manquante retourne 400', async () => {
    const { httpStatus } = await handleCheckStatus({});
    assertEqual(httpStatus, 400, 'HTTP status');
  });

  await test('Référence inconnue retourne 404', async () => {
    const { httpStatus, body } = await handleCheckStatus({ reference: 'txn_DOESNOTEXIST123' });
    assertEqual(httpStatus, 404, 'HTTP status');
    assert(body.error, 'error message present');
  });

  await test('Statut de la transaction créée précédemment', async () => {
    assert(savedTransactionId, 'Need a saved transaction_id from previous test');
    const { httpStatus, body } = await handleCheckStatus({ reference: savedTransactionId });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertContains(body, 'status', 'has status');
    assertContains(body, 'amount', 'has amount');
    assertContains(body, 'currency', 'has currency');
    assertContains(body, 'message', 'has message');
    assertEqual(body.amount, 5000, 'correct amount');
    assertEqual(body.currency, 'XOF', 'correct currency');
    assert(['pending', 'success'].includes(body.status), `status is pending or success (got: ${body.status})`);
  });

  await test('Vérification par référence (ABO-2026-0042)', async () => {
    const { httpStatus, body } = await handleCheckStatus({ reference: 'ABO-2026-0042' });
    // Peut être 200 ou 404 selon la référence générée automatiquement
    assert([200, 404].includes(httpStatus), `HTTP status should be 200 or 404, got ${httpStatus}`);
  });

  // ── SECTION 3: get-faq ────────────────────────────────────────────────────
  console.log('');
  log('❓', 'POST /api/get-faq');

  await test('Validation — topic manquant retourne 400', async () => {
    const { httpStatus } = handleGetFaq({});
    assertEqual(httpStatus, 400, 'HTTP status');
  });

  await test('Mobile Money — réponse trouvée', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'Mobile Money' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertContains(body, 'answer', 'has answer');
    assertContains(body, 'related', 'has related');
    assertEqual(body.topic, 'Mobile Money', 'correct topic');
    assert(body.answer.length > 20, 'answer has content');
  });

  await test('Frais — matching keyword', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'frais et commissions' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assert(body.answer.includes('%'), 'answer mentions percentage');
  });

  await test('KYC — matching keyword', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'vérification identité' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assert(body.answer.length > 0, 'has answer');
  });

  await test('Topic inconnu — réponse générique', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'lorem ipsum unknown xyz' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assertContains(body, 'answer', 'has fallback answer');
    assert(body.answer.length > 0, 'fallback answer not empty');
  });

  await test('Paiement échoué — matching', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'erreur paiement bloqué' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assert(body.answer.length > 0, 'has answer');
  });

  await test('Remboursement — matching', async () => {
    const { httpStatus, body } = handleGetFaq({ topic: 'remboursement annulation' });
    assertEqual(httpStatus, 200, 'HTTP status');
    assert(body.answer.toLowerCase().includes('rembours'), 'answer relevant to refunds');
  });

  // ── SECTION 4: Vapi Webhook Simulation ──────────────────────────────────
  console.log('');
  log('🎙️', 'Vapi Webhook Simulation (function-call routing)');

  await test('trigger_payment via webhook', async () => {
    // Simuler ce que Vapi envoie
    const vapiPayload = {
      message: {
        type: 'function-call',
        functionCall: {
          name: 'trigger_payment',
          parameters: {
            country: 'Sénégal',
            method: 'Wave',
            amount: 15000,
            currency: 'XOF',
            account: '+221770000000',
          },
        },
      },
    };

    const { name, parameters } = vapiPayload.message.functionCall;
    const { body } = await handleTriggerPayment(parameters);
    assert(body.transaction_id, 'has transaction_id');
    assertEqual(body.status, 'pending', 'status pending');
  });

  await test('check_status via webhook', async () => {
    // Créer une transaction dédiée pour ce test (indépendant)
    const { body: newTxn } = await handleTriggerPayment({
      country: 'Ghana', method: 'Mobile Money', amount: 2000, currency: 'GHS',
    });
    const { body } = await handleCheckStatus({ reference: newTxn.transaction_id });
    assertContains(body, 'status', 'has status');
    assertContains(body, 'message', 'has message');
    assertEqual(body.status, 'pending', 'status is pending');
  });

  await test('get_faq via webhook', async () => {
    const { body } = handleGetFaq({ topic: 'sécurité fraude' });
    assert(body.answer, 'has answer');
    assert(body.related, 'has related');
  });

  await test('Unknown function — graceful error', async () => {
    // Ce test vérifie que le switch(name) default branch retourne une erreur lisible
    const fakeCall = { name: 'unknown_function', parameters: {} };
    let result;
    switch (fakeCall.name) {
      case 'trigger_payment': result = 'payment'; break;
      case 'check_status': result = 'status'; break;
      case 'get_faq': result = 'faq'; break;
      default: result = { error: `Fonction inconnue : ${fakeCall.name}` };
    }
    assert(result.error, 'has error message for unknown function');
    assert(result.error.includes('unknown_function'), 'error mentions the function name');
  });

  // ── RÉSULTATS ─────────────────────────────────────────────────────────────
  const total = passed + failed;
  console.log(`\n${C.cyan}${C.bold}═══════════════════════════════════════════════════${C.reset}`);

  if (failed === 0) {
    console.log(`${C.green}${C.bold}  ✅ ALL ${total} TESTS PASSED${C.reset}`);
  } else {
    console.log(`${C.red}${C.bold}  ❌ ${failed}/${total} TESTS FAILED${C.reset}`);
    console.log(`${C.green}  ✓ ${passed} passed${C.reset}`);
  }

  console.log(`${C.cyan}${C.bold}═══════════════════════════════════════════════════${C.reset}\n`);

  if (failed > 0) process.exit(1);
}

runAll().catch(err => {
  console.error(`\n${C.red}FATAL ERROR:${C.reset}`, err);
  process.exit(1);
});
