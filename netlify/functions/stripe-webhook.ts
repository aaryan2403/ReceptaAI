import { stripeObjectId } from '../lib/initialCheckout'
import { startProProvisioning } from '../lib/provisionPro'
import { configuredStripeKey } from '../lib/subscriptionConfiguration'

import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import {
  purchaseRetellPhoneNumber,
  releaseRetellPhoneNumber,
  syncRetellPhoneBindings,
  syncRetellSubscription,
} from '../lib/retell'
import { normalizePhonePurchase } from '../lib/phoneNumbers'
import { getInvoicePeriod, getInvoiceSubscriptionId, stripeInvoiceDueAt, stripeServiceCancelledAt } from '../lib/billingPeriods'
import { deliverBillingNotices, getBillingUsage, queueBillingNotice } from '../lib/billingNotifications'
import { isDeletingClient } from '../lib/requestAuth'
import { repairAppointmentAgent } from '../lib/appointmentAgentSetup'
import { loadServiceAccess, serviceDeployment } from '../lib/serviceAccess'

export default async (request: Request) => {
  if (request.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }

  const deployment = serviceDeployment(request)
  if (!deployment.isolated) return new Response('This preview must use Recepta Staging.', { status: 503 })

  const supabaseUrl =
    process.env.SUPABASE_URL
  const supabaseSecretKey =
    process.env.SUPABASE_SECRET_KEY
  const stripeSecretKey =
    configuredStripeKey(deployment.preview)
  const webhookSecret = deployment.preview
    ? process.env.STRIPE_STAGING_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET
    : process.env.STRIPE_WEBHOOK_SECRET
  const retellApiKey = deployment.key

  if (
    !supabaseUrl ||
    !supabaseSecretKey ||
    !stripeSecretKey ||
    !webhookSecret
  ) {
    return new Response(
      JSON.stringify({
        error: 'Server configuration is missing.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }

  const signature =
    request.headers.get('stripe-signature')

  if (!signature) {
    return new Response(
      JSON.stringify({
        error: 'Missing Stripe signature.',
      }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }

  try {
    const stripe =
      new Stripe(stripeSecretKey)

    const rawBody =
      await request.text()

    let event: Stripe.Event
    try { event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret) }
    catch { return new Response('Invalid Stripe signature.', { status: 400 }) }

    const expectsLiveEvents = /^(?:sk|rk)_live_/.test(stripeSecretKey)
    if (Boolean(event.livemode) !== expectsLiveEvents) {
      return new Response('Stripe event mode does not match this deployment.', { status: 400 })
    }

    const supabaseAdmin =
      createClient(
        supabaseUrl,
        supabaseSecretKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      )

    const finishBilling = async (key?: string) => {
      try { await deliverBillingNotices(supabaseAdmin, 1, deployment.preview, key) }
      catch (notificationError) { console.error('Billing notice delivery deferred:', notificationError) }
      return new Response(null, { status: 200 })
    }

    const resumePaidProvisioning = async (clientId: string) => {
      const result = await supabaseAdmin.rpc('recepta_resume_provisioning', { p_client: clientId, p_allow_paid: true })
      if (result.error) throw result.error
    }

    const loadPhoneRows = async (
      clientId: string,
      legacyPhoneNumber?: string | null
    ) => {
      const { data, error } = await supabaseAdmin
        .from('agent_phone_numbers')
        .select('phone_number, is_primary, source, created_at')
        .eq('client_id', clientId)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: true })

      if (error) throw error

      const rows = data ?? []

      if (rows.length === 0 && legacyPhoneNumber) {
        const { error: backfillError } = await supabaseAdmin
          .from('agent_phone_numbers')
          .insert({
            client_id: clientId,
            phone_number: legacyPhoneNumber,
            is_primary: true,
            source: 'manual',
          })

        if (backfillError) throw backfillError

        return [
          {
            phone_number: legacyPhoneNumber,
            is_primary: true,
            source: 'manual',
            created_at: new Date().toISOString(),
          },
        ]
      }

      return rows
    }

    if (
      event.type ===
      'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const session =
        event.data.object as
          Stripe.Checkout.Session

      if (session.mode === 'subscription') {
        // Never provision minutes from a Checkout session until Stripe has
        // confirmed that money was collected.
        if (session.payment_status !== 'paid') {
          return new Response(
            JSON.stringify({ received: true }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }
          )
        }

        const attemptId = session.metadata?.recepta_onboarding_attempt
        if (attemptId) {
          const clientId = session.client_reference_id
          const customerId = stripeObjectId(session.customer)
          const subscriptionId = stripeObjectId(session.subscription)
          const invoiceId = stripeObjectId(session.invoice)
          if (!clientId || clientId !== session.metadata?.client_id || !customerId || !subscriptionId || !invoiceId) {
            throw new Error('Paid onboarding Checkout has incomplete client metadata.')
          }
          const expected = await supabaseAdmin.from('recepta_initial_checkout').select('price_id,configuration')
            .eq('client_id', clientId).eq('attempt_id', attemptId).maybeSingle()
          if (expected.error) throw expected.error
          if (!expected.data) return finishBilling()

          const [remote, invoice, invoiceLines, checkoutLines] = await Promise.all([
            stripe.subscriptions.retrieve(subscriptionId),
            stripe.invoices.retrieve(invoiceId),
            stripe.invoices.listLineItems(invoiceId, { limit: 100 }),
            stripe.checkout.sessions.listLineItems(session.id, { limit: 2 }),
          ])
          if (remote.status !== 'active' || invoice.status !== 'paid') return finishBilling()
          if (stripeObjectId(remote.customer) !== customerId || stripeObjectId(invoice.customer) !== customerId
            || remote.collection_method !== 'charge_automatically' || getInvoiceSubscriptionId(invoice) !== subscriptionId
            || invoice.currency !== 'cad' || invoice.amount_paid <= 0 || checkoutLines.data.length !== 1
            || checkoutLines.data[0].price?.id !== expected.data.price_id || checkoutLines.data[0].quantity !== 1) {
            throw new Error('Paid onboarding Checkout does not match the customer, recurring price or invoice.')
          }
          const period = getInvoicePeriod(invoiceLines.data, subscriptionId)
          if (Date.parse(period.end) <= Date.now()) return finishBilling()
          const activation = await supabaseAdmin.rpc('activate_recepta_initial_checkout', {
            p_client: clientId, p_attempt: attemptId, p_session: session.id,
            p_subscription: subscriptionId, p_customer: customerId, p_start: period.start, p_end: period.end,
          })
          if (activation.error) throw activation.error
          const paid = activation.data?.[0]
          if (!paid) return finishBilling()
          const key = 'paid:' + invoiceId
          await queueBillingNotice(supabaseAdmin, key, 'payment_success', paid,
            await getBillingUsage(supabaseAdmin, paid), invoice.hosted_invoice_url, true, deployment.previewOrigin)
          await startProProvisioning(request, clientId, true)
          return finishBilling(key)
        }

        const clientId =
          session.metadata?.client_id
        const planName =
          session.metadata?.plan_name
        const aiModelId =
          session.metadata?.ai_model_id
        const monthlyMinutes =
          Number(
            session.metadata
              ?.monthly_minutes
          )
        const basePrice =
          Number(
            session.metadata
              ?.base_price_cad
          )
        const monthlyTotal =
          Number(
            session.metadata
              ?.monthly_total_cad
          )
        const piiRedactionEnabled =
          session.metadata
            ?.pii_redaction_enabled ===
          'true'
        const safetyGuardrailsEnabled =
          session.metadata
            ?.safety_guardrails_enabled ===
          'true'
        const extraPhoneNumbers =
          Number(
            session.metadata
              ?.extra_phone_numbers ?? 0
          )
        const phoneNumberCountry =
          session.metadata?.phone_number_country === 'US'
            ? 'US'
            : 'CA'
        const phoneNumberAreaCode =
          session.metadata?.phone_number_area_code || null
        const replacingSubscriptionId =
          session.metadata?.replaces_subscription_id || null

        const subscriptionId =
          typeof session.subscription ===
          'string'
            ? session.subscription
            : session.subscription?.id

        const customerId =
          typeof session.customer ===
          'string'
            ? session.customer
            : session.customer?.id

        if (
          clientId &&
          planName &&
          aiModelId &&
          Number.isFinite(monthlyMinutes) &&
          monthlyMinutes > 0 &&
          Number.isFinite(basePrice) &&
          Number.isFinite(monthlyTotal) &&
          monthlyTotal >= basePrice &&
          Number.isInteger(
            extraPhoneNumbers
          ) &&
          extraPhoneNumbers >= 0 &&
          extraPhoneNumbers <= 20
        ) {
          if (!subscriptionId) throw new Error('Paid Checkout has no subscription ID.')
          const remoteSubscription = await stripe.subscriptions.retrieve(subscriptionId)
          if (remoteSubscription.status !== 'active') return new Response(null, { status: 200 })
          const invoiceId = typeof session.invoice === 'string' ? session.invoice : session.invoice?.id
          if (!invoiceId) throw new Error('Paid Checkout has no invoice.')
          const paidInvoice = await stripe.invoices.retrieve(invoiceId)
          if (paidInvoice.status !== 'paid') throw new Error('Checkout invoice is not paid.')
          const invoiceLines = await stripe.invoices.listLineItems(invoiceId, { limit: 100 })
          const period = getInvoicePeriod(invoiceLines.data, subscriptionId)
          if (new Date(period.end).getTime() <= Date.now()) return new Response(null, { status: 200 })
          const priorResult = await supabaseAdmin.from('subscriptions')
            .select('status, stripe_subscription_id, plan_name, ai_model_id, pii_redaction_enabled, safety_guardrails_enabled, extra_phone_numbers')
            .eq('client_id', clientId).maybeSingle()
          if (priorResult.error) throw priorResult.error
          const prior = priorResult.data
          const { data: activatedRows, error: updateError } = await supabaseAdmin.rpc('activate_recepta_checkout', {
            p_client_id: clientId,
            p_stripe_subscription_id: subscriptionId,
            p_customer_id: customerId || null,
            p_period_start: period.start,
            p_period_end: period.end,
            p_replaces_subscription_id: replacingSubscriptionId,
            p_configuration: {
              quote_revision: session.metadata?.quote_revision ?? '-1',
              plan_name: planName, monthly_price: monthlyTotal,
              monthly_minutes: Math.floor(monthlyMinutes), ai_model_id: aiModelId,
              pii_redaction_enabled: piiRedactionEnabled,
              safety_guardrails_enabled: safetyGuardrailsEnabled,
              extra_phone_numbers: extraPhoneNumbers,
            },
          })
          if (updateError) throw updateError
          const activatedSubscription = activatedRows?.[0]
          if (!activatedSubscription) return new Response(null, { status: 200 })
          if (await isDeletingClient(supabaseAdmin,clientId)) return new Response(null,{ status:200 })
          await queueBillingNotice(supabaseAdmin, `paid:${invoiceId}`, 'payment_success',
            activatedSubscription, await getBillingUsage(supabaseAdmin, activatedSubscription), paidInvoice.hosted_invoice_url)

          if (
            replacingSubscriptionId &&
            replacingSubscriptionId !== subscriptionId
          ) {
            const previousSubscription =
              await stripe.subscriptions.retrieve(replacingSubscriptionId)

            if (previousSubscription.status !== 'canceled') {
              await stripe.subscriptions.cancel(replacingSubscriptionId)
            }
          }

          const { data: assignedAgent } =
            await supabaseAdmin
              .from('agents')
              .select(
                'retell_agent_id, phone_number, demo_mode, status'
              )
              .eq('client_id', clientId)
              .maybeSingle()

          const provisioning = await loadServiceAccess(supabaseAdmin, clientId)
          if (provisioning.retention_operation) return finishBilling()
          if (['paused', 'suspended', 'pending', 'cancelled'].includes(provisioning.mode) ||
            provisioning.agent_status_override === 'paused') return finishBilling()
          // Checkout settles real billing even when the onboarding worker is
          // still setting up Retell. Only that worker can declare this line ready.
          if (provisioning.mode === 'automatic' && provisioning.provisioning_status &&
            !provisioning.provisioned_pro && provisioning.plan === 'Recepta Pro') {
            if (provisioning.provisioning_status === 'complete') await resumePaidProvisioning(clientId)
            return finishBilling()
          }
          const sameConfiguration = prior?.plan_name === planName && prior.ai_model_id === aiModelId &&
            Boolean(prior.pii_redaction_enabled) === piiRedactionEnabled &&
            Boolean(prior.safety_guardrails_enabled) === safetyGuardrailsEnabled &&
            Number(prior.extra_phone_numbers ?? 0) === extraPhoneNumbers
          // A cancellation leaves the live Retell configuration in place. A
          // paid resubscription of the same plan needs only the billing update.
          if (sameConfiguration && assignedAgent?.retell_agent_id && assignedAgent.phone_number &&
            (provisioning.provisioned_pro || (assignedAgent.status === 'live' &&
              (prior.status === 'cancelled' || prior.stripe_subscription_id === subscriptionId)))) {
            return finishBilling()
          }

          if (
            assignedAgent?.retell_agent_id
          ) {
            if (!retellApiKey) {
              throw new Error(
                'RETELL_API_KEY is missing.'
              )
            }

            const phonePurchase = normalizePhonePurchase({
              count: extraPhoneNumbers + 1,
              countryCode: phoneNumberCountry,
              areaCode: phoneNumberAreaCode,
            })
            const phoneRows = await loadPhoneRows(
              clientId,
              assignedAgent.phone_number
            )
            const phoneNumbers = phoneRows.map(
              (row) => row.phone_number
            )
            const numbersToPurchase = Math.max(
              0,
              phonePurchase.purchaseCount - phoneNumbers.length
            )

            for (let index = 0; index < numbersToPurchase; index += 1) {
              if (await isDeletingClient(supabaseAdmin,clientId)) return new Response(null,{ status:200 })
              const purchasedPhoneNumber =
                await purchaseRetellPhoneNumber({
                  apiKey: retellApiKey,
                  agentId: assignedAgent.retell_agent_id,
                  countryCode: phonePurchase.countryCode,
                  areaCode: phonePurchase.areaCode,
                  nickname: `Recepta ${clientId.slice(0, 8)} ${
                    phoneNumbers.length + 1
                  }`,
                })

              const { error: saveNumberError } = await supabaseAdmin
                .from('agent_phone_numbers')
                .insert({
                  client_id: clientId,
                  phone_number: purchasedPhoneNumber,
                  is_primary: phoneNumbers.length === 0,
                  source: 'retell',
                })

              if (saveNumberError) {
                try {
                  await releaseRetellPhoneNumber({
                    apiKey: retellApiKey,
                    phoneNumber: purchasedPhoneNumber,
                  })
                } catch (releaseError) {
                  // Keep a cleanup task even if account deletion has already
                  // removed its normal number ledger or this release failed.
                  const orphan=await supabaseAdmin.from('service_jobs').upsert({
                    job_key:`orphan-number:${clientId}:${purchasedPhoneNumber}`,client_id:clientId,kind:'delete_client',
                    payload:{ billing_done:true,agent_id:null,numbers:[{ number:purchasedPhoneNumber,source:'retell' }] },
                  },{ onConflict:'job_key',ignoreDuplicates:true })
                  if (orphan.error) throw orphan.error
                  console.error(
                    'Could not roll back an untracked Retell number:',
                    releaseError
                  )
                }

                throw saveNumberError
              }

              phoneNumbers.push(purchasedPhoneNumber)
            }

            const primaryPhoneNumber = phoneNumbers[0] ?? null
            if (await isDeletingClient(supabaseAdmin,clientId)) return new Response(null,{ status:200 })

            const { error: primaryPhoneError } = await supabaseAdmin
              .from('agents')
              .update({ phone_number: primaryPhoneNumber })
              .eq('client_id', clientId)

            if (primaryPhoneError) throw primaryPhoneError

            await syncRetellSubscription({
              apiKey: retellApiKey,
              agentId:
                assignedAgent.retell_agent_id,
              phoneNumber: primaryPhoneNumber,
              phoneNumbers,
              active: true,
              demoMode: assignedAgent.demo_mode === true,
              piiRedactionEnabled,
              safetyGuardrailsEnabled,
              aiModelId,
            })
          }

          const restoredStatus =
            assignedAgent?.retell_agent_id
              ? 'live'
              : 'setup'

          const [
            clientRestore,
            agentRestore,
          ] = await Promise.all([
            supabaseAdmin
              .from('clients')
              .update({
                status: restoredStatus,
              })
              .eq('id', clientId),
            supabaseAdmin
              .from('agents')
              .update({
                status: restoredStatus,
              })
              .eq('client_id', clientId),
          ])

          if (clientRestore.error) {
            throw clientRestore.error
          }

          if (agentRestore.error) {
            throw agentRestore.error
          }

          if (assignedAgent?.retell_agent_id) {
            try {
              const access = await loadServiceAccess(supabaseAdmin, clientId)
              if (access.plan === 'Recepta Pro') await repairAppointmentAgent(supabaseAdmin, clientId, deployment)
            } catch (error) {
              // Billing is already confirmed. The admin readiness check can retry
              // an unavailable Retell installation without replaying payment.
              console.error('Paid Pro appointment tools need synchronization:', error)
            }
          }
        }
      }
    }

    if (
      event.type === 'invoice.paid'
    ) {
      const invoice = event.data.object as Stripe.Invoice
      const stripeSubscriptionId = getInvoiceSubscriptionId(invoice)
      if (stripeSubscriptionId && ['subscription_cycle', 'subscription_create'].includes(invoice.billing_reason ?? '')) {
        // Use the period on THIS paid invoice. Reading only the live subscription
        // would grant a later, unpaid month when an older event is retried.
        const remoteSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId)
        if (remoteSubscription.status === 'active' && invoice.status === 'paid') {
          const lines = await stripe.invoices.listLineItems(invoice.id, { limit: 100 })
          const period = getInvoicePeriod(lines.data, stripeSubscriptionId)
          if (new Date(period.end).getTime() <= Date.now()) return new Response(null, { status: 200 })
          const { data: renewedRows, error: renewalError } = await supabaseAdmin.rpc('renew_recepta_subscription', {
            p_stripe_subscription_id: stripeSubscriptionId,
            p_period_start: period.start,
            p_period_end: period.end,
          })
          if (renewalError) throw renewalError
          const renewedSubscription = renewedRows?.[0]
          // An older or replaced subscription invoice grants nothing.
          if (!renewedSubscription) return new Response(null, { status: 200 })
          // Checkout owns the first payment and its welcome email. A delayed
          // invoice.paid for that same invoice must not replace the welcome.
          if (renewedSubscription.onboarding_billing && invoice.billing_reason === 'subscription_create') return finishBilling()
          if (renewedSubscription) {
            await queueBillingNotice(supabaseAdmin, `paid:${invoice.id}`, 'payment_success',
              renewedSubscription, await getBillingUsage(supabaseAdmin, renewedSubscription), invoice.hosted_invoice_url, false, deployment.previewOrigin)
          }

          if (renewedSubscription?.client_id) {
            const access = await loadServiceAccess(supabaseAdmin, renewedSubscription.client_id)
            if (access.retention_operation) return finishBilling()
            if (renewedSubscription.onboarding_billing) {
              if (access.reason === 'provisioning') {
                await resumePaidProvisioning(renewedSubscription.client_id)
                await startProProvisioning(request, renewedSubscription.client_id, true)
              }
              return finishBilling(`paid:${invoice.id}`)
            }
            if (access.provisioning_status || access.can_reserve || ['paused', 'suspended', 'pending', 'cancelled'].includes(access.mode) ||
              access.status === 'paused' || access.agent_status_override === 'paused') {
              if (access.reason === 'provisioning' && access.provisioning_status === 'complete') {
                await resumePaidProvisioning(renewedSubscription.client_id)
              }
              return finishBilling()
            }
            const { data: assignedAgent } =
              await supabaseAdmin
                .from('agents')
                .select(
                  'retell_agent_id, phone_number, demo_mode'
                )
                .eq(
                  'client_id',
                  renewedSubscription.client_id
                )
                .maybeSingle()

            const restoredStatus =
              assignedAgent?.retell_agent_id
                ? 'live'
                : 'setup'

            const [clientRestore, agentRestore] =
              await Promise.all([
                supabaseAdmin
                  .from('clients')
                  .update({
                    status: restoredStatus,
                  })
                  .eq(
                    'id',
                    renewedSubscription.client_id
                  ),
                supabaseAdmin
                  .from('agents')
                  .update({
                    status: restoredStatus,
                  })
                  .eq(
                    'client_id',
                    renewedSubscription.client_id
                  ),
              ])

            if (clientRestore.error) {
              throw clientRestore.error
            }

            if (agentRestore.error) {
              throw agentRestore.error
            }

            if (assignedAgent?.retell_agent_id) {
              if (!retellApiKey) {
                throw new Error(
                  'RETELL_API_KEY is missing.'
                )
              }

              const phoneRows = await loadPhoneRows(
                renewedSubscription.client_id,
                assignedAgent.phone_number
              )

              await syncRetellPhoneBindings({
                apiKey: retellApiKey,
                agentId:
                  assignedAgent.retell_agent_id,
                phoneNumbers: phoneRows.map(
                  (row) => row.phone_number
                ),
                active: true,
              })
            }
          }
        }
      }
    }

    if (event.type === 'customer.subscription.updated') {
      const changedSubscription = event.data.object as Stripe.Subscription
      const latest = await stripe.subscriptions.retrieve(changedSubscription.id)
      const { error } = await supabaseAdmin.from('subscriptions')
        .update({
          cancel_at_period_end: Boolean(latest.cancel_at_period_end || latest.cancel_at),
          provider_cancel_at: latest.cancel_at ? new Date(latest.cancel_at * 1000).toISOString() : null,
          ...(latest.status === 'canceled' ? {
            status: 'cancelled', rollover_seconds: 0,
            ...(latest.cancellation_details?.reason !== 'payment_failed'
              ? { pro_cancelled_at: stripeServiceCancelledAt(latest,event.created || Math.floor(Date.now()/1000)) } : {}),
          } : {}),
        })
        .eq('stripe_subscription_id', latest.id)
      if (error) throw error
    }

    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription
      // Close only the matched Stripe subscription. Recepta's authorization
      // gate pauses service while the published agent and number remain intact.
      const { error } = await supabaseAdmin.from('subscriptions')
        .update({ status: 'cancelled', rollover_seconds: 0,
          ...(subscription.cancellation_details?.reason !== 'payment_failed'
            ? { pro_cancelled_at: stripeServiceCancelledAt(subscription,event.created || Math.floor(Date.now()/1000)) } : {}),
        })
        .eq('stripe_subscription_id', subscription.id)
      if (error) throw error
    }

    if (
      event.type ===
      'invoice.payment_failed' || event.type === 'invoice.payment_action_required'
    ) {
      const invoiceEvent = event.data.object as Stripe.Invoice
      const subscriptionId = getInvoiceSubscriptionId(invoiceEvent)
      if (subscriptionId) {
        // Ignore a failure delivered after the same invoice was paid, or after
        // the subscription was renewed/cancelled. Keep failed-cycle rollover
        // frozen so a successful retry can perform the normal paid renewal.
        const invoice = await stripe.invoices.retrieve(invoiceEvent.id)
        const remote = await stripe.subscriptions.retrieve(subscriptionId)
        const latestInvoiceId = typeof remote.latest_invoice === 'string' ? remote.latest_invoice : remote.latest_invoice?.id
        if (invoice.status === 'open' && latestInvoiceId === invoice.id &&
          ['active', 'past_due', 'unpaid', 'incomplete'].includes(remote.status)) {
          const due = stripeInvoiceDueAt(invoice)
          const lines = await stripe.invoices.listLineItems(invoice.id, { limit: 100 })
          const period = getInvoicePeriod(lines.data, subscriptionId)
          const { data: failedSubscription, error } = await supabaseAdmin.from('subscriptions')
            .update({ status: 'past_due', failed_billing_period_start: period.start,
              ...(due ? { pro_invoice_due_at: due, pro_invoice_id: invoice.id } : {}) })
            .eq('stripe_subscription_id', subscriptionId).neq('status', 'cancelled')
            .lt('current_period_start', period.start)
            .or(`failed_billing_period_start.is.null,failed_billing_period_start.lte.${period.start}`)
            .select('*').maybeSingle()
          if (error) throw error
          if (failedSubscription) {
            await queueBillingNotice(supabaseAdmin, `failed:${invoice.id}`, 'payment_failed', failedSubscription,
              await getBillingUsage(supabaseAdmin, failedSubscription), invoice.hosted_invoice_url, false, deployment.previewOrigin)
            return finishBilling(`failed:${invoice.id}`)
          }
        }
      }
    }

    // Email outages do not undo a verified payment. Notices stay in the outbox.
    try { await deliverBillingNotices(supabaseAdmin, 1, deployment.preview) }
    catch (notificationError) { console.error('Billing notice delivery deferred:', notificationError) }

    return new Response(
      JSON.stringify({ received: true }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  } catch (error) {
    console.error(
      'Stripe webhook error:',
      error
    )

    return new Response(
      JSON.stringify({
        error: 'Webhook processing failed.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }
}
