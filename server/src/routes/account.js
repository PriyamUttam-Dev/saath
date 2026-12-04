import { Router } from 'express'
import { z } from 'zod'
import { endSession, isAdmin, requireUser } from '../auth.js'
import { today } from '../dates.js'
import { fail } from '../http.js'
import { Booking, Cab, Connection, Message, Referral, Ride, Session, User } from '../models.js'
import { place } from './places.js'
import { deleteResume } from './referrals.js'

const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number')
const text = (max) => z.string().trim().max(max, `Keep it under ${max} characters`).default('')

const profile = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(60),
  phone,
  workStatus: z.enum(['working', 'looking'], 'Choose whether you’re working or looking for work'),
  hub: z.object(place.shape, 'Search for a workplace and choose it from the list'),
  company: text(80),
  role: text(80),
  about: text(300),
  skills: text(200),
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
    Cab.deleteMany({ host: me }), Cab.updateMany({ 'members.user': me }, { $pull: { members: { user: me } } }),
  ])
  await User.deleteOne({ _id: me })
  await endSession(req, res)
  res.json({ ok: true })
})
