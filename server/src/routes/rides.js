import { Router } from 'express'
import { z } from 'zod'
import { TEST_MODE } from '../auth.js'
import { timeNow, today, weekday } from '../dates.js'
import { circle, matchRide } from '../geo.js'
import { fail } from '../http.js'
import { hiddenFrom, PUBLIC, Ride, Trip, User } from '../models.js'
import { addSampleRide } from '../samples.js'
import { getRoute, place, stops } from './places.js'

export const futureDay = z.iso.date('Choose a date').refine((day) => day >= today(), 'Choose today or a later date')

const offer = z.object({
  from: place,
  stops,
  to: place,
  date: futureDay.optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  time: z.iso.time({ precision: -1, error: 'Choose a time' }),
  seats: z.coerce.number().int().min(1, 'Offer at least 1 seat').max(6, 'Offer up to 6 seats'),
  pricePerKm: z.coerce.number().min(0).max(3, 'The most you can ask for is ₹3 per km'),
}).refine((ride) => ride.date || ride.days.length, 'Choose a date or the days you drive')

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

rides.get('/mine', async (req, res) => {
  res.json(await Ride.find({ driver: req.user._id, active: true }).select('-route').sort('-_id'))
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
