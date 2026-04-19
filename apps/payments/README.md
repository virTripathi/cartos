# Payments (`payments`)

Stripe-focused microservice for **payment intents**, **checkout sessions/payment links**, **webhook ingestion**, **refund/dispute handling**, and **usage-based billing sync**.

## Endpoints

- `POST /payment-intents` (JSON): create payment intent and return `clientSecret`
- `POST /checkout-sessions` (JSON): create Stripe-hosted checkout session
- `POST /payment-links` (JSON): create reusable Stripe payment link
- `POST /webhooks/stripe` (raw body): verify signature + idempotent event processing
- `GET /transactions`: list transactions with optional filters (`userId`, `campaignId`, `productId`, `status`, `limit`)
- `GET /transactions/:transactionId`: transaction details
- `POST /refunds`: full/partial refunds via payment intent
- `POST /usage/events`: record usage events for metered billing
- `POST /usage/sync`: push pending usage records to Stripe metered subscription items
- `GET /usage/summary`: usage totals and pending sync state

## Run locally

1. Copy `.env.example` to `.env` and set Stripe secrets.
2. From repo root:

```bash
npm run dev --workspace=@cartos/payments
```
