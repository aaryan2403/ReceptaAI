import { planMonthlyCad } from '../lib/initialCheckout'
import { startProProvisioning } from '../lib/provisionPro'
import { configuredRetellKey } from '../lib/emailEnvironment'
import { loadServiceAccess } from '../lib/serviceAccess'
import { hasPaidSubscription, saveSubscriptionConfiguration } from '../lib/subscriptionConfiguration'

import { createClient } from '@supabase/supabase-js'
import {
  assertRetellAgentAvailable,
  normalizeEmailNotificationsEnabled,
  normalizeAppointmentFields,
  normalizeSmsNotificationsEnabled,
  syncRetellPhoneBindings,
  syncRetellSchedule,
  syncRetellSubscription,
} from '../lib/retell'
import { loadClientScheduleContext } from '../lib/employeeSchedule'
import {
  isMissingAgentPhoneNumbersTable,
  MAX_TOTAL_PHONE_NUMBERS,
  normalizePhoneNumberList,
} from '../lib/phoneNumbers'
import {
  calculateMonthlyPriceCad,
  MAX_MONTHLY_MINUTES,
} from '../lib/pricing'

type PlanName = 'Recepta Standard' | 'Recepta Pro'

const json = (
  status: number,
  body: Record<string, unknown>
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })

export default async (request: Request) => {
  if (request.method !== 'POST') {
    return json(405, {
      error: 'Method not allowed.',
    })
  }

  const supabaseUrl =
    process.env.SUPABASE_URL
  const supabaseSecretKey =
    process.env.SUPABASE_SECRET_KEY
  const adminEmail =
    process.env.ADMIN_EMAIL
  const retellApiKey =
    configuredRetellKey()

  if (
    !supabaseUrl ||
    !supabaseSecretKey ||
    !adminEmail
  ) {
    return json(500, {
      error:
        'Server configuration is incomplete.',
    })
  }

  const authHeader =
    request.headers.get('authorization')

  if (!authHeader?.startsWith('Bearer ')) {
    return json(401, {
      error: 'Unauthorized.',
    })
  }

  const token =
    authHeader.slice('Bearer '.length)

  const supabaseAdmin = createClient(
    supabaseUrl,
    supabaseSecretKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )

  const {
    data: { user: adminUser },
    error: adminUserError,
  } = await supabaseAdmin.auth.getUser(token)

  if (
    adminUserError ||
    !adminUser ||
    adminUser.email
      ?.trim()
      .toLowerCase() !==
      adminEmail.trim().toLowerCase()
  ) {
    return json(403, {
      error: 'Admin access required.',
    })
  }

  let body: {
    clientId?: string
    companyName?: string
    email?: string
    planName?: PlanName
    monthlyMinutes?: number
    aiModelId?: string
    retellAgentId?: string | null
    demoMode?: boolean
    phoneNumber?: string | null
    phoneNumbers?: string[] | null
    newPassword?: string | null
    reactivateSubscription?: boolean
    piiRedactionEnabled?: boolean
    safetyGuardrailsEnabled?: boolean
    buyerEmailNotificationsEnabled?: boolean
    buyerSmsNotificationsEnabled?: boolean
    appointmentFields?: string[]
  }

  try {
    body = await request.json()
  } catch {
    return json(400, {
      error: 'Invalid request body.',
    })
  }

  const clientId =
    body.clientId?.trim()
  const companyName =
    body.companyName?.trim()
  const email =
    body.email?.trim().toLowerCase()
  const planName =
    body.planName
  const monthlyMinutes =
    Number(body.monthlyMinutes)
  const aiModelId =
    body.aiModelId?.trim()
  const retellAgentId =
    body.retellAgentId?.trim() || null
  const normalizedPhoneList = normalizePhoneNumberList(
    body.phoneNumbers ?? body.phoneNumber
  )
  const newPassword =
    body.newPassword || null
  const reactivateSubscription =
    body.reactivateSubscription === true
  const piiRedactionEnabled =
    body.piiRedactionEnabled === true
  const safetyGuardrailsEnabled =
    body.safetyGuardrailsEnabled === true
  const buyerEmailNotificationsEnabled =
    body.buyerEmailNotificationsEnabled !== false
  const buyerSmsNotificationsEnabled =
    body.buyerSmsNotificationsEnabled === true
  const appointmentFields = normalizeAppointmentFields(body.appointmentFields)

  if (
    !clientId ||
    !companyName ||
    !email ||
    !aiModelId ||
    !Number.isFinite(monthlyMinutes) ||
    monthlyMinutes < 1 ||
    monthlyMinutes > MAX_MONTHLY_MINUTES
  ) {
    return json(400, {
      error: 'Missing or invalid client fields.',
    })
  }

  if (normalizedPhoneList.invalid.length > 0) {
    return json(400, {
      error:
        `Every phone number must include its country code, for example +14165550123. Invalid: ${normalizedPhoneList.invalid.join(', ')}`,
    })
  }

  if (
    normalizedPhoneList.phoneNumbers.length >
    MAX_TOTAL_PHONE_NUMBERS
  ) {
    return json(400, {
      error: `A client can have at most ${MAX_TOTAL_PHONE_NUMBERS} phone numbers, including the primary number.`,
    })
  }

  if (
    planName !== 'Recepta Standard' &&
    planName !== 'Recepta Pro'
  ) {
    return json(400, {
      error: 'Invalid plan.',
    })
  }

  if (retellAgentId) {
    if (!retellApiKey) {
      return json(500, {
        error: 'RETELL_API_KEY is missing.',
      })
    }

    try {
      await assertRetellAgentAvailable({
        apiKey: retellApiKey,
        agentId: retellAgentId,
      })
    } catch (error) {
      return json(400, {
        error:
          error instanceof Error
            ? error.message
            : 'Could not verify the Retell agent.',
      })
    }
  }

  if (
    newPassword &&
    newPassword.length < 8
  ) {
    return json(400, {
      error:
        'New temporary password must be at least 8 characters.',
    })
  }

  const {
    data: selectedModel,
    error: selectedModelError,
  } = await supabaseAdmin
    .from('ai_models')
    .select(
      'id, customer_price_per_minute_cad'
    )
    .eq('id', aiModelId)
    .eq('is_active', true)
    .maybeSingle()

  const modelMinutePrice = Number(
    selectedModel?.customer_price_per_minute_cad
  )

  if (
    selectedModelError ||
    !selectedModel ||
    !Number.isFinite(modelMinutePrice) ||
    modelMinutePrice < 0
  ) {
    return json(400, {
      error:
        'Choose an active AI model with valid pricing.',
    })
  }

  const {
    data: client,
    error: clientLookupError,
  } = await supabaseAdmin
    .from('clients')
    .select(
      'id, contact_email'
    )
    .eq('id', clientId)
    .maybeSingle()

  if (clientLookupError || !client) {
    return json(404, {
      error: 'Client not found.',
    })
  }

  const userId = client.id

  const { data: clientAuthUser, error: clientAuthUserError } =
    await supabaseAdmin.auth.admin.getUserById(userId)

  if (clientAuthUserError || !clientAuthUser.user) {
    return json(400, {
      error:
        clientAuthUserError?.message ||
        'Could not load the client notification settings.',
    })
  }

  if (reactivateSubscription) return json(409, { error: 'Reactivation requires successful Checkout payment. Save the configuration and ask the client to open Billing.' })

  const authChanges: {
    email?: string
    password?: string
    user_metadata?: Record<string, unknown>
  } = {}

  if (
    email !==
    client.contact_email
      ?.trim()
      .toLowerCase()
  ) {
    authChanges.email = email
  }

  if (newPassword) {
    authChanges.password =
      newPassword
  }

  authChanges.user_metadata = {
    ...(clientAuthUser.user.user_metadata || {}),
    appointment_email_notifications_enabled:
      buyerEmailNotificationsEnabled,
    appointment_sms_notifications_enabled:
      buyerSmsNotificationsEnabled,
    appointment_custom_fields: appointmentFields,
  }

  if (
    Object.keys(authChanges).length > 0
  ) {
    const { error: authUpdateError } =
      await supabaseAdmin.auth.admin.updateUserById(
        userId,
        authChanges
      )

    if (authUpdateError) {
      return json(400, {
        error: authUpdateError.message,
      })
    }
  }

  const { error: clientUpdateError } =
    await supabaseAdmin
      .from('clients')
      .update({
        company_name: companyName,
        contact_email: email,
      })
      .eq('id', clientId)

  if (clientUpdateError) {
    return json(400, {
      error: clientUpdateError.message,
    })
  }

  const {
    data: existingSubscription,
    error: subscriptionLookupError,
  } = await supabaseAdmin
    .from('subscriptions')
    .select(
      'client_id, status, onboarding_billing, stripe_subscription_id, current_period_start, current_period_end, pending_configuration, extra_phone_numbers'
    )
    .eq('client_id', clientId)
    .maybeSingle()

  if (subscriptionLookupError) {
    return json(400, {
      error:
        subscriptionLookupError.message,
    })
  }

  const { data: existingPhoneRows, error: phoneLookupError } =
    await supabaseAdmin
      .from('agent_phone_numbers')
      .select('phone_number, source')
      .eq('client_id', clientId)

  const phoneNumbersTableMissing =
    isMissingAgentPhoneNumbersTable(phoneLookupError)

  if (phoneLookupError && !phoneNumbersTableMissing) {
    return json(400, { error: phoneLookupError.message })
  }

  const purchasedPhoneNumbers = (existingPhoneRows ?? [])
    .filter((row) => row.source === 'retell')
    .map((row) => row.phone_number)
  const phoneNumbers = Array.from(
    new Set([
      ...normalizedPhoneList.phoneNumbers,
      ...purchasedPhoneNumbers,
    ])
  )

  if (phoneNumbers.length > MAX_TOTAL_PHONE_NUMBERS) {
    return json(400, {
      error: `A client can have at most ${MAX_TOTAL_PHONE_NUMBERS} phone numbers, including the primary number.`,
    })
  }

  const phoneNumber = phoneNumbers[0] ?? null

  const awaitingPayment = Boolean(existingSubscription?.onboarding_billing && !existingSubscription.stripe_subscription_id)
  const monthlyPrice = awaitingPayment ? planMonthlyCad(planName) :
    calculateMonthlyPriceCad({
      planName,
      monthlyMinutes,
      modelPricePerMinuteCad:
        modelMinutePrice,
      piiRedactionEnabled,
      safetyGuardrailsEnabled,
      extraPhoneNumbers: Math.max(Number(existingSubscription?.pending_configuration?.extra_phone_numbers ?? existingSubscription?.extra_phone_numbers ?? 0), phoneNumbers.length - 1),
    })

  if (!existingSubscription) return json(409, { error: 'Create a pending subscription configuration before editing this client.' })
  if (hasPaidSubscription(existingSubscription) && phoneNumbers.length > Number(existingSubscription.extra_phone_numbers ?? 0) + 1) {
    return json(409, { error: 'Additional numbers require a paid quote. Use Add Phone Numbers to prepare it for Checkout.' })
  }
  let savedSubscription
  try {
    savedSubscription = await saveSubscriptionConfiguration(supabaseAdmin, clientId, {
      plan_name: planName as PlanName, monthly_price: monthlyPrice,
      monthly_minutes: Math.floor(monthlyMinutes), ai_model_id: aiModelId,
      pii_redaction_enabled: piiRedactionEnabled, safety_guardrails_enabled: safetyGuardrailsEnabled,
      extra_phone_numbers: Math.max(Number(existingSubscription.pending_configuration?.extra_phone_numbers ?? existingSubscription.extra_phone_numbers ?? 0), phoneNumbers.length - 1),
      ...(existingSubscription.pending_configuration?.phone_number_country ? {
        phone_number_country: existingSubscription.pending_configuration.phone_number_country,
        phone_number_area_code: existingSubscription.pending_configuration.phone_number_area_code,
      } : {}),
    })
  } catch (error) {
    return json(400, { error: error instanceof Error ? error.message : 'Could not save billing configuration.' })
  }
  const subscriptionIsActive = hasPaidSubscription(savedSubscription)
  const accessBefore = await loadServiceAccess(supabaseAdmin, clientId)
  const automaticallyProvision = !awaitingPayment && savedSubscription.plan_name === 'Recepta Pro' &&
    savedSubscription.status === 'pending' && !savedSubscription.stripe_subscription_id &&
    accessBefore.mode === 'automatic' && !accessBefore.agent_status_override && !['paused', 'testing'].includes(accessBefore.agent_status)
  const existingPro = accessBefore.provisioned_pro && retellAgentId === accessBefore.agent_id
  const nextAgentStatus = retellAgentId && (subscriptionIsActive || existingPro) ? 'live'
    : accessBefore.agent_status === 'paused' ? 'paused' : 'setup'

  const removedManualPhoneNumbers = (existingPhoneRows ?? [])
    .filter(
      (row) =>
        row.source !== 'retell' &&
        !phoneNumbers.includes(row.phone_number)
    )
    .map((row) => row.phone_number)

  if (!phoneNumbersTableMissing) {
    const { error: clearPhoneNumbersError } = await supabaseAdmin
      .from('agent_phone_numbers')
      .delete()
      .eq('client_id', clientId)

    if (clearPhoneNumbersError) {
      return json(400, { error: clearPhoneNumbersError.message })
    }

    if (phoneNumbers.length > 0) {
      const purchasedSet = new Set(purchasedPhoneNumbers)
      const { error: savePhoneNumbersError } = await supabaseAdmin
        .from('agent_phone_numbers')
        .insert(
          phoneNumbers.map((assignedPhoneNumber, index) => ({
            client_id: clientId,
            phone_number: assignedPhoneNumber,
            is_primary: index === 0,
            source: purchasedSet.has(assignedPhoneNumber)
              ? 'retell'
              : 'manual',
          }))
        )

      if (savePhoneNumbersError) {
        return json(400, { error: savePhoneNumbersError.message })
      }
    }
  }

  const {
    data: existingAgent,
    error: agentLookupError,
  } = await supabaseAdmin
    .from('agents')
    .select('client_id, demo_mode')
    .eq('client_id', clientId)
    .maybeSingle()

  if (agentLookupError) {
    return json(400, {
      error: agentLookupError.message,
    })
  }

  const demoMode = typeof body.demoMode === 'boolean' ? body.demoMode : existingAgent?.demo_mode === true
  if (existingAgent) {
    const { error } = await supabaseAdmin
      .from('agents')
      .update({
        retell_agent_id: retellAgentId,
        phone_number: phoneNumber,
        status: nextAgentStatus,
        demo_mode: demoMode,
      })
      .eq('client_id', clientId)

    if (error) {
      return json(400, {
        error: error.message,
      })
    }
  } else {
    const { error } = await supabaseAdmin
      .from('agents')
      .insert({
        client_id: clientId,
        retell_agent_id: retellAgentId,
        phone_number: phoneNumber,
        status: nextAgentStatus,
        demo_mode: demoMode,
      })

    if (error) {
      return json(400, {
        error: error.message,
      })
    }
  }


  const { error: clientStatusError } =
    await supabaseAdmin
      .from('clients')
      .update({
        status: nextAgentStatus,
      })
      .eq('id', clientId)

  if (clientStatusError) {
    return json(400, {
      error: clientStatusError.message,
    })
  }

  if (automaticallyProvision && !existingPro) {
    const queued = await supabaseAdmin.rpc('recepta_resume_provisioning', { p_client: clientId })
    if (queued.error) return json(503, { error: 'Client saved, but the provisioning job could not be queued.' })
    if (queued.data) await startProProvisioning(request, clientId)
  } else if (!awaitingPayment && retellAgentId && accessBefore.reason !== 'subscription_cancelled') {
    if (!retellApiKey) return json(500, { error: 'RETELL_API_KEY is missing.' })
    try {
      await syncRetellSubscription({
        apiKey: retellApiKey,
        agentId: retellAgentId,
        phoneNumber,
        phoneNumbers,
        active: subscriptionIsActive || existingPro,
        demoMode,
        piiRedactionEnabled: savedSubscription.pii_redaction_enabled,
        safetyGuardrailsEnabled: savedSubscription.safety_guardrails_enabled,
        aiModelId: savedSubscription.ai_model_id,
      })

      const [scheduleContext, serviceAccess] = await Promise.all([
        loadClientScheduleContext({ supabase: supabaseAdmin, clientId }),
        loadServiceAccess(supabaseAdmin, clientId),
      ])
      const schedulingPlan = serviceAccess.plan_override ?? (serviceAccess.grant_id ? serviceAccess.plan : savedSubscription.plan_name)
      await syncRetellSchedule({
        apiKey: retellApiKey,
        agentId: retellAgentId,
        ...scheduleContext,
        preserveAvailability: true,
        appointmentScheduling: schedulingPlan === 'Recepta Pro',
        servicePlan: serviceAccess.plan_override ?? undefined,
        appointmentFields,
        emailNotificationsEnabled:
          normalizeEmailNotificationsEnabled(
            buyerEmailNotificationsEnabled
          ),
        smsNotificationsEnabled:
          normalizeSmsNotificationsEnabled(
            buyerSmsNotificationsEnabled
          ),
      })

      if (removedManualPhoneNumbers.length > 0) {
        await syncRetellPhoneBindings({
          apiKey: retellApiKey,
          agentId: retellAgentId,
          phoneNumbers: removedManualPhoneNumbers,
          active: false,
        })
      }
    } catch (error) {
      return json(502, {
        error:
          error instanceof Error
            ? `Client saved, but Retell sync failed: ${error.message}`
            : 'Client saved, but Retell sync failed.',
      })
    }
  }

  return json(200, {
    success: true,
    monthlyPrice,
    paymentRequired: !automaticallyProvision && (savedSubscription.status !== 'active' || Boolean(savedSubscription.pending_configuration)),
    phoneNumbers,
    buyerEmailNotificationsEnabled,
    buyerSmsNotificationsEnabled,
  })
}
