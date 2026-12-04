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

function giveAccess(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, SECRET, { expiresIn: ACCESS_AGE / 1000 })
  res.cookie('access', token, { ...cookie, maxAge: ACCESS_AGE })
}

export async function startSession(res, userId) {
  const token = newToken()
  await Session.create({ user: userId, token: hash(token), expiresAt: new Date(Date.now() + REFRESH_AGE) })
  res.cookie('refresh', token, { ...cookie, maxAge: REFRESH_AGE })
  giveAccess(res, userId)
}

export async function endSession(req, res) {
  if (req.cookies.refresh) await Session.deleteOne({ token: hash(req.cookies.refresh) })
  res.clearCookie('refresh', cookie).clearCookie('access', cookie)
}

export function readAccess(token) {
  try {
    return jwt.verify(token, SECRET).sub
  } catch {
    return null
  }
}

async function refresh(req, res) {
  if (!req.cookies.refresh) return null
  const old = hash(req.cookies.refresh)
  const next = newToken()
  const session = await Session.findOneAndUpdate(
    { token: old, expiresAt: { $gt: new Date() } },
    { token: hash(next), previous: old, rotatedAt: new Date() },
  )
  if (session) {
    res.cookie('refresh', next, { ...cookie, maxAge: REFRESH_AGE })
    giveAccess(res, session.user)
    return session.user
  }
  const replaced = await Session.findOne({ previous: old })
  if (!replaced) return null
  // Requests sent together can all carry the token the first one just replaced.
  if (Date.now() - replaced.rotatedAt < 30e3) {
    giveAccess(res, replaced.user)
    return replaced.user
  }
  // An old token used later was probably stolen, so end the session.
  await replaced.deleteOne()
  return null
}

export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '').split(',')
export const isAdmin = (user) => ADMIN_EMAILS.includes(user.email)

export async function requireUser(req, res, next) {
  const id = readAccess(req.cookies.access) ?? (await refresh(req, res))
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
