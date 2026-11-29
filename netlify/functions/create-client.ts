import { normalizeHours, normalizeTimeZone } from '../lib/storeSchedule'
import { serviceDeployment } from '../lib/serviceAccess'
import { json } from '../lib/requestAuth'
import { createClient } from '@supabase/supabase-js'
import { assertRetellAgentAvailable } from '../lib/retell'
import { emailInitialCheckout, initialPrice, initialStripe, planMonthlyCad } from '../lib/initialCheckout'
import {
  isMissingAgentPhoneNumbersTable,
  MAX_TOTAL_PHONE_NUMBERS,
  normalizePhoneNumberList,
  normalizePhonePurchase,
} from '../lib/phoneNumbers'
import {
  MAX_MONTHLY_MINUTES,
} from '../lib/pricing'

type PlanName =
  | 'Recepta Standard'
  | 'Recepta Pro'

const ADMIN_EMAIL =
  (process.env.ADMIN_EMAIL || '')
    .trim()
    .toLowerCase()

const isAdminUser = (
  user: { email?: string | null }
) => {
  if (!ADMIN_EMAIL) {
    return false
  }

  return (
    user.email
      ?.trim()
      .toLowerCase() ===
    ADMIN_EMAIL
  )
}

export default async (request: Request) => {
  if (request.method !== 'POST') {
    return new Response(
      JSON.stringify({
        error: 'Method not allowed',
      }),
      {
        status: 405,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  }

  try {
    const supabaseUrl =
      process.env.SUPABASE_URL
    const supabaseSecretKey =
      process.env.SUPABASE_SECRET_KEY
    const deployment = serviceDeployment(request)
    if (!deployment.isolated) return json(503, { error: 'This preview must use Recepta Staging.' })
    const retellApiKey = deployment.key

    if (
      !supabaseUrl ||
      !supabaseSecretKey ||
      !ADMIN_EMAIL
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Server configuration is missing.',
        }),
        {
          status: 500,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const authHeader =
      request.headers.get(
        'authorization'
      )

    if (
      !authHeader?.startsWith(
        'Bearer '
      )
    ) {
      return new Response(
        JSON.stringify({
          error: 'Unauthorized',
        }),
        {
          status: 401,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const accessToken =
      authHeader.replace(
        'Bearer ',
        ''
      )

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

    const {
      data: { user },
      error: userError,
    } =
      await supabaseAdmin.auth.getUser(
        accessToken
      )

    if (
      userError ||
      !user ||
      !isAdminUser(user)
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Admin access required',
        }),
        {
          status: 403,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const {
      companyName,
      email,
      password,
      planName,
      monthlyMinutes,
      aiModelId,
      retellAgentId,
      demoMode,
      phoneNumber,
      phoneNumbers,
      purchasePhoneNumbers,
      phoneCountryCode,
      phoneAreaCode,
      piiRedactionEnabled,
      safetyGuardrailsEnabled,
      buyerEmailNotificationsEnabled,
      buyerSmsNotificationsEnabled,
      storeHours,
    } = await request.json()

    const buyerEmailEnabled =
      buyerEmailNotificationsEnabled !== false
    const buyerSmsEnabled =
      buyerSmsNotificationsEnabled === true

    if (
      !companyName ||
      !email ||
      !password
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Company name, email and password are required.',
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const validPlans: PlanName[] = [
      'Recepta Standard',
      'Recepta Pro',
    ]

    if (
      !validPlans.includes(
        planName as PlanName
      )
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Choose Standard or Pro.',
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const minutes =
      Number(monthlyMinutes)

    if (
      !Number.isFinite(minutes) ||
      minutes < 1 ||
      minutes > MAX_MONTHLY_MINUTES
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Monthly minutes must be between 1 and 100,000,000.',
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const {
      data: model,
      error: modelError,
    } =
      await supabaseAdmin
        .from('ai_models')
        .select(
          'id'
        )
        .eq('id', aiModelId)
        .eq('is_active', true)
        .maybeSingle()

    if (
      modelError ||
      !model
    ) {
      return new Response(
        JSON.stringify({
          error:
            'Choose a valid active AI model.',
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    const normalizedRetellId =
      typeof retellAgentId ===
        'string' &&
      retellAgentId.trim()
        ? retellAgentId.trim()
        : null

    const normalizedPhoneList = normalizePhoneNumberList(
      phoneNumbers ?? phoneNumber
    )

    if (normalizedPhoneList.invalid.length > 0) {
      return new Response(
        JSON.stringify({
          error:
            `Every phone number must include its country code, for example +14165550123. Invalid: ${normalizedPhoneList.invalid.join(', ')}`,
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    let phonePurchase: ReturnType<typeof normalizePhonePurchase>

    try {
      phonePurchase = normalizePhonePurchase({
        count: purchasePhoneNumbers,
        countryCode: phoneCountryCode,
        areaCode: phoneAreaCode,
      })
    } catch (error) {
      return new Response(
        JSON.stringify({
          error:
            error instanceof Error
              ? error.message
              : 'Invalid phone-number purchase request.',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    const requestedPhoneNumberTotal =
      normalizedPhoneList.phoneNumbers.length +
      phonePurchase.purchaseCount

    if (requestedPhoneNumberTotal > MAX_TOTAL_PHONE_NUMBERS) {
      return new Response(
        JSON.stringify({
          error: `A client can have at most ${MAX_TOTAL_PHONE_NUMBERS} phone numbers, including the primary number.`,
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }


    if (!normalizedRetellId || requestedPhoneNumberTotal === 0) {
      return json(400, { error: 'Choose a Retell agent and connect or request a phone number before sending a payment link.' })
    }
    if (!retellApiKey) return json(503, { error: 'Retell is unavailable for this deployment.' })

    let businessHours = 'Not configured'
    if (storeHours?.mode) {
      try {
        if (!['24/7', 'custom'].includes(storeHours.mode)) throw new Error('Choose valid store availability.')
        businessHours = JSON.stringify({
          mode: storeHours.mode, timeZone: normalizeTimeZone(storeHours.timeZone),
          hours: normalizeHours(storeHours.hours),
          answeringMode: '24/7',
        })
      } catch (error) {
        return json(400, { error: error instanceof Error ? error.message : 'Check the business hours.' })
      }
    }

    try {
      await assertRetellAgentAvailable({ apiKey: retellApiKey, agentId: normalizedRetellId })
      const assigned = await supabaseAdmin.from('agents').select('client_id').eq('retell_agent_id', normalizedRetellId).limit(1)
      if (assigned.error) throw assigned.error
      if (assigned.data.length) return json(409, { error: 'This Retell agent is already assigned to a client.' })
    } catch (error) {
      return json(400, { error: error instanceof Error ? error.message : 'Could not verify the Retell agent.' })
    }

    const stripe = initialStripe(deployment.preview)
    await initialPrice(stripe, planName, deployment.preview)

    const normalizedEmail =
      String(email)
        .trim()
        .toLowerCase()

    const normalizedCompany =
      String(companyName).trim()

    const {
      data: { user: newUser },
      error: createUserError,
    } =
      await supabaseAdmin
        .auth.admin
        .createUser({
          email: normalizedEmail,
          password,
          email_confirm: true,
          user_metadata: {
            appointment_email_notifications_enabled:
              buyerEmailEnabled,
            appointment_sms_notifications_enabled:
              buyerSmsEnabled,
          },
        })

    if (
      createUserError ||
      !newUser
    ) {
      return new Response(
        JSON.stringify({
          error:
            createUserError?.message ||
            'Could not create user.',
        }),
        {
          status: 400,
          headers: {
            'Content-Type':
              'application/json',
          },
        }
      )
    }

    let stripeCustomerId:
      | string
      | null = null
    const rollback = async () => {
      await supabaseAdmin
        .from('subscriptions')
        .delete()
        .eq(
          'client_id',
          newUser.id
        )

      await supabaseAdmin
        .from('agents')
        .delete()
        .eq(
          'client_id',
          newUser.id
        )

      await supabaseAdmin
        .from('clients')
        .delete()
        .eq('id', newUser.id)

      if (stripeCustomerId) {
        try {
          await stripe.customers.del(
            stripeCustomerId
          )
        } catch {
          // Best effort rollback.
        }
      }

      await supabaseAdmin
        .auth.admin
        .deleteUser(newUser.id)
    }

    try {
      const customer = await stripe.customers.create({
        email: normalizedEmail, name: normalizedCompany,
        metadata: { recepta_client_id: newUser.id, recepta_plan: planName },
      }, { idempotencyKey: 'recepta-client-customer-' + newUser.id })
      stripeCustomerId = customer.id
    } catch (error) {
      await rollback()
      throw new Error(error instanceof Error
        ? `Stripe customer creation failed: ${error.message}`
        : 'Stripe customer creation failed.')
    }

    const {
      error: clientError,
    } =
      await supabaseAdmin
        .from('clients')
        .insert({
          id: newUser.id,
          company_name:
            normalizedCompany,
          contact_email:
            normalizedEmail,
          status: 'setup',
          role: 'client',
        })

    if (clientError) {
      await rollback()
      throw clientError
    }

    const {
      error: agentError,
    } =
      await supabaseAdmin
        .from('agents')
        .insert({
          client_id:
            newUser.id,
          agent_name:
            `${normalizedCompany} Receptionist`,
          business_hours: businessHours,
          phone_number:
            normalizedPhoneList.phoneNumbers[0] ?? null,
          status: 'setup',
          retell_agent_id:
            normalizedRetellId,
          demo_mode: demoMode === true,
        })

    if (agentError) {
      await rollback()
      throw agentError
    }

    const piiEnabled =
      piiRedactionEnabled === true
    const guardrailsEnabled =
      safetyGuardrailsEnabled === true
    const monthlyPrice = planMonthlyCad(planName)

    const {
      error:
        subscriptionError,
    } =
      await supabaseAdmin
        .from('subscriptions')
        .insert({
          client_id:
            newUser.id,
          plan_name: planName,
          monthly_price:
            monthlyPrice,
          monthly_minutes:
            Math.floor(minutes),
          ai_model_id:
            aiModelId,
          pii_redaction_enabled:
            piiEnabled,
          safety_guardrails_enabled:
            guardrailsEnabled,
          extra_phone_numbers: Math.max(
            0,
            requestedPhoneNumberTotal - 1
          ),
          status: 'pending',
          onboarding_billing: true,
          onboarding_phone_count: phonePurchase.purchaseCount > 0 ? requestedPhoneNumberTotal : 0,
          current_period_start: null,
          current_period_end: null,
          next_billing_date: null,
          pending_configuration: {
            plan_name: planName, monthly_price: monthlyPrice, monthly_minutes: Math.floor(minutes),
            ai_model_id: aiModelId, pii_redaction_enabled: piiEnabled, safety_guardrails_enabled: guardrailsEnabled,
            extra_phone_numbers: Math.max(0, requestedPhoneNumberTotal - 1),
            phone_number_country: phonePurchase.countryCode,
            phone_number_area_code: phonePurchase.areaCode === null ? null : String(phonePurchase.areaCode),
          },
          configuration_revision: 1,
          stripe_customer_id:
            stripeCustomerId,
          stripe_subscription_id:
            null,
        })

    if (subscriptionError) {
      await rollback()
      throw subscriptionError
    }

    const allPhoneNumbers = normalizedPhoneList.phoneNumbers

    if (allPhoneNumbers.length > 0) {
      const { error: phoneNumbersError } = await supabaseAdmin
        .from('agent_phone_numbers')
        .insert(
          allPhoneNumbers.map((assignedPhoneNumber, index) => ({
            client_id: newUser.id,
            phone_number: assignedPhoneNumber,
            is_primary: index === 0,
            source: 'manual',
          }))
        )

      if (phoneNumbersError) {
        const canUsePrimaryNumberFallback =
          isMissingAgentPhoneNumbersTable(phoneNumbersError) &&
          allPhoneNumbers.length === 1

        if (!canUsePrimaryNumberFallback) {
          await rollback()
          throw phoneNumbersError
        }
      }

      const { error: primaryPhoneError } = await supabaseAdmin
        .from('agents')
        .update({ phone_number: allPhoneNumbers[0] })
        .eq('client_id', newUser.id)

      if (primaryPhoneError) {
        await rollback()
        throw primaryPhoneError
      }
    }

    let paymentLinkStatus = 'needs_attention'
    try {
      const sent = await emailInitialCheckout(supabaseAdmin, stripe, newUser.id, deployment)
      paymentLinkStatus = sent ? 'sent' : 'queued'
    } catch (error) {
      // Keep the client and customer. The next retry uses the same Checkout
      // attempt, including when Stripe accepted a request before it timed out.
      console.error('Initial Checkout delivery needs retry:', error instanceof Error ? error.name : 'unknown')
    }

    return new Response(
      JSON.stringify({
        success: true,
        userId: newUser.id,
        stripeCustomerId,
        subscription: {
          status: 'pending',
          planName,
          monthlyPrice,
          monthlyMinutes:
            Math.floor(minutes),
          aiModelId,
          piiRedactionEnabled: piiEnabled,
          safetyGuardrailsEnabled:
            guardrailsEnabled,
          phoneNumbers: allPhoneNumbers,
        },
        paymentLinkStatus,
        paymentRequired: true,
      }),
      {
        status: 200,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  } catch (error) {
    console.error(
      'Create client error:',
      error
    )

    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : 'Unexpected server error.',
      }),
      {
        status: 500,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  }
}
