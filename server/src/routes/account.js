import { Router } from 'express'
import { z } from 'zod'
import { endSession, isAdmin, requireUser } from '../auth.js'
import { today } from '../dates.js'
import { fail } from '../http.js'
import { Booking, Cab, Connection, Device, INTENTS, Message, Notification, Referral, Ride, Session, User } from '../models.js'
import { place } from './places.js'
import { deleteResume } from './referrals.js'

const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number')
const text = (max) => z.string().trim().max(max, `Keep it under ${max} characters`).default('')

// "github.com/name" is fine. Anything that isn't a web page, such as javascript:, is refused.
const link = z.string().trim().max(200, 'That link is too long')
  .transform((value) => (/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`))
  .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'Links should look like linkedin.com/in/your-name' }))
const time = z.iso.time({ precision: -1, error: 'Choose a time' })

const commute = z.object({
  from: z.object(place.shape, 'Search for where you start and choose it from the list'),
  to: z.object(place.shape, 'Search for where you’re going and choose it from the list'),
  leave: time,
  // Weekdays unless someone says otherwise.
  days: z.array(z.int().min(0).max(6)).min(1, 'Choose at least one day').max(7).default([1, 2, 3, 4, 5]),
})

const profile = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(60),
  phone,
  workStatus: z.enum(['working', 'looking'], 'Choose whether you’re working or looking for work'),
  hub: z.object(place.shape, 'Search for a workplace and choose it from the list'),
  company: text(80),
  role: text(80),
  about: text(300),
  skills: text(200),
  interests: text(200),
  askMe: text(120),
  links: z.array(z.object({
    app: z.string().trim().min(1, 'Name the app for each link, such as LeetCode').max(30, 'Keep app names under 30 characters'),
    url: link,
  })).max(8, 'Add up to 8 links').default([]),
  intents: z.array(z.enum(INTENTS)).max(INTENTS.length).default([]),
  resumePublic: z.boolean().default(false),
  targetRoles: text(120),
  experience: z.coerce.number().min(0).max(50).default(0),
  upiId: z.string().trim().regex(/^([\w.-]{2,}@[a-z]{2,})?$/i, 'That UPI ID doesn’t look right. It should be like name@bank.').default(''),
})

export const account = Router()

account.get('/me', requireUser, (req, res) => {
  const { blocked, lastDay, ...user } = req.user.toObject()
  res.json({ ...user, isAdmin: isAdmin(req.user) })
})

account.put('/me', requireUser, async (req, res) => {
  const { hub, ...rest } = profile.parse(req.body)
  const changes = { ...rest, hub: hub.name, location: { type: 'Point', coordinates: [hub.lng, hub.lat] } }
  if (!changes.upiId && (await Ride.exists({ driver: req.user._id, active: true, pricePerKm: { $gt: 0 } }))) {
    fail(409, 'Your paid rides need a UPI ID. Stop offering them before you remove it.')
  }
  try {
    await User.updateOne({ _id: req.user._id }, changes)
  } catch (err) {
    if (err.code === 11000) fail(409, 'Another account already uses this mobile number')
    throw err
  }
  res.json({ ok: true })
})

account.put('/me/commute', requireUser, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { commute: commute.parse(req.body) })
  res.json({ ok: true })
})

account.delete('/me', requireUser, async (req, res) => {
  const me = req.user._id
  const mine = { $or: [{ from: me }, { to: me }] }
  if (await Booking.exists({ $or: [{ rider: me }, { driver: me }], active: true })
    || await Cab.exists({ 'members.user': me, cancelled: false, date: { $gte: today() } })) {
    fail(409, 'Cancel or finish your trips before you delete your account')
  }
  await deleteResume(req.user)
  await Promise.all([
    Ride.deleteMany({ driver: me }), Connection.deleteMany(mine), Message.deleteMany(mine),
    Referral.deleteMany(mine), Session.deleteMany({ user: me }),
    Notification.deleteMany({ user: me }), Device.deleteMany({ user: me }),
    Cab.deleteMany({ host: me }), Cab.updateMany({ 'members.user': me }, { $pull: { members: { user: me } } }),
  ])
  await User.deleteOne({ _id: me })
  await endSession(req, res)
  res.json({ ok: true })
})
