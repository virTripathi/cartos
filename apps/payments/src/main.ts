import express from 'express'
import Stripe from 'stripe'
import { requireEnv, optionalEnv } from '@cartos/utils'
import { createCheckoutSession, createPaymentIntent, createPaymentLink } from './stripe/createPaymentLink'
import { PaymentsStore } from './store/paymentsStore'
import type { PaymentStatus } from './domain'

const stripeSecret = optionalEnv('STRIPE_SECRET_KEY', '')
const stripe = stripeSecret ? new Stripe(stripeSecret) : null
const store = new PaymentsStore()
const usageBillingRules = parseUsageBillingRules(optionalEnv('USAGE_BILLING_RULES_JSON', '{}'))

const app = express()

const healthPayload = { ok: true as const, service: '@cartos/payments' }
app.get('/health', (_req, res) => res.json(healthPayload))
app.get('/__cartos/health', (_req, res) => res.json(healthPayload))

app.post('/payment-intents', express.json(), (req, res, next) => {
  void (async () => {
    if (!stripe) {
      res.status(501).json({ ok: false, error: 'Stripe is not configured (missing STRIPE_SECRET_KEY).' })
      return
    }

    const body = req.body as {
      amount?: number
      currency?: string
      metadata?: unknown
      userId?: string
      campaignId?: string
      productId?: string
      correlationId?: string
    }
    if (!isValidAmount(body.amount)) {
      res.status(400).json({ ok: false, error: 'amount must be a positive integer (smallest currency unit).' })
      return
    }
    const currency = normalizeCurrency(body.currency)
    if (!currency) {
      res.status(400).json({ ok: false, error: 'currency must be a 3-letter code (e.g. usd).' })
      return
    }
    const metadata = parseMetadata(body.metadata)
    const idempotencyKey = parseIdempotencyKey(req.header('x-idempotency-key'))
    if (idempotencyKey) {
      const existing = store.getTransactionByIdempotencyKey(idempotencyKey)
      if (existing && existing.stripePaymentIntentId) {
        const existingIntent = await stripe.paymentIntents.retrieve(existing.stripePaymentIntentId)
        res.json({
          ok: true,
          duplicate: true,
          transactionId: existing.transactionId,
          paymentIntentId: existingIntent.id,
          clientSecret: existingIntent.client_secret,
          status: existing.status,
        })
        return
      }
    }

    const paymentIntent = await createPaymentIntent(stripe, {
      amount: body.amount,
      currency,
      metadata,
    })

    const transaction = store.createTransaction({
      source: 'payment_intent',
      provider: 'stripe',
      amount: body.amount,
      currency,
      status: mapPaymentIntentStatus(paymentIntent.status),
      correlationId: body.correlationId,
      userId: body.userId,
      campaignId: body.campaignId,
      productId: body.productId,
      metadata,
      stripePaymentIntentId: paymentIntent.id,
      idempotencyKey,
    })

    res.status(201).json({
      ok: true,
      transactionId: transaction.transactionId,
      paymentIntentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      status: transaction.status,
    })
  })().catch(next)
})

app.post('/checkout-sessions', express.json(), (req, res, next) => {
  void (async () => {
    if (!stripe) {
      res.status(501).json({ ok: false, error: 'Stripe is not configured (missing STRIPE_SECRET_KEY).' })
      return
    }

    const body = req.body as {
      priceId?: string
      quantity?: number
      metadata?: unknown
      userId?: string
      campaignId?: string
      productId?: string
      correlationId?: string
      successUrl?: string
      cancelUrl?: string
      amount?: number
      currency?: string
    }
    if (!body.priceId) {
      res.status(400).json({ ok: false, error: 'priceId is required.' })
      return
    }
    const quantity = typeof body.quantity === 'number' && body.quantity > 0 ? Math.floor(body.quantity) : 1
    const metadata = parseMetadata(body.metadata)
    const successUrl = body.successUrl ?? optionalEnv('STRIPE_SUCCESS_URL', 'https://example.com/success')
    const cancelUrl = body.cancelUrl ?? optionalEnv('STRIPE_CANCEL_URL', 'https://example.com/cancel')

    const session = await createCheckoutSession(stripe, {
      priceId: body.priceId,
      quantity,
      metadata,
      correlationId: body.correlationId,
      successUrl,
      cancelUrl,
    })

    const amount = isValidAmount(body.amount) ? body.amount : 0
    const currency = normalizeCurrency(body.currency) ?? 'usd'
    const transaction = store.createTransaction({
      source: 'checkout_session',
      provider: 'stripe',
      amount,
      currency,
      status: 'pending',
      correlationId: body.correlationId,
      userId: body.userId,
      campaignId: body.campaignId,
      productId: body.productId,
      metadata,
      stripeCheckoutSessionId: session?.id,
      stripePaymentIntentId:
        typeof session?.payment_intent === 'string' ? session.payment_intent : (session?.payment_intent?.id ?? undefined),
    })

    res.status(201).json({
      ok: true,
      transactionId: transaction.transactionId,
      checkoutSessionId: session.id,
      paymentIntentId: transaction.stripePaymentIntentId,
      url: session.url,
    })
  })().catch(next)
})

app.post('/payment-links', express.json(), (req, res, next) => {
  void (async () => {
    if (!stripe) {
      res.status(501).json({ ok: false, error: 'Stripe is not configured (missing STRIPE_SECRET_KEY).' })
      return
    }

    const body = req.body as {
      priceId?: string
      quantity?: number
      metadata?: unknown
      userId?: string
      campaignId?: string
      productId?: string
      correlationId?: string
    }
    if (!body.priceId) {
      res.status(400).json({ ok: false, error: 'priceId is required.' })
      return
    }
    const quantity = typeof body.quantity === 'number' && body.quantity > 0 ? Math.floor(body.quantity) : 1
    const metadata = parseMetadata(body.metadata)

    const link = await createPaymentLink(stripe, {
      priceId: body.priceId,
      quantity,
      metadata,
    })

    const transaction = store.createTransaction({
      source: 'payment_link',
      provider: 'stripe',
      amount: 0,
      currency: 'usd',
      status: 'pending',
      correlationId: body.correlationId,
      userId: body.userId,
      campaignId: body.campaignId,
      productId: body.productId,
      metadata,
      stripePaymentLinkId: link.id,
    })

    res.status(201).json({ ok: true, transactionId: transaction.transactionId, paymentLinkId: link.id, url: link.url })
  })().catch(next)
})

app.post(
  '/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  (req, res, next) => {
    void (async () => {
      if (!stripe) {
        res.status(501).send('stripe not configured')
        return
      }

      const webhookSecret = requireEnv('STRIPE_WEBHOOK_SECRET')
      const signature = req.header('stripe-signature')
      if (!signature) {
        res.status(400).send('missing stripe-signature')
        return
      }

      const event = stripe.webhooks.constructEvent(req.body as Buffer, signature, webhookSecret)
      if (!store.markWebhookEventProcessed(event.id)) {
        res.status(200).json({ received: true, duplicate: true })
        return
      }

      await applyStripeEventToStore(stripe, event)
      console.log('[payments] stripe webhook', { type: event.type, id: event.id, applied: true })
      res.json({ received: true, duplicate: false })
    })().catch(next)
  },
)

app.get('/transactions', (req, res) => {
  const status = parsePaymentStatus(req.query.status)
  const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined
  const records = store.listTransactions({
    userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
    campaignId: typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined,
    productId: typeof req.query.productId === 'string' ? req.query.productId : undefined,
    status,
    limit: Number.isFinite(limit) ? limit : undefined,
  })
  res.json({ ok: true, count: records.length, transactions: records })
})

app.get('/transactions/:transactionId', (req, res) => {
  const transaction = store.getTransactionById(req.params.transactionId)
  if (!transaction) {
    res.status(404).json({ ok: false, error: 'Transaction not found.' })
    return
  }
  res.json({ ok: true, transaction })
})

app.post('/refunds', express.json(), (req, res, next) => {
  void (async () => {
    if (!stripe) {
      res.status(501).json({ ok: false, error: 'Stripe is not configured (missing STRIPE_SECRET_KEY).' })
      return
    }

    const body = req.body as {
      transactionId?: string
      paymentIntentId?: string
      amount?: number
      reason?: Stripe.RefundCreateParams.Reason
    }

    const transaction =
      (body.transactionId ? store.getTransactionById(body.transactionId) : undefined) ??
      (body.paymentIntentId ? store.getTransactionByStripePaymentIntentId(body.paymentIntentId) : undefined)
    if (!transaction?.stripePaymentIntentId) {
      res.status(404).json({ ok: false, error: 'No transaction with a Stripe payment intent was found.' })
      return
    }

    const refund = await stripe.refunds.create({
      payment_intent: transaction.stripePaymentIntentId,
      amount: isValidAmount(body.amount) ? body.amount : undefined,
      reason: body.reason,
    })

    const updated = store.updateTransaction(transaction.transactionId, {
      status: 'processing',
      stripeRefundId: refund.id,
      source: 'refund',
    })

    res.status(201).json({
      ok: true,
      refundId: refund.id,
      status: updated?.status ?? 'processing',
      transactionId: transaction.transactionId,
    })
  })().catch(next)
})

app.post('/usage/events', express.json(), (req, res) => {
  const body = req.body as {
    metric?: string
    units?: number
    customerId?: string
    subscriptionItemId?: string
    timestamp?: number
    metadata?: unknown
  }
  if (!body.metric || typeof body.metric !== 'string') {
    res.status(400).json({ ok: false, error: 'metric is required.' })
    return
  }
  if (!body.customerId || !body.subscriptionItemId) {
    res.status(400).json({ ok: false, error: 'customerId and subscriptionItemId are required.' })
    return
  }
  if (typeof body.units !== 'number' || !Number.isFinite(body.units) || body.units <= 0) {
    res.status(400).json({ ok: false, error: 'units must be a positive number.' })
    return
  }
  const units = body.units
  const multiplier = usageBillingRules[body.metric] ?? 1
  const usageEvent = store.createUsageEvent({
    metric: body.metric,
    units,
    billableUnits: Math.ceil(units * multiplier),
    customerId: body.customerId,
    subscriptionItemId: body.subscriptionItemId,
    timestamp:
      typeof body.timestamp === 'number' && Number.isFinite(body.timestamp)
        ? Math.floor(body.timestamp)
        : Math.floor(Date.now() / 1000),
    metadata: parseMetadata(body.metadata),
  })

  res.status(201).json({ ok: true, usageEvent })
})

app.post('/usage/sync', express.json(), (req, res, next) => {
  void (async () => {
    if (!stripe) {
      res.status(501).json({ ok: false, error: 'Stripe is not configured (missing STRIPE_SECRET_KEY).' })
      return
    }

    const body = req.body as { customerId?: string; subscriptionItemId?: string }
    const pending = store
      .listUsageEvents(false)
      .filter((event) => (body.customerId ? event.customerId === body.customerId : true))
      .filter((event) => (body.subscriptionItemId ? event.subscriptionItemId === body.subscriptionItemId : true))

    let synced = 0
    for (const event of pending) {
      await stripe.subscriptionItems.createUsageRecord(event.subscriptionItemId, {
        quantity: event.billableUnits,
        timestamp: event.timestamp,
        action: 'increment',
      })
      store.markUsageEventSynced(event.usageEventId)
      synced += 1
    }

    res.json({ ok: true, synced })
  })().catch(next)
})

app.get('/usage/summary', (req, res) => {
  const includeSynced = String(req.query.includeSynced ?? 'false') === 'true'
  const events = store.listUsageEvents(includeSynced)
  res.json({
    ok: true,
    summary: store.getUsageSummary(),
    events,
  })
})

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[payments] error', err)
  const message = err instanceof Error ? err.message : 'Internal error'
  res.status(500).json({ ok: false, error: message })
})

const port = Number(process.env.PORT ?? 3004)
app.listen(port, () => {
  console.log(`payments listening on :${port}`)
})

function isValidAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isInteger(amount) && amount > 0
}

function normalizeCurrency(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.toLowerCase().trim()
  return /^[a-z]{3}$/.test(normalized) ? normalized : undefined
}

function parseMetadata(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  const metadata: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
      metadata[key] = String(raw)
    }
  }
  return metadata
}

function parseIdempotencyKey(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const key = value.trim()
  return key.length > 0 ? key : undefined
}

function parsePaymentStatus(value: unknown): PaymentStatus | undefined {
  if (typeof value !== 'string') return undefined
  const allowed: PaymentStatus[] = [
    'pending',
    'processing',
    'requires_action',
    'succeeded',
    'failed',
    'canceled',
    'refunded',
    'partially_refunded',
    'disputed',
  ]
  return allowed.includes(value as PaymentStatus) ? (value as PaymentStatus) : undefined
}

function parseUsageBillingRules(raw: string): Record<string, number> {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([, value]) => typeof value === 'number' && value > 0)
        .map(([key, value]) => [key, value as number]),
    )
  } catch {
    return {}
  }
}

function mapPaymentIntentStatus(status: Stripe.PaymentIntent.Status): PaymentStatus {
  switch (status) {
    case 'succeeded':
      return 'succeeded'
    case 'processing':
      return 'processing'
    case 'requires_action':
    case 'requires_confirmation':
    case 'requires_capture':
    case 'requires_payment_method':
      return 'requires_action'
    case 'canceled':
      return 'canceled'
    default:
      return 'pending'
  }
}

async function applyStripeEventToStore(stripeClient: Stripe, event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'payment_intent.succeeded':
    case 'payment_intent.processing':
    case 'payment_intent.payment_failed':
    case 'payment_intent.canceled':
    case 'payment_intent.requires_action': {
      const payload = event.data.object as Stripe.PaymentIntent
      const existing = store.getTransactionByStripePaymentIntentId(payload.id)
      if (!existing) {
        store.createTransaction({
          source: 'payment_intent',
          provider: 'stripe',
          amount: payload.amount,
          currency: payload.currency,
          status: mapPaymentIntentStatus(payload.status),
          metadata: payload.metadata ?? {},
          stripePaymentIntentId: payload.id,
        })
        return
      }
      store.updateTransaction(existing.transactionId, {
        status: mapPaymentIntentStatus(payload.status),
        stripeChargeId: typeof payload.latest_charge === 'string' ? payload.latest_charge : existing.stripeChargeId,
      })
      return
    }
    case 'checkout.session.completed':
    case 'checkout.session.expired': {
      const payload = event.data.object as Stripe.Checkout.Session
      const status: PaymentStatus = payload.status === 'complete' ? 'succeeded' : 'canceled'
      const existingBySession = store.getTransactionByStripeCheckoutSessionId(payload.id)
      const paymentIntentId =
        typeof payload.payment_intent === 'string' ? payload.payment_intent : (payload.payment_intent?.id ?? undefined)
      const existingByIntent = paymentIntentId ? store.getTransactionByStripePaymentIntentId(paymentIntentId) : undefined
      const existing = existingBySession ?? existingByIntent
      if (!existing) {
        store.createTransaction({
          source: 'checkout_session',
          provider: 'stripe',
          amount: payload.amount_total ?? 0,
          currency: payload.currency ?? 'usd',
          status,
          metadata: payload.metadata ?? {},
          stripeCheckoutSessionId: payload.id,
          stripePaymentIntentId: paymentIntentId,
          stripePaymentLinkId:
            typeof payload.payment_link === 'string' ? payload.payment_link : (payload.payment_link?.id ?? undefined),
        })
        return
      }
      store.updateTransaction(existing.transactionId, {
        status,
        amount: payload.amount_total ?? existing.amount,
        currency: payload.currency ?? existing.currency,
        stripeCheckoutSessionId: payload.id,
        stripePaymentIntentId: paymentIntentId ?? existing.stripePaymentIntentId,
      })
      return
    }
    case 'charge.refunded': {
      const payload = event.data.object as Stripe.Charge
      const paymentIntentId =
        typeof payload.payment_intent === 'string' ? payload.payment_intent : payload.payment_intent?.id
      if (!paymentIntentId) return
      const existing = store.getTransactionByStripePaymentIntentId(paymentIntentId)
      if (!existing) return
      const refundedAmount = payload.amount_refunded ?? existing.refundedAmount
      store.updateTransaction(existing.transactionId, {
        refundedAmount,
        status: refundedAmount >= existing.amount ? 'refunded' : 'partially_refunded',
        stripeChargeId: payload.id,
      })
      return
    }
    case 'charge.dispute.created':
    case 'charge.dispute.closed': {
      const payload = event.data.object as Stripe.Dispute
      const charge = await stripeClient.charges.retrieve(payload.charge as string)
      const paymentIntentId =
        typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
      if (!paymentIntentId) return
      const existing = store.getTransactionByStripePaymentIntentId(paymentIntentId)
      if (!existing) return
      store.updateTransaction(existing.transactionId, {
        status: event.type === 'charge.dispute.created' ? 'disputed' : existing.status,
        disputeStatus: payload.status,
      })
      return
    }
    case 'refund.created':
    case 'refund.updated': {
      const payload = event.data.object as Stripe.Refund
      const paymentIntentId =
        typeof payload.payment_intent === 'string' ? payload.payment_intent : payload.payment_intent?.id
      if (!paymentIntentId) return
      const existing = store.getTransactionByStripePaymentIntentId(paymentIntentId)
      if (!existing) return
      const refundedAmount = existing.refundedAmount + payload.amount
      store.updateTransaction(existing.transactionId, {
        stripeRefundId: payload.id,
        refundedAmount,
        status: refundedAmount >= existing.amount ? 'refunded' : 'partially_refunded',
      })
      return
    }
    default:
      return
  }
}
