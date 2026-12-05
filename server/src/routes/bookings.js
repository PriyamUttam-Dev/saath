import { randomInt } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { matchRide } from '../geo.js'
import { fail } from '../http.js'
import { Booking, hiddenFrom, Ride, Trip } from '../models.js'
import { notify } from '../realtime.js'
import { tell } from '../tell.js'
import { place, stops as stopList } from './places.js'
import { futureDay, runsOn } from './rides.js'

const GOING = ['accepted', 'riding', 'completed']

// Every allowed step: who can take it, which field it changes, and what that field must be first.
// The other person is told "<name> <says>".
const ACTIONS = {
  accept: { by: 'driver', field: 'status', from: ['requested'], to: 'accepted', says: 'accepted your seat request' },
  decline: { by: 'driver', field: 'status', from: ['requested'], to: 'declined', ends: true, says: 'declined your seat request' },
  cancel: { by: 'either', field: 'status', from: ['requested', 'accepted'], to: 'cancelled', ends: true, says: 'cancelled your trip together' },
  start: { by: 'driver', field: 'status', from: ['accepted'], to: 'riding', says: 'started your trip' },
  complete: { by: 'driver', field: 'status', from: ['riding'], to: 'completed', ends: true, says: 'finished your trip' },

  paid: { by: 'rider', field: 'payment', from: ['due'], to: 'marked', also: { status: { $in: GOING } }, says: 'says they’ve paid you' },
  received: { by: 'driver', field: 'payment', from: ['marked'], to: 'confirmed', says: 'got your payment' },
  notReceived: { by: 'driver', field: 'payment', from: ['marked'], to: 'due', says: 'didn’t get your payment' },

  askRefund: { by: 'rider', field: 'refund', from: ['none'], to: 'asked', also: { payment: { $in: ['marked', 'confirmed'] } }, says: 'asked for a refund' },
  sendRefund: { by: 'driver', field: 'refund', from: ['asked'], to: 'sent', says: 'says they’ve sent your refund' },
  gotRefund: { by: 'rider', field: 'refund', from: ['sent'], to: 'done', says: 'got your refund' },
  dispute: { by: 'either', field: 'refund', from: ['asked', 'sent'], to: 'disputed', says: 'asked an admin to check a refund' },
}

async function takeSeat({ ride: rideId, date }) {
  const ride = await Ride.findById(rideId)
  if (!ride) fail(404, 'That ride is no longer offered')
  try {
    await Trip.updateOne({ ride: rideId, date }, { $setOnInsert: { seatsLeft: ride.seats } }, { upsert: true })
  } catch (err) {
    if (err.code !== 11000) throw err // another request created the trip first
  }
  // One atomic step, so two people can't get the last seat.
  const trip = await Trip.findOneAndUpdate({ ride: rideId, date, seatsLeft: { $gt: 0 } }, { $inc: { seatsLeft: -1 } })
  if (!trip) fail(409, 'That ride is full')
}

const returnSeat = ({ ride, date }) => Trip.updateOne({ ride, date }, { $inc: { seatsLeft: 1 } })

// Only the rider sees the PIN. A UPI ID is shown only to the person who has to pay it.
function view(booking, me) {
  const data = booking.toObject()
  const isRider = data.rider?._id.equals(me)
  if (!isRider) delete data.pin
  if (data.driver && !(isRider && GOING.includes(data.status))) delete data.driver.upiId
  if (data.rider && (isRider || !['asked', 'sent', 'disputed'].includes(data.refund))) delete data.rider.upiId
  return { ...data, isRider }
}

export const bookings = Router()

bookings.get('/', async (req, res) => {
  const me = req.user._id
  const found = await Booking.find({ $or: [{ rider: me }, { driver: me }] })
    .select('-history').sort('-_id').limit(100)
    .populate('driver', 'name company role upiId isDemo').populate('rider', 'name company role upiId isDemo')
  // How many riders share each ride that day, so the page can offer a group chat.
  const going = found.filter((booking) => GOING.includes(booking.status)).map(({ ride, date }) => ({ ride, date }))
  const counts = going.length ? await Booking.aggregate([
    { $match: { $or: going, status: { $in: GOING } } },
    { $group: { _id: { ride: '$ride', date: '$date' }, riders: { $sum: 1 } } },
  ]) : []
  const riders = new Map(counts.map(({ _id, riders }) => [`${_id.ride}.${_id.date}`, riders]))
  res.json(found.map((booking) => ({ ...view(booking, me), riders: riders.get(`${booking.ride}.${booking.date}`) ?? 0 })))
})

bookings.post('/', async (req, res) => {
  const { rideId, from, stops, to, date } = z.object({ rideId: z.string(), from: place, stops: stopList, to: place, date: futureDay }).parse(req.body)
  const ride = await Ride.findOne({ _id: rideId, active: true, driver: { $nin: [req.user._id, ...(await hiddenFrom(req.user))] } })
  // Worked out again here, so nobody can send their own fare.
  const match = ride && runsOn(ride, date) && matchRide(ride, from, to, stops)
  if (!match) fail(404, 'That ride is no longer available')
  await Booking.create({
    ride: ride._id, driver: ride.driver, rider: req.user._id, date, time: ride.time, from, stops, to,
    km: match.km, fare: match.fare, payment: match.fare ? 'due' : 'free', pin: String(randomInt(1000, 10000)),
  })
  await tell([ride.driver], `${req.user.name} asked for a seat`, '/rides/trips')
  res.status(201).json({ ok: true })
})

bookings.post('/:id/:action', async (req, res) => {
  if (!Object.hasOwn(ACTIONS, req.params.action)) fail(404, 'Not found')
  const { by, field, from, to, also, ends, says } = ACTIONS[req.params.action]
  const me = req.user._id
  const mine = { _id: req.params.id, ...(by === 'either' ? { $or: [{ rider: me }, { driver: me }] } : { [by]: me }) }
  const booking = await Booking.findOne(mine)
  if (!booking) fail(404, 'Booking not found')
  if (to === 'riding' && req.body?.pin !== booking.pin) fail(400, 'That PIN doesn’t match. Ask the rider for it.')

  if (to === 'asked' && !req.user.upiId) fail(400, 'Add your UPI ID to your profile so the driver can refund you')

  if (to === 'accepted') await takeSeat(booking)
  const before = await Booking.findOneAndUpdate(
    { ...mine, [field]: { $in: from }, ...also },
    {
      $set: { [field]: to, ...(ends && { active: false }) },
      $push: { history: { action: req.params.action, by: me, at: new Date() } },
    },
  )
  if (to === 'accepted' && !before) await returnSeat(booking)
  if (to === 'cancelled' && before?.status === 'accepted') await returnSeat(booking)
  if (!before) fail(409, 'This has already changed. Check the latest status.')

  notify(me)
  await tell([booking.rider.equals(me) ? booking.driver : booking.rider], `${req.user.name} ${says}`, '/rides/trips')
  res.json({ ok: true })
})
