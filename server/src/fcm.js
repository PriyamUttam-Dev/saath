import { createSign } from 'node:crypto'

// Alerts for the Android app go through Firebase Cloud Messaging. FIREBASE_SERVICE_ACCOUNT holds the service
// account's JSON key from the Firebase console, on one line.
let account
let access
export function firebase() {
  if (account === undefined) {
    try {
      account = process.env.FIREBASE_SERVICE_ACCOUNT ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT) : null
    } catch {
      console.error('FIREBASE_SERVICE_ACCOUNT isn’t valid JSON, so the app gets no alerts')
      account = null
    }
  }
  return account
}

// Google trades a signed note for an access token that lasts an hour. Kept until a minute before it runs out.
async function accessToken() {
  if (access?.until > Date.now() + 60e3) return access.token
  const now = Math.floor(Date.now() / 1000)
  const part = (json) => Buffer.from(JSON.stringify(json)).toString('base64url')
  const note = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })}`
  const signed = `${note}.${createSign('RSA-SHA256').update(note).sign(account.private_key, 'base64url')}`
  const reply = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed }),
    signal: AbortSignal.timeout(10000),
  })
  if (!reply.ok) throw Object.assign(new Error('Google refused the Firebase key'), { statusCode: reply.status })
  const { access_token: token, expires_in: seconds } = await reply.json()
  access = { token, until: Date.now() + seconds * 1000 }
  return token
}

export async function sendFcm(token, { text, url }) {
  if (!firebase()) throw new Error('FIREBASE_SERVICE_ACCOUNT isn’t set')
  const reply = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: {
      token,
      notification: { title: 'Saath', body: text },
      data: { url },
      // The tag replaces an older alert about the same thing, as the browser alerts do.
      android: { priority: 'high', notification: { icon: 'ic_stat_saath', color: '#c8145c', tag: url } },
    } }),
    signal: AbortSignal.timeout(10000),
  })
  // 404 means the app was removed or alerts were turned off.
  if (!reply.ok) throw Object.assign(new Error('Firebase refused the alert'), { statusCode: reply.status })
}
