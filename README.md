# AfrIAgenesis Voice Backend

Backend HTTP pour l'agent vocal **AfrIAgenesis Voice AI** — paiements souverains africains.

**Stack :** Node.js 18+ (zero external dependencies) · Vercel Serverless · In-memory store (MVP) · Turso (prod)

---

## Démarrage rapide (local)

```bash
git clone https://github.com/afriagenesis/voice-backend
cd afriagenesis-voice-backend

# Démarrer le serveur
node server.js

# OU avec hot reload
node --watch server.js
```

Serveur disponible sur `http://localhost:3000`

---

## Tests

```bash
node test/run-tests.js
# → 21/21 tests passés
```

---

## Endpoints

### POST /api/trigger-payment
Initie un paiement Mobile Money / carte / PAPSS.

```bash
curl -X POST http://localhost:3000/api/trigger-payment \
  -H "Content-Type: application/json" \
  -d '{
    "country": "Bénin",
    "method": "Mobile Money",
    "amount": 5000,
    "currency": "XOF",
    "account": "+22997000000",
    "reference": "ABO-2026-0042"
  }'
```

**Réponse :**
```json
{
  "status": "pending",
  "transaction_id": "txn_a1b2c3d4e5f6",
  "reference": "ABO-2026-0042",
  "message": "Paiement de 5000 XOF initié via Mobile Money. Confirmation en cours.",
  "created_at": "2026-04-09T12:00:00.000Z"
}
```

---

### POST /api/check-status
Vérifie le statut par `transaction_id` ou `reference`.

```bash
curl -X POST http://localhost:3000/api/check-status \
  -H "Content-Type: application/json" \
  -d '{"reference": "txn_a1b2c3d4e5f6"}'
```

**Statuts possibles :** `pending` · `success` · `failed` · `cancelled` · `refunded`

---

### POST /api/get-faq
Réponse FAQ par matching mot-clé.

```bash
curl -X POST http://localhost:3000/api/get-faq \
  -H "Content-Type: application/json" \
  -d '{"topic": "Mobile Money"}'
```

---

### POST /api/vapi-webhook
Webhook principal Vapi — route tous les tool calls.

```bash
# Simuler un appel Vapi
curl -X POST http://localhost:3000/api/vapi-webhook \
  -H "Content-Type: application/json" \
  -d '{
    "message": {
      "type": "function-call",
      "functionCall": {
        "name": "trigger_payment",
        "parameters": {
          "country": "Sénégal",
          "method": "Wave",
          "amount": 15000,
          "currency": "XOF"
        }
      }
    }
  }'
```

---

## Déploiement Vercel

### 1. Prérequis
- Compte Vercel (gratuit) : https://vercel.com
- Vercel CLI : `npm install -g vercel`

### 2. Deploy

```bash
# Login Vercel
vercel login

# Premier déploiement
vercel deploy --prod

# Copier l'URL affiché, ex: https://afriagenesis-voice-backend.vercel.app
```

### 3. Variables d'environnement Vercel

Dans le dashboard Vercel → Settings → Environment Variables :

| Variable | Valeur | Requis |
|----------|--------|--------|
| `VAPI_API_KEY` | ta clé Vapi | ✅ |
| `OPENAI_API_KEY` | ta clé OpenAI | ✅ |
| `SANDBOX_MODE` | `true` | ✅ |
| `DATABASE_URL` | vide (in-memory MVP) | ❌ |

### 4. Configuration Vapi

Dans le **Vapi Dashboard** (https://dashboard.vapi.ai) :

1. **New Assistant** → coller le JSON de la section config
2. Remplacer `serverUrl` par ton URL Vercel :
   ```
   https://afriagenesis-voice-backend.vercel.app/api/vapi-webhook
   ```
3. Configurer la voix ElevenLabs (voiceId dans la config)
4. **Test** → appel entrant

---

## Architecture

```
afriagenesis-voice-backend/
├── api/                        # Vercel Serverless Functions
│   ├── trigger-payment.js      # POST /api/trigger-payment
│   ├── check-status.js         # POST /api/check-status
│   ├── get-faq.js              # POST /api/get-faq
│   └── vapi-webhook.js         # POST /api/vapi-webhook (router)
│
├── lib/
│   ├── db.js                   # In-memory store (→ Turso en prod)
│   ├── handlers.js             # Business logic (partagé Express + Vercel)
│   ├── validators.js           # Validation des inputs
│   └── faq-data.json          # 14 entrées FAQ (extensible)
│
├── test/
│   └── run-tests.js           # 21 tests automatisés (zero deps)
│
├── server.js                   # Serveur local (Node.js built-in http)
├── package.json                # Zero dependencies (Node 18+)
├── vercel.json                 # Config Vercel
└── .env.example               # Toutes les variables documentées
```

---

## Passage en production

### Base de données persistante (Turso)

```bash
# 1. Créer une DB Turso gratuite
npx turso auth login
npx turso db create afriagenesis-voice
npx turso db show afriagenesis-voice  # → récupérer l'URL

# 2. Générer un token
npx turso db tokens create afriagenesis-voice

# 3. Ajouter dans Vercel
#    DATABASE_URL=libsql://afriagenesis-voice-xxx.turso.io
#    DATABASE_AUTH_TOKEN=ton_token

# 4. Installer le client (décommenter dans db.js)
npm install @libsql/client
```

### Intégration Orange Money (sandbox)

```bash
# Variables à ajouter dans .env
ORANGE_MONEY_API_KEY=ton_key
ORANGE_MONEY_API_SECRET=ton_secret
ORANGE_MONEY_BASE_URL=https://api.orange.com/orange-money-webpay/dev/v1

# Dans lib/handlers.js → remplacer simulatePaymentSuccess()
# par l'appel réel à l'API Orange Money
```

---

## Devises supportées

`XOF` · `XAF` · `NGN` · `GHS` · `KES` · `USD` · `EUR`

## Pays MVP

Bénin · Sénégal · Côte d'Ivoire · Nigeria · Ghana · Kenya

---

## Checklist de lancement

- [x] 3 endpoints fonctionnels (testés)
- [x] Webhook Vapi route vers les bonnes fonctions
- [x] Transactions créées et statut vérifiable
- [x] FAQ retourne des réponses pertinentes (14 topics)
- [x] Simulation sandbox (pending → success après 3s)
- [x] Zero dépendances npm (Node 18+ built-in)
- [ ] Déploiement Vercel (URL publique)
- [ ] Assistant Vapi créé et configuré
- [ ] Test appel vocal entrant

---

*AfrIAgenesis © 2026 — Paiements souverains africains*
