/**
 * api/create-checkout.js — Vercel Serverless Function
 * POST /api/create-checkout
 *
 * Crée une session Stripe Checkout pour les abonnements.
 * Appelé par la landing page quand un client choisit un plan.
 */

const PLANS = {
  starter: {
    name: 'AfrIAgenesis Starter',
    amount: 9900,  // €99.00 en centimes
    currency: 'eur',
    interval: 'month',
    description: '1 voice agent · 100 appels/mois',
  },
  pro: {
    name: 'AfrIAgenesis Pro',
    amount: 29900, // €299.00 en centimes
    currency: 'eur',
    interval: 'month',
    description: '3 voice agents · 1000 appels/mois · Analytics',
  },
  scale: {
    name: 'AfrIAgenesis Scale',
    amount: 99900, // €999.00 en centimes
    currency: 'eur',
    interval: 'month',
    description: 'Agents illimités · SLA · Support dédié',
  },
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return res.status(500).json({ error: 'Stripe not configured. Add STRIPE_SECRET_KEY to env.' });
  }

  const { plan, email, success_url, cancel_url } = req.body || {};

  if (!plan || !PLANS[plan]) {
    return res.status(400).json({
      error: `Plan invalide : ${plan}. Plans disponibles : ${Object.keys(PLANS).join(', ')}`,
    });
  }

  const planConfig = PLANS[plan];
  const baseUrl = req.headers.origin || `https://${req.headers.host}`;

  try {
    // ── 1. Créer le produit Stripe (si pas déjà existant via setup.js) ──────
    const productRes = await fetch('https://api.stripe.com/v1/products', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        name: planConfig.name,
        description: planConfig.description,
      }).toString(),
    });
    const product = await productRes.json();
    if (product.error) throw new Error(product.error.message);

    // ── 2. Créer le prix récurrent ─────────────────────────────────────────
    const priceRes = await fetch('https://api.stripe.com/v1/prices', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        product: product.id,
        unit_amount: planConfig.amount.toString(),
        currency: planConfig.currency,
        'recurring[interval]': planConfig.interval,
      }).toString(),
    });
    const price = await priceRes.json();
    if (price.error) throw new Error(price.error.message);

    // ── 3. Créer la session Checkout ─────────────────────────────────────────
    const sessionBody = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': price.id,
      'line_items[0][quantity]': '1',
      success_url: success_url || `${baseUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancel_url || `${baseUrl}/#pricing`,
      'subscription_data[trial_period_days]': '7',
      'billing_address_collection': 'auto',
    });

    if (email) sessionBody.append('customer_email', email);

    const sessionRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: sessionBody.toString(),
    });

    const session = await sessionRes.json();
    if (session.error) throw new Error(session.error.message);

    return res.status(200).json({
      checkout_url: session.url,
      session_id:   session.id,
      plan:         plan,
      trial_days:   7,
    });

  } catch (err) {
    console.error('[create-checkout] Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
