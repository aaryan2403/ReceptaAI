import { loadServiceAccess } from '../lib/serviceAccess'
import { createClient } from '@supabase/supabase-js'
import { isMissingAgentPhoneNumbersTable } from '../lib/phoneNumbers'
import { normalizeAppointmentFields } from '../lib/retell'
import { normalizeCallEmailSettings } from '../../src/lib/callEmailSettings'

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
  if (request.method !== 'GET') {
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

    const [
      clientsResult,
      subscriptionsResult,
      agentsResult,
      phoneNumbersResult,
      modelsResult,
    ] = await Promise.all([
      supabaseAdmin
        .from('clients')
        .select(
          'id, company_name, contact_email, created_at, deletion_pending'
        )
        .order('created_at', {
          ascending: false,
        }),

      supabaseAdmin
        .from('subscriptions')
        .select(
          `
          client_id,
          onboarding_billing,
          stripe_subscription_id,
          plan_name,
          monthly_price,
          monthly_minutes,
          ai_model_id,
          pii_redaction_enabled,
          safety_guardrails_enabled,
          extra_phone_numbers,
          pending_configuration,
          configuration_revision,
          current_period_start,
          current_period_end,
          status
          `
        ),

      supabaseAdmin
        .from('agents')
        .select(
          'client_id, retell_agent_id, phone_number, status, demo_mode, business_hours'
        ),

      supabaseAdmin
        .from('agent_phone_numbers')
        .select(
          'client_id, phone_number, is_primary, created_at'
        )
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: true }),

      supabaseAdmin
        .from('ai_models')
        .select(
          'id, display_name, provider, tier_name, sort_order, customer_price_per_minute_cad'
        )
        .eq('is_active', true),
    ])

    const phoneNumbersTableMissing =
      isMissingAgentPhoneNumbersTable(phoneNumbersResult.error)

    const queryError =
      clientsResult.error ||
      subscriptionsResult.error ||
      agentsResult.error ||
      (phoneNumbersTableMissing
        ? null
        : phoneNumbersResult.error) ||
      modelsResult.error

    if (queryError) {
      return new Response(
        JSON.stringify({
          error: queryError.message,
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

    const clientRows = await Promise.all(
      (clientsResult.data || []).map(async (client) => {
        const [{ data: clientUserResult, error: clientUserError }, access] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(client.id),
          loadServiceAccess(supabaseAdmin, client.id),
        ])

        if (clientUserError) {
          console.error(
            `Could not load notification settings for client ${client.id}:`,
            clientUserError
          )
        }

        return {
          ...client,
          service_status: access.service_status ?? (access.can_reserve ? 'ongoing' : 'paused'),
          appointment_email_notifications_enabled:
            clientUserResult.user?.user_metadata
              ?.appointment_email_notifications_enabled !== false,
          appointment_sms_notifications_enabled:
            clientUserResult.user?.user_metadata
              ?.appointment_sms_notifications_enabled === true,
          appointment_custom_fields: clientUserResult.user?.app_metadata?.recepta_call_email
            ? normalizeCallEmailSettings(clientUserResult.user.app_metadata.recepta_call_email).customFields
            : normalizeAppointmentFields(clientUserResult.user?.user_metadata?.appointment_custom_fields),
        }
      })
    )

    return new Response(
      JSON.stringify({
        clients: clientRows,
        subscriptions:
          subscriptionsResult.data || [],
        agents:
          (agentsResult.data || []).map((agent) => ({
            ...agent,
            phone_numbers: phoneNumbersTableMissing
              ? agent.phone_number
                ? [agent.phone_number]
                : []
              : (phoneNumbersResult.data || [])
                  .filter(
                    (row) => row.client_id === agent.client_id
                  )
                  .map((row) => row.phone_number),
          })),
        models:
          modelsResult.data || [],
      }),
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type':
            'application/json',
        },
      }
    )
  } catch (error) {
    console.error(
      'Admin clients error:',
      error
    )

    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : 'Could not load clients.',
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
