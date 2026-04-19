# Payments & Checkout Implementation

This document explains what was implemented for `SCRUM-10` and how developers can use and extend it.

## Scope Delivered

`apps/payments` now includes:

- Stripe payment intent creation
- Stripe hosted checkout session creation
- Stripe payment link creation
- Stripe webhook verification and idempotent event processing
- Transaction storage and history APIs
- Refund and dispute lifecycle handling
- Usage-based metering and Stripe usage sync

## Story-to-Implementation Mapping

### SCRUM-70: Payment intent creation

- Endpoint: `POST /payment-intents`
- Validates `amount` (positive integer in smallest currency unit)
- Validates `currency` (3-letter code)
- Returns `clientSecret` to caller
- Stores transaction with metadata and optional idempotency key

### SCRUM-71: Checkout sessions and payment links

- Endpoint: `POST /checkout-sessions`
- Endpoint: `POST /payment-links`
- Supports metadata and correlation IDs
- Supports custom success/cancel URLs (or env defaults)
- Persists related transaction records

### SCRUM-72: Webhook handling

- Endpoint: `POST /webhooks/stripe` (raw body)
- Verifies Stripe signature using `STRIPE_WEBHOOK_SECRET`
- De-duplicates events by Stripe event ID
- Processes key async events:
  - `payment_intent.*`
  - `checkout.session.*`
  - `charge.refunded`
  - `charge.dispute.*`
  - `refund.*`

### SCRUM-73: Payment history and transaction management

- Endpoint: `GET /transactions`
- Endpoint: `GET /transactions/:transactionId`
- In-memory transaction store with indexes:
  - idempotency key -> transaction
  - payment intent -> transaction
  - checkout session -> transaction
  - payment link -> transaction

### SCRUM-74: Refund and dispute handling

- Endpoint: `POST /refunds`
- Creates full/partial refunds via Stripe API
- Webhook-driven reconciliation updates transaction state
- Tracks dispute status in transaction record

### SCRUM-75: Usage-based billing integration

- Endpoint: `POST /usage/events`
- Endpoint: `POST /usage/sync`
- Endpoint: `GET /usage/summary`
- Supports configurable metric multipliers through `USAGE_BILLING_RULES_JSON`
- Syncs usage to Stripe subscription item usage records

## Environment Variables

In `apps/payments/.env`:

- `PORT` (default `3004`)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_SUCCESS_URL`
- `STRIPE_CANCEL_URL`
- `USAGE_BILLING_RULES_JSON` (JSON map, e.g. `{"api_call":1,"workflow":5}`)

## API Quick Reference

### Create payment intent

- `POST /payment-intents`
- Body example:
  - `amount`: `4999`
  - `currency`: `"usd"`
  - `metadata`: `{ "campaignId": "cmp_1" }`
  - `userId`, `campaignId`, `productId`, `correlationId` optional
- Optional header:
  - `x-idempotency-key: your-stable-key`

### Create checkout session

- `POST /checkout-sessions`
- Body:
  - `priceId` required
  - `quantity`, `metadata`, `successUrl`, `cancelUrl`, entity links optional

### Create payment link

- `POST /payment-links`
- Body:
  - `priceId` required
  - `quantity`, `metadata`, entity links optional

### Stripe webhook

- `POST /webhooks/stripe`
- Must be sent with Stripe raw payload and `stripe-signature` header.

### Transactions

- `GET /transactions?userId=...&campaignId=...&productId=...&status=...&limit=...`
- `GET /transactions/:transactionId`

### Refunds

- `POST /refunds`
- Body:
  - `transactionId` or `paymentIntentId`
  - optional `amount` for partial refund

### Usage billing

- `POST /usage/events` to record billable usage
- `POST /usage/sync` to push unsynced usage to Stripe
- `GET /usage/summary` to view totals and pending events

## Verification Status

Cross-verification completed with the following checks:

- Source inspection confirms all required endpoints and event handlers are present.
- `npm run build --workspace=@cartos/payments` passes.
- `SCRUM-70` through `SCRUM-75` and parent `SCRUM-10` are in `Done` status in Jira.

## Current Limitation

- Transaction and usage stores are currently in-memory for this service.
- Data resets on process restart.
- A persistent database-backed store should be introduced before production rollout.

