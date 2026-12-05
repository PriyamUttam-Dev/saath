import { Router } from 'express'
import { z } from 'zod'
import { TEST_MODE } from '../auth.js'
import { timeNow, today, weekday } from '../dates.js'
import { circle, matchRide } from '../geo.js'
import { fail } from '../http.js'
import { Booking, hiddenFrom, PUBLIC, Ride, Trip, User } from '../models.js'
import { addSampleRide } from '../samples.js'
import { tell } from '../tell.js'
import { getRoute, place, stops } from './places.js'

export const futureDay = z.iso.date('Choose a date').refine((day) => day >= today(), 'Choose today or a later date')

const plan = z.object({
  date: futureDay.optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  time: z.iso.time({ precision: -1, error: 'Choose a time' }),
  seats: z.coerce.number().int().min(1, 'Offer at least 1 seat').max(6, 'Offer up to 6 seats'),
  pricePerKm: z.coerce.number().min(0).max(3, 'The most you can ask for is ₹3 per km'),
})
const hasDay = (ride) => ride.date || ride.days.length
const offer = plan.extend({ from: place, stops, to: place }).refine(hasDay, 'Choose a date or the days you drive')
// The places stay fixed once offered: riders asked for a seat on that route.
const change = plan.refine(hasDay, 'Choose a date or the days you drive')
const COMING = ['requested', 'accepted', 'riding']
const drivesOn = (ride, day) => ride.date === day || (!ride.date && ride.days.includes(weekday(day)))

export const runsOn = (ride, day) =>
  (ride.date === day || (!ride.date && ride.days.includes(weekday(day)))) && (day > today() || ride.time > timeNow())

export const rides = Router()

rides.post('/', async (req, res) => {
  const ride = offer.parse(req.body)
  if (ride.pricePerKm > 0 && !req.user.upiId) fail(400, 'Add your UPI ID to your profile so riders can pay you')
  const { coordinates, km } = await getRoute([ride.from, ...ride.stops, ride.to])
  if (km < 1) fail(400, 'Those places are too close together')
  await Ride.create({ ...ride, km, route: { coordinates }, driver: req.user._id })
  res.status(201).json({ ok: true })
})

// Your rides, with who asked or is coming on each day, and the seats left that day.
rides.get('/mine', async (req, res) => {
  const mine = await Ride.find({ driver: req.user._id, active: true }).select('-route').sort('-_id')
  const ids = mine.map((ride) => ride._id)
  const seats = await Booking.find({ ride: { $in: ids }, active: true, status: { $in: COMING }, date: { $gte: today() } })
    .select('ride date status rider from to').populate('rider', PUBLIC).sort('date')
  const trips = await Trip.find({ ride: { $in: ids }, date: { $gte: today() } })
  res.json(mine.map((ride) => ({
    ...ride.toObject(),
    coming: seats.filter((seat) => seat.ride.equals(ride._id)),
    seatsLeft: Object.fromEntries(trips.filter((trip) => trip.ride.equals(ride._id)).map((trip) => [trip.date, trip.seatsLeft])),
  })))
})

rides.patch('/:id', async (req, res) => {
  const next = change.parse(req.body)
  const ride = await Ride.findOne({ _id: req.params.id, driver: req.user._id, active: true })
  if (!ride) fail(404, 'Ride not found')
  if (next.pricePerKm > 0 && !req.user.upiId) fail(400, 'Add your UPI ID to your profile so riders can pay you')
  const after = { date: next.date ?? null, days: next.date ? [] : next.days }
  const seats = await Booking.find({ ride: ride._id, active: true, status: { $in: ['requested', 'accepted'] }, date: { $gte: today() } }).populate('rider', 'name')
  const dropped = seats.find((seat) => !drivesOn(after, seat.date))
  if (dropped) fail(400, `${dropped.rider?.name ?? 'Someone'} has a seat on ${dropped.date}. Keep that day, or cancel their seat first.`)

  const trips = await Trip.find({ ride: ride._id, date: { $gte: today() } })
  const taken = Math.max(0, ...trips.map((trip) => ride.seats - trip.seatsLeft))
  if (next.seats < taken) fail(400, `${taken} seats are taken on one day, so offer at least ${taken}`)
  // shortcut: a seat taken between the check above and this update could leave a day one seat over; fine at this size, use a transaction if it grows
  if (next.seats !== ride.seats) await Trip.updateMany({ ride: ride._id, date: { $gte: today() } }, { $inc: { seatsLeft: next.seats - ride.seats } })
  await Ride.updateOne({ _id: ride._id }, { ...after, time: next.time, seats: next.seats, pricePerKm: next.pricePerKm })

  if (next.time !== ride.time) {
    // Riders already asked for this time, so their trips move with it and they're told.
    await Booking.updateMany({ _id: { $in: seats.map((seat) => seat._id) } }, { time: next.time, reminded: false })
    const riders = [...new Set(seats.map((seat) => String(seat.rider?._id)).filter((id) => id !== 'undefined'))]
    await tell(riders, `${req.user.name} now leaves at ${next.time}`, '/rides/trips')
  }
  res.json({ ok: true })
})

rides.delete('/:id', async (req, res) => {
  const { matchedCount } = await Ride.updateOne({ _id: req.params.id, driver: req.user._id }, { active: false })
  if (!matchedCount) fail(404, 'Ride not found')
  res.json({ ok: true })
})

async function findRides({ from, stops, to, date }, hidden) {
  const near = (spot) => ({ route: { $geoIntersects: { $geometry: circle(spot) } } })
  const found = await Ride.find({ active: true, driver: { $nin: hidden }, $and: [near(from), near(to)] })
    .populate('driver', PUBLIC).limit(200)
  const trips = await Trip.find({ ride: { $in: found.map((ride) => ride._id) }, date })
  const seatsLeft = new Map(trips.map((trip) => [String(trip.ride), trip.seatsLeft]))

  return found
    .filter((ride) => ride.driver && runsOn(ride, date))
    .map((ride) => ({
      _id: ride._id, driver: ride.driver, time: ride.time, from: ride.from, to: ride.to,
      seats: seatsLeft.get(String(ride._id)) ?? ride.seats,
      match: matchRide(ride, from, to, stops),
    }))
    .filter((ride) => ride.match && ride.seats > 0)
    .sort((a, b) => a.match.walk - b.match.walk)
}

rides.post('/search', async (req, res) => {
  const search = z.object({ from: place, stops, to: place, date: futureDay }).parse(req.body)
  const hidden = [req.user._id, ...(await User.distinct('_id', { suspended: true })), ...(await hiddenFrom(req.user))]
  let found = await findRides(search, hidden)
  if (!found.length && TEST_MODE) {
    await addSampleRide(search, hidden)
    found = await findRides(search, hidden)
  }
  res.json(found)
})
