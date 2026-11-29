import { uuid } from '../lib/appointmentScheduling'
import { emailInitialCheckout, InitialCheckoutUnavailable, initialStripe } from '../lib/initialCheckout'
import { json, requestAuth } from '../lib/requestAuth'
import { serviceDeployment } from '../lib/serviceAccess'

export default async (request: Request) => {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
  const deployment = serviceDeployment(request)
  if (!deployment.isolated) return json(503, { error: 'This preview must use Recepta Staging.' })
  try {
    const auth = await requestAuth(request, true)
    if (auth.response) return auth.response
    const body = await request.json().catch(() => null)
    if (!uuid(body?.clientId)) return json(400, { error: 'Choose a valid client.' })
    const sent = await emailInitialCheckout(auth.db, initialStripe(deployment.preview), body.clientId, deployment, true)
    return json(200, { sent })
  } catch (error) {
    if (error instanceof InitialCheckoutUnavailable) return json(409, { error: error.message })
    console.error('Could not resend the initial Checkout link:', error instanceof Error ? error.name : 'unknown')
    return json(502, { error: 'Could not prepare the payment link. Try again shortly.' })
  }
}
