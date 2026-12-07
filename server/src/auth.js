import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { today } from './dates.js'
import { fail } from './http.js'
import { DailyActivity, Session, User } from './models.js'

const SECRET = process.env.JWT_SECRET
if (!SECRET) throw new Error('JWT_SECRET is missing')

// Shows login codes on the page and adds sample rides. Never on in production.
export const TEST_MODE = process.env.TEST_LOGIN === '1' && process.env.NODE_ENV !== 'production'

const ACCESS_AGE = 15 * 60e3
const REFRESH_AGE = 30 * 864e5
const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' }
const hash = (token) => createHash('sha256').update(token).digest('hex')
const newToken = () => randomBytes(32).toString('base64url')

const accessFor = (userId) => jwt.sign({ sub: String(userId) }, SECRET, { expiresIn: ACCESS_AGE / 1000 })
function giveAccess(res, userId) {
  res.cookie('access', accessFor(userId), { ...cookie, maxAge: ACCESS_AGE })
}

// The phone app keeps its tokens in secure storage and sends them itself, because it has no browser cookies.
export const fromApp = (req) => req.get('X-Saath-Client') === 'app'
const bearer = (req) => req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]

// The website gets cookies. The app gets the same two tokens in the reply.
export async function startSession(res, userId, app = false) {
  const token = newToken()
  await Session.create({ user: userId, token: hash(token), expiresAt: new Date(Date.now() + REFRESH_AGE) })
  if (app) return { access: accessFor(userId), refresh: token }
  res.cookie('refresh', token, { ...cookie, maxAge: REFRESH_AGE })
  giveAccess(res, userId)
  return {}
}

export async function endSession(req, res) {
  const token = req.cookies.refresh ?? (typeof req.body?.refresh === 'string' ? req.body.refresh : null)
  if (token) await Session.deleteOne({ token: hash(token) })
  res.clearCookie('refresh', cookie).clearCookie('access', cookie)
}

export function readAccess(token) {
  try {
    return jwt.verify(token, SECRET).sub
  } catch {
    return null
  }
}

// Swaps a refresh token for a new one. Gives the user and the new token, or null.
export async function rotate(token) {
  const old = hash(token)
  const next = newToken()
  const session = await Session.findOneAndUpdate(
    { token: old, expiresAt: { $gt: new Date() } },
    { token: hash(next), previous: old, rotatedAt: new Date() },
  )
  if (session) return { user: session.user, next }
  const replaced = await Session.findOne({ previous: old })
  if (!replaced) return null
  // Requests sent together can all carry the token the first one just replaced.
  if (Date.now() - replaced.rotatedAt < 30e3) return { user: replaced.user, next: null }
  // An old token used later was probably stolen, so end the session.
  await replaced.deleteOne()
  return null
}

async function refresh(req, res) {
  if (!req.cookies.refresh) return null
  const turned = await rotate(req.cookies.refresh)
  if (!turned) return null
  if (turned.next) res.cookie('refresh', turned.next, { ...cookie, maxAge: REFRESH_AGE })
  giveAccess(res, turned.user)
  return turned.user
}

// The app asks for a fresh pair when its access token runs out.
export async function refreshApp(token) {
  const turned = typeof token === 'string' && (await rotate(token))
  if (!turned) return null
  return { access: accessFor(turned.user), refresh: turned.next }
}

export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '').split(',')
export const isAdmin = (user) => ADMIN_EMAILS.includes(user.email)

export async function requireUser(req, res, next) {
  // The app never falls back to cookies, and the website never sends a bearer token.
  const token = bearer(req)
  const id = token ? readAccess(token) : readAccess(req.cookies.access) ?? (await refresh(req, res))
  const user = id && (await User.findById(id))
  if (!user) fail(401, 'Log in to continue')
  if (user.suspended) fail(403, 'This account has been suspended')
  if (user.lastDay !== today() && !user.isDemo && !isAdmin(user)) {
    const visit = { user: user._id, day: today() }
    await DailyActivity.updateOne(visit, visit, { upsert: true })
    await User.updateOne({ _id: user._id }, { lastDay: today() })
  }
  req.user = user
  next()
}

export function requireProfile(req, res, next) {
  if (!req.user.name) fail(403, 'Complete your profile first')
  next()
}

export function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) fail(403, 'Only admins can do that')
  next()
}
