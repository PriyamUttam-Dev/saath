import { Router } from 'express'
import { z } from 'zod'
import { ADMIN_EMAILS } from '../auth.js'
import { dayOf, daysAgo, today } from '../dates.js'
import { fail } from '../http.js'
import { Booking, DailyActivity, Referral, Report, Ride, Session, User } from '../models.js'
import { tell } from '../tell.js'

// Everyone except sample and admin accounts.
const REAL = { isDemo: false, email: { $nin: ADMIN_EMAILS } }
const activeSince = async (day) => (await DailyActivity.distinct('user', { day: { $gte: day } })).length

// Share of people who came back exactly n days after joining.
// shortcut: loads the last 60 days of sign-ups into memory; calculate it nightly once that's thousands of people
async function returned(n) {
  const joined = await User.find({
    ...REAL, createdAt: { $gt: new Date(Date.now() - 60 * 864e5), $lt: new Date(Date.now() - n * 864e5) },
  }).select('createdAt')
  if (!joined.length) return null
  const visits = joined.map((user) => ({ user: user._id, day: dayOf(new Date(user.createdAt.getTime() + n * 864e5)) }))
  return Math.round((await DailyActivity.countDocuments({ $or: visits }) / joined.length) * 100)
}

export const admin = Router()

admin.get('/metrics', async (req, res) => {
  const demo = await User.distinct('_id', { isDemo: true })
  const bookings = { rider: { $nin: demo } }
  const weekAgo = { createdAt: { $gt: new Date(Date.now() - 7 * 864e5) } }
  const [dau, wau, mau, newUsers, day1, day7, ridesOffered, requested, accepted, completed, paid, refunds, asked, referred] = await Promise.all([
    activeSince(today()), activeSince(daysAgo(6)), activeSince(daysAgo(29)),
    User.countDocuments({ ...REAL, ...weekAgo }), returned(1), returned(7),
    Ride.countDocuments({ active: true, driver: { $nin: demo } }),
    Booking.countDocuments(bookings),
    Booking.countDocuments({ ...bookings, status: { $in: ['accepted', 'riding', 'completed'] } }),
    Booking.countDocuments({ ...bookings, status: 'completed' }),
    Booking.aggregate([{ $match: { ...bookings, payment: 'confirmed' } }, { $group: { _id: null, total: { $sum: '$fare' } } }]),
    Booking.countDocuments({ ...bookings, refund: { $ne: 'none' } }),
    Referral.countDocuments({ from: { $nin: demo } }),
    Referral.countDocuments({ from: { $nin: demo }, status: 'referred' }),
  ])
  res.json({ dau, wau, mau, newUsers, day1, day7, ridesOffered, requested, accepted, completed, paid: paid[0]?.total ?? 0, refunds, asked, referred })
})

admin.get('/issues', async (req, res) => {
  const [disputes, reports] = await Promise.all([
    Booking.find({ refund: 'disputed' }).select('-pin').populate('rider driver', 'name email phone'),
    Report.find({ open: true }).populate('from about', 'name suspended resume'),
  ])
  res.json({ disputes, reports })
})

admin.post('/disputes/:id/settle', async (req, res) => {
  const booking = await Booking.findOneAndUpdate(
    { _id: req.params.id, refund: 'disputed' },
    { refund: 'settled', $push: { history: { action: 'settle', by: req.user._id, at: new Date() } } },
  )
  if (!booking) fail(409, 'This dispute is already settled')
  await tell([booking.rider, booking.driver], 'An admin settled your refund', '/rides/trips')
  res.json({ ok: true })
})

admin.post('/reports/:id/close', async (req, res) => {
  await Report.updateOne({ _id: req.params.id }, { open: false })
  res.json({ ok: true })
})

admin.get('/users', async (req, res) => {
  const q = z.string().trim().max(60).default('').parse(req.query.q)
  const match = { $regex: RegExp.escape(q), $options: 'i' }
  res.json(await User.find({ $or: [{ name: match }, { email: match }, { phone: match }] })
    .select('name email phone hub company suspended isDemo createdAt').sort('-_id').limit(50))
})

admin.post('/users/:id/:action', async (req, res) => {
  const suspended = { suspend: true, restore: false }[req.params.action] ?? fail(404, 'Not found')
  await User.updateOne({ _id: req.params.id }, { suspended })
  if (suspended) await Session.deleteMany({ user: req.params.id })
  res.json({ ok: true })
})
