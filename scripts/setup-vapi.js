#!/usr/bin/env node
/**
 * scripts/setup-vapi.js — Vapi Assistant Setup (standalone)
 *
 * Crée OU met à jour l'assistant Vapi via API.
 * Usage :
 *   node scripts/setup-vapi.js
 *   node scripts/setup-vapi.js --update ASSISTANT_ID
 *
 * Requiert : VAPI_API_KEY dans .env
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// Load .env
function loadEnv() {
  const envPath = resolve(ROOT, '.env');
  if (!existsSync(envPath)) { console.error('❌ .env manquant'); process.exit(1); }
  const lines = readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...val] = trimmed.split('=');
    if (key && val.length > 0) process.env[key.trim()] = val.join('=').trim();
  }
}

loadEnv();

const VAPI_KEY = process.env.VAPI_API_KEY;
const DEPLOY_URL = process.env.VERCEL_URL || process.env.DEPLOY_URL || 'https://YOUR_DOMAIN.vercel.app';
const ASSISTANT_ID = process.argv[3] || process.env.VAPI_ASSISTANT_ID;

if (!VAPI_KEY || VAPI_KEY.includes('your_')) {
  console.error('❌ VAPI_API_KEY non configuré dans .env');
  process.exit(1);
}

const headers = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${VAPI_KEY}`,
};

const config = {
  name: 'AfrIAgenesis Voice AI',
  firstMessage: 'Bonjour. Je suis AfrIAgenesis Voice AI. En quoi puis-je t\'aider aujourd\'hui ?',
  model: {
    provider: 'openai',
    model: 'gpt-4o-mini',
    temperature: 0.2,
    messages: [{
      role: 'system',
      content: `Tu es AfrIAgenesis Voice AI, un agent conversationnel spécialisé dans les paiements souverains africains.
Ton : clair, empathique, professionnel, concis (vocal).
Règle vocale : phrases courtes, pas de longs paragraphes, propose d'approfondir si demandé.
Objectifs : 1) Comprendre l'intention immédiatement. 2) Contexte multi-tour. 3) Réponses directes et actionnables.
JAMAIS : fabriquer un statut ou une transaction. Toujours confirmer avant d'initier un paiement.`,
    }],
  },
  voice: {
    provider: 'playht',
    voiceId: 'jennifer',
  },
  serverUrl: `${DEPLOY_URL}/api/vapi-webhook`,
  serverUrlSecret: process.env.VAPI_WEBHOOK_SECRET || undefined,
  tools: [
    {
      type: 'function',
      function: {
        name: 'trigger_payment',
        description: "Initie un paiement Mobile Money, carte ou PAPSS après confirmation explicite.",
        parameters: {
          type: 'object',
          properties: {
            country:   { type: 'string', description: 'Pays (Bénin, Sénégal, Nigeria, Ghana, Kenya)' },
            method:    { type: 'string', description: 'Méthode (Mobile Money, carte, PAPSS, Wave, Orange Money)' },
            amount:    { type: 'number', description: 'Montant à payer' },
            currency:  { type: 'string', description: 'Devise (XOF, XAF, NGN, GHS, KES, USD, EUR)' },
            account:   { type: 'string', description: 'Numéro téléphone ou identifiant compte (optionnel)' },
            reference: { type: 'string', description: 'Référence facture ou abonnement (optionnel)' },
          },
          required: ['country', 'method', 'amount', 'currency'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'check_status',
        description: "Vérifie le statut d'un paiement par référence ou transaction ID.",
        parameters: {
          type: 'object',
          properties: {
            reference: { type: 'string', description: 'Référence ou ID de la transaction' },
          },
          required: ['reference'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_faq',
        description: 'Retourne une réponse FAQ sur un sujet lié aux paiements africains.',
        parameters: {
          type: 'object',
          properties: {
            topic: { type: 'string', description: 'Sujet (Mobile Money, KYC, frais, limites, PAPSS, sécurité...)' },
          },
          required: ['topic'],
        },
      },
    },
  ],
};

async function run() {
  const method = ASSISTANT_ID ? 'PATCH' : 'POST';
  const url = ASSISTANT_ID
    ? `https://api.vapi.ai/assistant/${ASSISTANT_ID}`
    : 'https://api.vapi.ai/assistant';

  console.log(`\n🎙️  ${ASSISTANT_ID ? 'Mise à jour' : 'Création'} assistant Vapi...`);
  console.log(`   URL webhook : ${config.serverUrl}\n`);

  const res = await fetch(url, { method, headers, body: JSON.stringify(config) });

  if (!res.ok) {
    const err = await res.text();
    console.error(`❌ Vapi API ${res.status}:`, err);
    process.exit(1);
  }

  const assistant = await res.json();

  console.log(`✅ Assistant ${ASSISTANT_ID ? 'mis à jour' : 'créé'} !`);
  console.log(`   Nom        : ${assistant.name}`);
  console.log(`   ID         : ${assistant.id}`);
  console.log(`   Webhook    : ${assistant.serverUrl}`);
  console.log(`   Dashboard  : https://dashboard.vapi.ai/assistants/${assistant.id}`);

  // Save to .env.local
  const localEnvPath = resolve(ROOT, '.env.local');
  writeFileSync(localEnvPath, `VAPI_ASSISTANT_ID=${assistant.id}\nDEPLOY_URL=${DEPLOY_URL}\n`);
  console.log(`\n📄 Config sauvegardée dans .env.local`);
  console.log(`\n🚀 Prêt. Lance un test vocal sur dashboard.vapi.ai\n`);
}

run().catch(err => {
  console.error('❌ Erreur:', err.message);
  process.exit(1);
});
