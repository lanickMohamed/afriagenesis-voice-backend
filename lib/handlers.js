/**
 * lib/handlers.js — AfrIAgenesis Voice Backend
 *
 * Business logic core — partagé entre server.js (local) et Vercel serverless.
 * ZERO external dependencies — Node.js builtins uniquement.
 */

import { randomUUID } from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

import { createTransaction, getTransaction, updateTransaction } from './db.js';
import { validateTriggerPayment, validateCheckStatus, validateGetFaq } from './validators.js';

// ─── LOAD FAQ DATA ────────────────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const faqData = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'faq-data.json'), 'utf-8')
);

// ─── STATUS MESSAGES (fr) ─────────────────────────────────────────────────────
const STATUS_MESSAGES = {
  pending:   'Paiement en cours de traitement.',
  success:   'Paiement confirmé avec succès.',
  failed:    'Paiement échoué. Contacte le support avec ta référence.',
  cancelled: 'Paiement annulé.',
  refunded:  'Remboursement effectué.',
};

// ─── HANDLER: trigger-payment ─────────────────────────────────────────────────

export async function handleTriggerPayment(body) {
  const validation = validateTriggerPayment(body);
  if (!validation.valid) {
    return { httpStatus: validation.code, body: { error: validation.error } };
  }

  const { country, method, amount, currency, account, reference } = body;

  try {
    const transaction_id = `txn_${randomUUID().replace(/-/g, '').substring(0, 12)}`;
    const now = new Date().toISOString();

    const txn = await createTransaction({
      id: randomUUID(),
      transaction_id,
      reference: reference || `REF-${Date.now()}`,
      country,
      method,
      amount,
      currency: currency.toUpperCase(),
      account: account || null,
      status: 'pending',
      created_at: now,
      updated_at: now,
    });

    // Sandbox: passage à "success" après 3s (non-bloquant)
    simulatePaymentSuccess(transaction_id);

    return {
      httpStatus: 200,
      body: {
        status: 'pending',
        transaction_id: txn.transaction_id,
        reference: txn.reference,
        message: `Paiement de ${amount} ${currency.toUpperCase()} initié via ${method}. Confirmation en cours.`,
        created_at: now,
      },
    };
  } catch (err) {
    console.error('[trigger-payment] Error:', err);
    return { httpStatus: 500, body: { error: 'Erreur serveur. Réessaie dans quelques instants.' } };
  }
}

// ─── HANDLER: check-status ────────────────────────────────────────────────────

export async function handleCheckStatus(body) {
  const validation = validateCheckStatus(body);
  if (!validation.valid) {
    return { httpStatus: validation.code, body: { error: validation.error } };
  }

  try {
    const txn = await getTransaction(body.reference.trim());

    if (!txn) {
      return {
        httpStatus: 404,
        body: {
          error: `Transaction introuvable pour la référence : ${body.reference}`,
          hint: 'Vérifie la référence ou contacte le support.',
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        status:         txn.status,
        transaction_id: txn.transaction_id,
        reference:      txn.reference,
        amount:         txn.amount,
        currency:       txn.currency,
        method:         txn.method,
        country:        txn.country,
        account:        txn.account,
        created_at:     txn.created_at,
        updated_at:     txn.updated_at,
        message:        STATUS_MESSAGES[txn.status] || 'Statut inconnu.',
      },
    };
  } catch (err) {
    console.error('[check-status] Error:', err);
    return { httpStatus: 500, body: { error: 'Erreur serveur lors de la vérification du statut.' } };
  }
}

// ─── HANDLER: get-faq ────────────────────────────────────────────────────────

export function handleGetFaq(body) {
  const validation = validateGetFaq(body);
  if (!validation.valid) {
    return { httpStatus: validation.code, body: { error: validation.error } };
  }

  const topic = body.topic.toLowerCase().trim();
  let bestMatch = null;
  let bestScore = 0;

  for (const entry of faqData) {
    let score = 0;

    // Match exact sur le topic
    if (entry.topic.toLowerCase() === topic) score += 10;

    // Match keywords
    for (const keyword of entry.keywords) {
      if (topic.includes(keyword) || keyword.includes(topic)) {
        score += keyword === topic ? 5 : 2;
      }
    }

    // Partial word match
    const topicWords = topic.split(/\s+/);
    for (const keyword of entry.keywords) {
      const kwWords = keyword.split(/\s+/);
      for (const word of topicWords) {
        if (word.length > 3 && kwWords.some(k => k.includes(word) || word.includes(k))) {
          score += 1;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = entry;
    }
  }

  if (!bestMatch || bestScore === 0) {
    return {
      httpStatus: 200,
      body: {
        topic: body.topic,
        answer: "Je n'ai pas d'information spécifique sur ce sujet. Pour une aide personnalisée, dis 'support' pour parler à un agent humain. Tu peux aussi me poser une question sur : Mobile Money, frais, KYC, limites, remboursements, ou PAPSS.",
        related: ['Mobile Money', 'frais', 'support'],
      },
    };
  }

  return {
    httpStatus: 200,
    body: {
      topic:   bestMatch.topic,
      answer:  bestMatch.answer,
      related: bestMatch.related,
    },
  };
}

// ─── SANDBOX SIMULATION ───────────────────────────────────────────────────────

function simulatePaymentSuccess(transaction_id) {
  setTimeout(async () => {
    try {
      await updateTransaction(transaction_id, { status: 'success' });
      console.log(`[sandbox] ${transaction_id} → success`);
    } catch (err) {
      console.error(`[sandbox] Failed to update ${transaction_id}:`, err);
    }
  }, 3000);
}
