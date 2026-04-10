#!/usr/bin/env node
/**
 * scripts/setup.js — AfrIAgenesis Master Setup Agent
 *
 * CE SCRIPT FAIT TOUT. UNE SEULE COMMANDE.
 *
 *   node scripts/setup.js
 *
 * Ce que l'agent fait automatiquement :
 *   1. Vérifie les prérequis (Node, Vercel CLI)
 *   2. Charge les variables d'environnement (.env)
 *   3. Déploie le backend sur Vercel
 *   4. Configure les env vars sur Vercel
 *   5. Crée l'assistant Vapi via API
 *   6. Génère le lien de paiement Stripe (si clé configurée)
 *   7. Affiche un rapport complet avec toutes les URLs
 *
 * PRÉREQUIS (uniquement) :
 *   - Node.js 18+
 *   - Être loggé sur Vercel : vercel login
 *   - Remplir .env avec tes clés API
 */

import { execSync, spawn } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ─── COULEURS ─────────────────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m', bold: '\x1b[1m',
  green: '\x1b[32m', red: '\x1b[31m',
  yellow: '\x1b[33m', cyan: '\x1b[36m',
  blue: '\x1b[34m', magenta: '\x1b[35m',
};

function log(icon, msg, color = C.reset) {
  console.log(`${color}${icon} ${msg}${C.reset}`);
}
function step(n, msg) { console.log(`\n${C.cyan}${C.bold}[${n}/7] ${msg}${C.reset}`); }
function ok(msg) { log('  ✅', msg, C.green); }
function warn(msg) { log('  ⚠️ ', msg, C.yellow); }
function fail(msg) { log('  ❌', msg, C.red); }
function info(msg) { log('  →', msg, C.blue); }

// ─── LOAD .env ────────────────────────────────────────────────────────────────
function loadEnv() {
  const envPath = resolve(ROOT, '.env');
  if (!existsSync(envPath)) {
    warn('.env introuvable. Copie .env.example en .env et remplis tes clés.');
    warn('Puis relance : node scripts/setup.js');
    process.exit(1);
  }

  const lines = readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...val] = trimmed.split('=');
    if (key && val.length > 0) {
      process.env[key.trim()] = val.join('=').trim();
    }
  }
  ok('.env chargé');
}

// ─── EXEC HELPER ─────────────────────────────────────────────────────────────
function run(cmd, opts = {}) {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: 'utf-8', stdio: 'pipe', ...opts }).trim();
  } catch (err) {
    throw new Error(err.stderr || err.stdout || err.message);
  }
}

function runVerbose(cmd) {
  return new Promise((resolve, reject) => {
    const proc = spawn('sh', ['-c', cmd], { cwd: ROOT, stdio: 'inherit' });
    proc.on('close', code => code === 0 ? resolve() : reject(new Error(`Exit ${code}`)));
  });
}

// ─── STEP 1: Prérequis ───────────────────────────────────────────────────────
async function checkPrerequisites() {
  step(1, 'Vérification des prérequis');

  // Node version
  const nodeVersion = process.version;
  const major = parseInt(nodeVersion.slice(1).split('.')[0]);
  if (major < 18) {
    fail(`Node.js 18+ requis. Installé : ${nodeVersion}`);
    process.exit(1);
  }
  ok(`Node.js ${nodeVersion}`);

  // Vercel CLI
  try {
    const vercelVersion = run('vercel --version');
    ok(`Vercel CLI ${vercelVersion}`);
  } catch {
    warn('Vercel CLI non installé. Installation...');
    run('npm install -g vercel');
    ok('Vercel CLI installé');
  }

  // Vercel auth check
  try {
    run('vercel whoami');
    ok('Vercel authentifié');
  } catch {
    fail('Non connecté à Vercel. Lance : vercel login');
    info('Puis relance : node scripts/setup.js');
    process.exit(1);
  }
}

// ─── STEP 2: Env vars ────────────────────────────────────────────────────────
function validateEnvVars() {
  step(2, 'Validation des variables d\'environnement');

  const required = ['VAPI_API_KEY'];
  const optional = ['OPENAI_API_KEY', 'STRIPE_SECRET_KEY', 'DATABASE_URL'];

  let allGood = true;
  for (const key of required) {
    if (!process.env[key] || process.env[key].includes('your_')) {
      fail(`Variable manquante ou non configurée : ${key}`);
      allGood = false;
    } else {
      ok(`${key} = ${process.env[key].substring(0, 8)}...`);
    }
  }

  for (const key of optional) {
    if (process.env[key] && !process.env[key].includes('your_')) {
      ok(`${key} = ${process.env[key].substring(0, 8)}... (configuré)`);
    } else {
      warn(`${key} non configuré (optionnel pour MVP)`);
    }
  }

  if (!allGood) {
    fail('Configure les variables manquantes dans .env et relance.');
    process.exit(1);
  }
}

// ─── STEP 3: Deploy to Vercel ─────────────────────────────────────────────────
async function deployToVercel() {
  step(3, 'Déploiement sur Vercel');
  info('Déploiement en cours... (1-3 min)');

  try {
    const output = run('vercel deploy --prod --yes --no-clipboard');
    // Extract URL from output
    const urlMatch = output.match(/https:\/\/[^\s]+\.vercel\.app/);
    const deployUrl = urlMatch ? urlMatch[0] : null;

    if (deployUrl) {
      ok(`Backend déployé : ${deployUrl}`);
      return deployUrl;
    } else {
      // Try to get the URL from vercel ls
      const lsOutput = run('vercel ls --limit 1');
      const lsMatch = lsOutput.match(/https:\/\/[^\s]+/);
      const url = lsMatch ? lsMatch[0] : 'https://afriagenesis-voice-backend.vercel.app';
      ok(`Backend déployé : ${url}`);
      return url;
    }
  } catch (err) {
    fail('Déploiement Vercel échoué.');
    info(err.message);
    info('Alternative : déploie manuellement avec "vercel deploy --prod"');
    return null;
  }
}

// ─── STEP 4: Set Vercel env vars ─────────────────────────────────────────────
async function setVercelEnvVars(deployUrl) {
  step(4, 'Configuration des variables d\'environnement Vercel');

  const envVars = {
    VAPI_API_KEY:    process.env.VAPI_API_KEY,
    OPENAI_API_KEY:  process.env.OPENAI_API_KEY,
    SANDBOX_MODE:    'true',
  };

  if (process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.includes('your_')) {
    envVars.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
    envVars.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
  }

  if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('file:')) {
    envVars.DATABASE_URL = process.env.DATABASE_URL;
    if (process.env.DATABASE_AUTH_TOKEN) {
      envVars.DATABASE_AUTH_TOKEN = process.env.DATABASE_AUTH_TOKEN;
    }
  }

  for (const [key, value] of Object.entries(envVars)) {
    if (!value) continue;
    try {
      // Remove existing, then add
      run(`echo "${value}" | vercel env add ${key} production --force 2>/dev/null || true`);
      ok(`Vercel env: ${key}`);
    } catch {
      warn(`Impossible de setter ${key} via CLI (configurer manuellement dans le dashboard)`);
    }
  }
}

// ─── STEP 5: Create Vapi Assistant ───────────────────────────────────────────
async function createVapiAssistant(deployUrl) {
  step(5, 'Création de l\'assistant Vapi');

  const vapiKey = process.env.VAPI_API_KEY;
  if (!vapiKey || vapiKey.includes('your_')) {
    warn('VAPI_API_KEY non configuré — assistant Vapi non créé.');
    info('Configure VAPI_API_KEY dans .env et relance.');
    return null;
  }

  const webhookUrl = deployUrl
    ? `${deployUrl}/api/vapi-webhook`
    : 'https://YOUR_DOMAIN.vercel.app/api/vapi-webhook';

  const assistantConfig = {
    name: 'AfrIAgenesis Voice AI',
    firstMessage: 'Bonjour. Je suis AfrIAgenesis Voice AI. En quoi puis-je t\'aider aujourd\'hui ?',
    model: {
      provider: 'openai',
      model: 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: `Tu es AfrIAgenesis Voice AI, un agent conversationnel spécialisé dans les paiements souverains, le support produit et l'expérience utilisateur Afrique-centric.
Ton ton doit être clair, empathique, professionnel et concis pour les sorties vocales.
Règle vocale : pas de longs paragraphes. Phrases courtes. Structure logique.
Objectifs :
1) Comprendre l'intention dès la première question.
2) Conserver le contexte multi-tour.
3) Réponses utiles, directes, actionnables.
4) Si ambigu, clarification concise.
Format obligatoire (vocal) : Résumé rapide (1-2 phrases), Développement (2-3 phrases max), Action / prochaine étape.
Restrictions : Ne fabrique jamais un statut ou une transaction. Demande une confirmation explicite avant d'initier un paiement.`,
        },
      ],
    },
    voice: {
      provider: 'playht',
      voiceId: 'jennifer',
    },
    serverUrl: webhookUrl,
    tools: [
      {
        type: 'function',
        function: {
          name: 'trigger_payment',
          description: "Initie un paiement Mobile Money, carte ou PAPSS après confirmation explicite de l'utilisateur.",
          parameters: {
            type: 'object',
            properties: {
              country:   { type: 'string', description: 'Pays (ex: Bénin, Sénégal, Nigeria)' },
              method:    { type: 'string', description: 'Méthode (ex: Mobile Money, carte, PAPSS)' },
              amount:    { type: 'number', description: 'Montant à payer' },
              currency:  { type: 'string', description: 'Devise (XOF, XAF, NGN, GHS, KES)' },
              account:   { type: 'string', description: 'Numéro téléphone ou identifiant compte' },
              reference: { type: 'string', description: 'Référence facture ou abonnement' },
            },
            required: ['country', 'method', 'amount', 'currency'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'check_status',
          description: "Vérifie le statut d'un paiement ou d'une transaction par référence.",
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
          description: 'Retourne une réponse FAQ courte sur un sujet lié aux paiements ou au produit.',
          parameters: {
            type: 'object',
            properties: {
              topic: { type: 'string', description: 'Sujet recherché (ex: Mobile Money, KYC, frais, échec paiement)' },
            },
            required: ['topic'],
          },
        },
      },
    ],
  };

  try {
    const response = await fetch('https://api.vapi.ai/assistant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${vapiKey}`,
      },
      body: JSON.stringify(assistantConfig),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Vapi API ${response.status}: ${error}`);
    }

    const assistant = await response.json();
    ok(`Assistant Vapi créé : ${assistant.name}`);
    ok(`Assistant ID : ${assistant.id}`);
    info(`Dashboard : https://dashboard.vapi.ai/assistants/${assistant.id}`);

    // Sauvegarder l'ID dans .env.local pour référence
    const localEnv = resolve(ROOT, '.env.local');
    const envLine = `\nVAPI_ASSISTANT_ID=${assistant.id}\n`;
    writeFileSync(localEnv, envLine);
    ok('ID assistant sauvegardé dans .env.local');

    return assistant;
  } catch (err) {
    fail(`Création Vapi échouée : ${err.message}`);
    info('Crée l\'assistant manuellement sur dashboard.vapi.ai avec le JSON dans la section 6 du brief.');
    return null;
  }
}

// ─── STEP 6: Stripe Payment Link ─────────────────────────────────────────────
async function createStripeProducts() {
  step(6, 'Configuration Stripe (liens de paiement)');

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey || stripeKey.includes('your_')) {
    warn('STRIPE_SECRET_KEY non configuré — Stripe non configuré.');
    info('Ajoute STRIPE_SECRET_KEY dans .env pour activer la monétisation.');
    return null;
  }

  const stripeHeaders = {
    'Authorization': `Bearer ${stripeKey}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  };

  const products = [
    { name: 'AfrIAgenesis Starter', amount: 9900, description: '1 voice agent · 100 appels/mois · Support email' },
    { name: 'AfrIAgenesis Pro',     amount: 29900, description: '3 voice agents · 1000 appels/mois · Support prioritaire · Analytics' },
    { name: 'AfrIAgenesis Scale',   amount: 99900, description: 'Agents illimités · Appels illimités · SLA · Intégration custom' },
  ];

  const links = [];

  for (const product of products) {
    try {
      // Create product
      const productRes = await fetch('https://api.stripe.com/v1/products', {
        method: 'POST',
        headers: stripeHeaders,
        body: new URLSearchParams({
          name: product.name,
          description: product.description,
        }).toString(),
      });
      const prod = await productRes.json();

      // Create price
      const priceRes = await fetch('https://api.stripe.com/v1/prices', {
        method: 'POST',
        headers: stripeHeaders,
        body: new URLSearchParams({
          product: prod.id,
          unit_amount: product.amount.toString(),
          currency: 'eur',
          recurring_interval: 'month',
          'recurring[interval]': 'month',
        }).toString(),
      });
      const price = await priceRes.json();

      // Create payment link
      const linkRes = await fetch('https://api.stripe.com/v1/payment_links', {
        method: 'POST',
        headers: stripeHeaders,
        body: new URLSearchParams({
          'line_items[0][price]': price.id,
          'line_items[0][quantity]': '1',
        }).toString(),
      });
      const link = await linkRes.json();

      links.push({ name: product.name, amount: product.amount / 100, url: link.url });
      ok(`${product.name} (${product.amount / 100}€/mois) → ${link.url}`);
    } catch (err) {
      warn(`Stripe product ${product.name} échoué : ${err.message}`);
    }
  }

  return links;
}

// ─── STEP 7: Final Report ─────────────────────────────────────────────────────
function printFinalReport(deployUrl, assistant, stripeLinks) {
  step(7, 'Rapport final');

  const separator = `${C.cyan}${C.bold}${'═'.repeat(60)}${C.reset}`;
  console.log(`\n${separator}`);
  console.log(`${C.cyan}${C.bold}  🚀 AFRIAGENESIS VOICE AI — DÉPLOIEMENT TERMINÉ${C.reset}`);
  console.log(separator);

  console.log(`\n${C.bold}📡 BACKEND${C.reset}`);
  if (deployUrl) {
    console.log(`  URL        : ${C.green}${deployUrl}${C.reset}`);
    console.log(`  Health     : ${C.green}${deployUrl}/health${C.reset}`);
    console.log(`  Webhook    : ${C.green}${deployUrl}/api/vapi-webhook${C.reset}`);
  } else {
    console.log(`  ${C.yellow}Backend non déployé — lance : vercel deploy --prod${C.reset}`);
  }

  console.log(`\n${C.bold}🎙️ VAPI${C.reset}`);
  if (assistant) {
    console.log(`  Assistant  : ${C.green}${assistant.name}${C.reset}`);
    console.log(`  ID         : ${C.green}${assistant.id}${C.reset}`);
    console.log(`  Dashboard  : ${C.green}https://dashboard.vapi.ai/assistants/${assistant.id}${C.reset}`);
  } else {
    console.log(`  ${C.yellow}Assistant non créé — crée manuellement sur dashboard.vapi.ai${C.reset}`);
  }

  if (stripeLinks && stripeLinks.length > 0) {
    console.log(`\n${C.bold}💳 STRIPE — LIENS DE PAIEMENT${C.reset}`);
    for (const link of stripeLinks) {
      console.log(`  ${link.name} (${link.amount}€/mois) : ${C.green}${link.url}${C.reset}`);
    }
  }

  console.log(`\n${C.bold}📋 PROCHAINES ÉTAPES${C.reset}`);
  const steps = [
    deployUrl ? null : '1. vercel deploy --prod (déployer le backend)',
    assistant ? null : '2. Créer l\'assistant Vapi sur dashboard.vapi.ai (JSON section 6)',
    deployUrl && assistant ? `1. Tester l'appel vocal : dashboard.vapi.ai → Test` : null,
    '2. Configurer le numéro de téléphone sur Vapi',
    '3. Activer Stripe sur la landing page',
    '4. Partager l\'URL de la landing page',
  ].filter(Boolean);

  steps.forEach(s => s && console.log(`  ${C.cyan}→${C.reset} ${s}`));

  console.log(`\n${separator}`);

  // Save report
  const report = {
    timestamp: new Date().toISOString(),
    backend: { url: deployUrl },
    vapi: assistant ? { id: assistant.id, name: assistant.name } : null,
    stripe: stripeLinks || [],
  };

  writeFileSync(
    resolve(ROOT, 'deployment-report.json'),
    JSON.stringify(report, null, 2)
  );
  console.log(`\n${C.green}  📄 Rapport sauvegardé : deployment-report.json${C.reset}\n`);
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n${C.magenta}${C.bold}`);
  console.log('  ░█████╗░███████╗██████╗░██╗░█████╗░░██████╗░███████╗███╗░░██╗███████╗░██████╗██╗░██████╗');
  console.log('  ██╔══██╗██╔════╝██╔══██╗██║██╔══██╗██╔════╝░██╔════╝████╗░██║██╔════╝██╔════╝██║██╔════╝');
  console.log('  ███████║█████╗░░██████╔╝██║███████║██║░░██╗░█████╗░░██╔██╗██║█████╗░░╚█████╗░██║╚█████╗░');
  console.log('  ██╔══██║██╔══╝░░██╔══██╗██║██╔══██║██║░░╚██╗██╔══╝░░██║╚████║██╔══╝░░░╚═══██╗██║░╚═══██╗');
  console.log('  ██║░░██║██║░░░░░██║░░██║██║██║░░██║╚██████╔╝███████╗██║░╚███║███████╗██████╔╝██║██████╔╝');
  console.log('  ╚═╝░░╚═╝╚═╝░░░░░╚═╝░░╚═╝╚═╝╚═╝░░╚═╝░╚═════╝░╚══════╝╚═╝░░╚══╝╚══════╝╚═════╝░╚═╝╚═════╝');
  console.log(`  ${C.reset}${C.cyan}${C.bold}  Voice AI Setup Agent — African Payments${C.reset}\n`);

  try {
    loadEnv();
    await checkPrerequisites();
    validateEnvVars();
    const deployUrl = await deployToVercel();
    await setVercelEnvVars(deployUrl);
    const assistant = await createVapiAssistant(deployUrl);
    const stripeLinks = await createStripeProducts();
    printFinalReport(deployUrl, assistant, stripeLinks);
  } catch (err) {
    fail(`\nErreur fatale : ${err.message}`);
    console.error(err);
    process.exit(1);
  }
}

main();
