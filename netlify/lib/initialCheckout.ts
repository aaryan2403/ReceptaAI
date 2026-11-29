import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { billingOrigin, deliverBillingNotices } from './billingNotifications'
import { PRO_BASE_MONTHLY_CAD, STANDARD_BASE_MONTHLY_CAD } from './pricing'
import { configuredStripeKey } from './subscriptionConfiguration'

type Deployment = { preview: boolean; previewOrigin?: string }

const initialCheckoutOrigin = (deployment: Deployment) => {
  if (!deployment.preview) return billingOrigin()
  if (deployment.previewOrigin) return deployment.previewOrigin
  throw new InitialCheckoutUnavailable('Open the isolated Recepta Deploy Preview to start Stripe Checkout.')
}
type Attempt = {
  attempt_id: string
  stripe_session_id: string | null
  price_id: string
  origin: string
  expires_at: number
  configuration: {
    quote_revision: string
    plan_name: string
    monthly_price: number
    monthly_minutes: number
  }
}

export class InitialCheckoutUnavailable extends Error {}

export const planMonthlyCad = (plan: string) =>
  plan === 'Recepta Pro' ? PRO_BASE_MONTHLY_CAD : STANDARD_BASE_MONTHLY_CAD

export const initialStripe = (preview: boolean) => {
  const key = configuredStripeKey(preview)
  if (!key) throw new InitialCheckoutUnavailable('Stripe billing is unavailable.')
  return new Stripe(key, { timeout: 4000, maxNetworkRetries: 1 })
}

export const initialPrice = async (stripe: Stripe, plan: string, preview: boolean) => {
  const name = plan === 'Recepta Pro' ? 'PRO' : 'STANDARD'
  const priceId = (preview ? process.env[`STRIPE_STAGING_${name}_PRICE_ID`] : undefined)
    || process.env[`STRIPE_${name}_PRICE_ID`]
  if (!priceId?.trim()) throw new InitialCheckoutUnavailable(`The existing ${plan} Stripe price is not configured.`)
  const price = await stripe.prices.retrieve(priceId.trim())
  if (!price.active || (preview && price.livemode) || price.currency !== 'cad'
      || price.unit_amount !== planMonthlyCad(plan) * 100
      || price.recurring?.interval !== 'month' || price.recurring.interval_count !== 1
      || price.recurring.usage_type !== 'licensed') {
    throw new InitialCheckoutUnavailable(`The Stripe price must be the active C$${planMonthlyCad(plan)} monthly ${plan} price.`)
  }
  return price.id
}

export const stripeObjectId = (value?: string | { id: string } | null) =>
  typeof value === 'string' ? value : value?.id ?? null

const getSession = async (stripe: Stripe, customer: string, attempt: Attempt) => {
  if (attempt.stripe_session_id) return stripe.checkout.sessions.retrieve(attempt.stripe_session_id)
  // Reconcile a Stripe response lost before we saved its session ID, including
  // an attempt whose Stripe idempotency key may have aged out.
  for await (const session of stripe.checkout.sessions.list({ customer, limit: 25 })) {
    if (session.metadata?.recepta_onboarding_attempt === attempt.attempt_id) return session
  }
  return null
}

export const ensureInitialCheckout = async (db: SupabaseClient, stripe: Stripe, clientId: string, deployment: Deployment) => {
  const { data: subscription, error } = await db.from('subscriptions')
    .select('onboarding_billing,status,stripe_customer_id,stripe_subscription_id,plan_name,configuration_revision')
    .eq('client_id', clientId).maybeSingle()
  if (error) throw error
  if (!subscription?.onboarding_billing || subscription.status !== 'pending'
      || subscription.stripe_subscription_id || !subscription.stripe_customer_id) {
    throw new InitialCheckoutUnavailable('This client has no initial payment to collect.')
  }
  const client = await db.from('clients').select('deletion_pending').eq('id', clientId).maybeSingle()
  if (client.error) throw client.error
  if (!client.data || client.data.deletion_pending) throw new InitialCheckoutUnavailable('This client is unavailable.')

  const customer = subscription.stripe_customer_id
  const result = await db.from('recepta_initial_checkout').select('*').eq('client_id', clientId).maybeSingle()
  if (result.error) throw result.error
  let attempt = result.data as Attempt | null
  const saveSession = async (current: Attempt, id: string) => {
    if (current.stripe_session_id === id) return
    const saved = await db.from('recepta_initial_checkout').update({ stripe_session_id: id })
      .eq('client_id', clientId).eq('attempt_id', current.attempt_id).select('attempt_id').maybeSingle()
    if (saved.error) throw saved.error
    if (!saved.data) throw new InitialCheckoutUnavailable('The Checkout link changed. Try again.')
    current.stripe_session_id = id
  }
  for (let pass = 0; pass < 5; pass += 1) {
    const session = attempt ? await getSession(stripe, customer, attempt) : null
    const now = Math.floor(Date.now() / 1000)
    const changed = attempt && attempt.configuration.quote_revision !== String(subscription.configuration_revision)

    if (session && (stripeObjectId(session.customer) !== customer || session.client_reference_id !== clientId ||
      session.metadata?.recepta_onboarding_attempt !== attempt?.attempt_id)) {
      throw new Error('The saved Stripe Checkout session does not match this client.')
    }
    if (session?.status === 'complete') {
      const remoteId = stripeObjectId(session.subscription)
      if (!remoteId || session.payment_status === 'paid') {
        throw new InitialCheckoutUnavailable('Stripe has received this Checkout. Wait for payment confirmation.')
      }
      const remote = await stripe.subscriptions.retrieve(remoteId)
      if (remote.status !== 'incomplete_expired' && remote.status !== 'canceled') {
        throw new InitialCheckoutUnavailable('Stripe is processing this payment. A second Checkout is unavailable.')
      }
    }
    if (attempt && session?.status === 'open' && !changed && session.expires_at > now && session.url) {
      await saveSession(attempt, session.id)
      return { session, attempt }
    }
    if (session?.status === 'open') {
      // Expire at Stripe first. If completion wins this race, Stripe rejects
      // expiration and a later retry observes the completed session.
      const expired = await stripe.checkout.sessions.expire(session.id)
      if (expired.status !== 'expired') throw new InitialCheckoutUnavailable('Stripe Checkout is still processing.')
    }

    if (!session && attempt && attempt.expires_at - now >= 31 * 60) {
      const config = attempt.configuration
      const metadata = {
        client_id: clientId,
        recepta_onboarding_attempt: attempt.attempt_id,
        plan_name: config.plan_name,
      }
      const created = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer,
        client_reference_id: clientId,
        line_items: [{ price: attempt.price_id, quantity: 1 }],
        expires_at: attempt.expires_at,
        success_url: attempt.origin + '/dashboard/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}',
        cancel_url: attempt.origin + '/dashboard/billing?checkout=cancelled',
        integration_identifier: 'recepta_onboarding_kubvdtfg',
        metadata,
        subscription_data: { metadata },
      }, { idempotencyKey: 'recepta-onboarding-' + attempt.attempt_id })
      await saveSession(attempt, created.id)
      if (created.status === 'open' && created.url && !changed) return { session: created, attempt }
      continue
    }
    if (!session && attempt && attempt.expires_at > now) {
      throw new InitialCheckoutUnavailable('Stripe is reconciling this Checkout. Try again after the current link expires.')
    }

    const price = await initialPrice(stripe, subscription.plan_name, deployment.preview)
    const reserved = await db.rpc('recepta_reserve_initial_checkout', {
      p_client: clientId, p_previous: attempt?.attempt_id ?? null, p_price: price,
      p_origin: initialCheckoutOrigin(deployment), p_revision: subscription.configuration_revision,
    })
    if (reserved.error) throw reserved.error
    attempt = reserved.data?.[0] ?? null
    if (!attempt) throw new InitialCheckoutUnavailable('Billing changed while preparing Checkout. Try again.')
  }
  throw new InitialCheckoutUnavailable('Checkout changed while preparing the link. Try again.')
}

export const emailInitialCheckout = async (db: SupabaseClient, stripe: Stripe, clientId: string,
  deployment: Deployment, resend = false) => {
  const { session, attempt } = await ensureInitialCheckout(db, stripe, clientId, deployment)
  const key = 'checkout:' + attempt.attempt_id + (resend ? ':' + randomUUID() : '')
  const { error } = await db.from('billing_notifications').upsert({
    notification_key: key, client_id: clientId, kind: 'initial_checkout',
    payload: {
      subject: 'Activate your Recepta subscription',
      text: [
        `Your ${attempt.configuration.plan_name} subscription is ready to set up at C$${attempt.configuration.monthly_price} per month.`,
        `Your plan includes ${attempt.configuration.monthly_minutes} AI call minutes each month.`,
        'Complete your first payment in Stripe Checkout. Your saved payment method will be charged monthly.',
        '', session.url,
      ].join('\n'),
      checkout_session_id: session.id, expires_at: session.expires_at,
      quote_revision: attempt.configuration.quote_revision,
    },
  }, { onConflict: 'notification_key', ignoreDuplicates: true })
  if (error) throw error
  try {
    await deliverBillingNotices(db, 1, deployment.preview, key)
  } catch {
    console.warn('Initial checkout email remains queued for retry.')
  }
  const notice = await db.from('billing_notifications').select('sent_at').eq('notification_key', key).maybeSingle()
  return Boolean(notice.data?.sent_at)
}
