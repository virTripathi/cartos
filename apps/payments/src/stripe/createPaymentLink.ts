/* eslint-disable @typescript-eslint/consistent-type-imports -- Stripe's default export is a class; we need `typeof` for typing */
import Stripe from 'stripe'

type PaymentLinkInput = {
  priceId: string
  quantity?: number
  metadata?: Record<string, string>
}

type CheckoutSessionInput = {
  priceId: string
  quantity?: number
  metadata?: Record<string, string>
  correlationId?: string
  successUrl: string
  cancelUrl: string
}

type PaymentIntentInput = {
  amount: number
  currency: string
  metadata?: Record<string, string>
}

export async function createCheckoutSession(
  stripe: InstanceType<typeof Stripe>,
  input: CheckoutSessionInput,
): Promise<Stripe.Checkout.Session> {
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price: input.priceId, quantity: input.quantity ?? 1 }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata: input.metadata,
    client_reference_id: input.correlationId,
  })

  if (!session.url) throw new Error('Stripe Checkout session did not return a URL')
  return session
}

export async function createPaymentLink(
  stripe: InstanceType<typeof Stripe>,
  input: PaymentLinkInput,
): Promise<{ id: string; url: string }> {
  const paymentLink = await stripe.paymentLinks.create({
    line_items: [{ price: input.priceId, quantity: input.quantity ?? 1 }],
    metadata: input.metadata,
  })

  return { id: paymentLink.id, url: paymentLink.url }
}

export async function createPaymentIntent(
  stripe: InstanceType<typeof Stripe>,
  input: PaymentIntentInput,
): Promise<Stripe.PaymentIntent> {
  return stripe.paymentIntents.create({
    amount: input.amount,
    currency: input.currency,
    metadata: input.metadata,
    automatic_payment_methods: { enabled: true },
  })
}
