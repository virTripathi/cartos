export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'requires_action'
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'refunded'
  | 'partially_refunded'
  | 'disputed'

export type TransactionSource = 'payment_intent' | 'checkout_session' | 'payment_link' | 'refund'

export type TransactionRecord = {
  transactionId: string
  source: TransactionSource
  provider: 'stripe'
  amount: number
  currency: string
  status: PaymentStatus
  correlationId?: string
  userId?: string
  campaignId?: string
  productId?: string
  metadata: Record<string, string>
  stripePaymentIntentId?: string
  stripeCheckoutSessionId?: string
  stripePaymentLinkId?: string
  stripeChargeId?: string
  stripeRefundId?: string
  refundedAmount: number
  disputeStatus?: string
  createdAt: string
  updatedAt: string
}

export type UsageEvent = {
  usageEventId: string
  metric: string
  units: number
  billableUnits: number
  customerId: string
  subscriptionItemId: string
  timestamp: number
  metadata: Record<string, string>
  syncedAt?: string
  createdAt: string
}

