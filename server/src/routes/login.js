import { Router } from 'express'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import { endSession, fromApp, refreshApp, startSession, TEST_MODE } from '../auth.js'
import { checkCode, sendCode, useUpCode, WAIT_SECONDS } from '../codes.js'
import { fail } from '../http.js'
import { User } from '../models.js'

// Gmail ignores dots and anything after a plus sign, so one inbox can't make several accounts.
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address')).transform((address) => {
  const [name, domain] = address.split('@')
  return ['gmail.com', 'googlemail.com'].includes(domain) ? `${name.split('+')[0].replaceAll('.', '')}@gmail.com` : address
})
const details = z.object({ email, code: z.string(), signup: z.boolean().default(false) })
const limit = rateLimit({
  windowMs: 15 * 60e3, limit: TEST_MODE ? 1000 : 20, message: { error: 'Too many tries. Wait 15 minutes.' },
  // On Render, Cloudflare sets this header to the visitor's real address.
  keyGenerator: (req) => ipKeyGenerator((process.env.RENDER && req.get('cf-connecting-ip')) || req.ip),
})

export const login = Router()

// Step 1: email a code. "Send a new code" uses this too.
login.post('/login/code', limit, async (req, res) => {
  const address = email.parse(req.body.email)
  res.json({ testCode: await sendCode(address), wait: WAIT_SECONDS })
})

login.post('/login', limit, async (req, res) => {
  const { email: address, code, signup } = details.parse(req.body)

  // Step 2: check the code.
  await checkCode(address, code)

  // Step 3: find the account, or create it when signing up.
  // Said only after the code is right, so nobody can check who has an account.
  let user = await User.findOne({ email: address })
  if (user && signup) fail(409, 'This email already has an account. Press Log in to open it.')
  if (!user && !signup) fail(404, 'No account uses this email yet. Press Continue to create one.')
  if (user?.suspended) fail(403, 'This account has been suspended')
  user ??= await User.create({ email: address })

  // Step 4: delete the code so it can't be used again, then log them in.
  await useUpCode(address)
  res.json({ ok: true, ...(await startSession(res, user._id, fromApp(req))) })
})

// Step 5 runs on every private request: requireUser in auth.js.
// The app trades its refresh token for a new pair here when its access token runs out.
login.post('/login/refresh', limit, async (req, res) => {
  const tokens = await refreshApp(req.body?.refresh)
  if (!tokens) fail(401, 'Log in to continue')
  res.json(tokens)
})

// Step 6: log out.
login.post('/logout', async (req, res) => {
  await endSession(req, res)
  res.json({ ok: true })
})
