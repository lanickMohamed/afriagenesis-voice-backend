/**
 * lib/validators.js — AfrIAgenesis Voice Backend
 * Validation des inputs pour les 3 endpoints.
 */

const SUPPORTED_CURRENCIES = ['XOF', 'XAF', 'NGN', 'GHS', 'KES', 'USD', 'EUR'];

const SUPPORTED_COUNTRIES = [
  'Bénin', 'Benin',
  'Sénégal', 'Senegal',
  "Côte d'Ivoire", 'Cote d\'Ivoire',
  'Nigeria',
  'Ghana',
  'Kenya',
  'Cameroun', 'Cameroon',
];

const SUPPORTED_METHODS = [
  'Mobile Money', 'mobile money', 'MoMo', 'momo',
  'Carte', 'carte', 'Card', 'card',
  'PAPSS', 'papss',
  'Wave', 'wave',
  'Orange Money', 'orange money',
];

/**
 * Valide le body de /trigger-payment.
 * @param {Object} body
 * @returns {{ valid: boolean, error?: string, code?: number }}
 */
export function validateTriggerPayment(body) {
  const { country, method, amount, currency } = body;

  // Champs requis
  const missing = [];
  if (!country) missing.push('country');
  if (!method) missing.push('method');
  if (amount === undefined || amount === null) missing.push('amount');
  if (!currency) missing.push('currency');

  if (missing.length > 0) {
    return {
      valid: false,
      code: 400,
      error: `Champs manquants : ${missing.join(', ')}`,
    };
  }

  // Montant valide
  if (typeof amount !== 'number' || amount <= 0) {
    return {
      valid: false,
      code: 422,
      error: 'Le montant doit être un nombre positif.',
    };
  }

  // Devise supportée
  if (!SUPPORTED_CURRENCIES.includes(currency.toUpperCase())) {
    return {
      valid: false,
      code: 422,
      error: `Devise non supportée : ${currency}. Devises acceptées : ${SUPPORTED_CURRENCIES.join(', ')}`,
    };
  }

  return { valid: true };
}

/**
 * Valide le body de /check-status.
 * @param {Object} body
 * @returns {{ valid: boolean, error?: string, code?: number }}
 */
export function validateCheckStatus(body) {
  if (!body.reference || typeof body.reference !== 'string' || body.reference.trim() === '') {
    return {
      valid: false,
      code: 400,
      error: 'Le champ "reference" est requis.',
    };
  }
  return { valid: true };
}

/**
 * Valide le body de /get-faq.
 * @param {Object} body
 * @returns {{ valid: boolean, error?: string, code?: number }}
 */
export function validateGetFaq(body) {
  if (!body.topic || typeof body.topic !== 'string' || body.topic.trim() === '') {
    return {
      valid: false,
      code: 400,
      error: 'Le champ "topic" est requis.',
    };
  }
  return { valid: true };
}

export { SUPPORTED_CURRENCIES, SUPPORTED_COUNTRIES, SUPPORTED_METHODS };
