import { createHmac, randomInt } from 'node:crypto'
import nodemailer from 'nodemailer'
import { TEST_MODE } from './auth.js'
import { fail } from './http.js'
import { LoginCode } from './models.js'

export const WAIT_SECONDS = 30
const CODE_AGE = 10 * 60e3
const DAILY_CODES = 5
const MAX_TRIES = 5
const hash = (email, code) => createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${code}`).digest('hex')

// Render's free plan blocks normal email sending, so this uses a web request instead.
async function sendWithBrevo({ key, user, to, subject, text }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'Saath', email: user }, to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null)
  if (res?.ok) return
  console.error('Login email failed', res?.status, res && (await res.json().catch(() => ({}))).code)
  fail(502, 'We couldn’t send the email. Try again in a minute.')
}

async function sendMail(to, subject, text) {
  const { GMAIL_USER: user, GMAIL_APP_PASSWORD: pass, BREVO_API_KEY: key } = process.env
  if (key) return sendWithBrevo({ key, user, to, subject, text })
  if (!user || !pass) fail(503, 'Login emails aren’t set up yet')
  try {
    // Google shows the app password with spaces, but they aren't part of it.
    const gmail = nodemailer.createTransport({ service: 'gmail', auth: { user, pass: pass.replaceAll(' ', '') } })
    await gmail.sendMail({ from: { name: 'Saath', address: user }, to, subject, text })
  } catch (err) {
    console.error('Login email failed', err.code, err.responseCode)
    fail(502, 'We couldn’t send the email. Try again in a minute.')
  }
}

// Emails the code. In test mode, sample accounts get it on the page instead, and so does everyone until Gmail is set up.
export async function sendCode(email) {
  // Nobody can own an example.com address, so sample accounts use them.
  const isSample = email.endsWith('@example.com')
  if (isSample && !TEST_MODE) fail(400, 'Enter your own email address')
  const code = String(randomInt(1e6)).padStart(6, '0')
  const now = Date.now()
  try {
    // If this address has asked too recently or too often, nothing matches and the unique index rejects a second record.
    await LoginCode.updateOne(
      { email, sentAt: { $lt: new Date(now - WAIT_SECONDS * 1000) }, sends: { $lt: DAILY_CODES } },
      {
        $set: { hash: hash(email, code), tries: 0, sentAt: new Date(now), validUntil: new Date(now + CODE_AGE) },
        $inc: { sends: 1 },
        $setOnInsert: { expiresAt: new Date(now + 864e5) },
      },
      { upsert: true },
    )
  } catch (err) {
    if (err.code === 11000) fail(429, `Wait ${WAIT_SECONDS} seconds before asking for another code. You can get ${DAILY_CODES} unused codes a day.`)
    throw err
  }
  if (TEST_MODE && (isSample || !(process.env.GMAIL_APP_PASSWORD || process.env.BREVO_API_KEY))) return code
  await sendMail(email, `${code} is your Saath code`, `Your Saath code is ${code}. It works for 10 minutes. Don’t share it with anyone.\n\nIf you didn’t ask for this, you can ignore this email.`)
}

export async function checkCode(email, code) {
  // Counts the try before checking it, so sending many guesses at once doesn't help.
  const saved = await LoginCode.findOneAndUpdate(
    { email, validUntil: { $gt: new Date() }, tries: { $lt: MAX_TRIES } },
    { $inc: { tries: 1 } },
  )
  if (!saved) fail(400, 'That code has expired. Get a new one.')
  if (saved.hash !== hash(email, code)) fail(400, 'That code isn’t right')
}

export const useUpCode = (email) => LoginCode.deleteOne({ email })
