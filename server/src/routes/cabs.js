import { Router } from 'express'
import { z } from 'zod'
import { TEST_MODE } from '../auth.js'
import { daysAgo } from '../dates.js'
import { circle, distance, locate, matchRide, MAX_WALK } from '../geo.js'
import { fail } from '../http.js'
import { Cab, hiddenFrom, PUBLIC, User } from '../models.js'
import { addSampleCab } from '../samples.js'
import { tell } from '../tell.js'
import { getRoute, place } from './places.js'
import { futureDay, runsOn } from './rides.js'

const search = z.object({ from: place, to: place, date: futureDay })
const newCab = search.extend({
  time: z.iso.time({ precision: -1, error: 'Choose a time' }),
  seats: z.coerce.number().int().min(2, 'Share with at least 1 person').max(6, 'A cab fits up to 6 people'),
})
const OPEN = { booked: false, cancelled: false }
const tellOthers = (req, cab, says) => tell(
  cab.members.map((member) => member.user).filter((user) => !user.equals(req.user._id)), `${req.user.name} ${says}`, '/trips',
)

// Everyone going to the same place, whose pickup is on the way.
const fits = (cab, from, to) => runsOn(cab, cab.date) && distance(cab.to, to) <= MAX_WALK && Boolean(matchRide(cab, from, cab.to))

// Pickups in the order the cab reaches them. The UPI ID is only for people who owe the person who booked.
function view(cab, me) {
  const { route, ...data } = cab.toObject()
  const isHost = cab.host._id.equals(me)
  if (isHost || !data.share) delete data.host.upiId
  data.members = data.members.filter((member) => member.user)
    .sort((a, b) => locate(route.coordinates, a.from).along - locate(route.coordinates, b.from).along)
  return { ...data, isHost }
}

async function findCabs({ from, to, date }, hidden) {
  const found = await Cab.find({
    ...OPEN, date, 'members.user': { $nin: hidden }, route: { $geoIntersects: { $geometry: circle(from) } },
  }).populate('host', PUBLIC).sort('time').limit(200)
  return found.filter((cab) => cab.host && cab.members.length < cab.seats && fits(cab, from, to))
    .map(({ _id, host, time, to, seats, members }) => ({ _id, host, time, to, seats, joined: members.length }))
}

export const cabs = Router()

cabs.get('/', async (req, res) => {
  const me = req.user._id
  const found = await Cab.find({ 'members.user': me, date: { $gte: daysAgo(7) } }).sort('date time')
    .populate('host', `${PUBLIC} upiId`).populate('members.user', PUBLIC)
  res.json(found.map((cab) => view(cab, me)))
})

cabs.post('/', async (req, res) => {
  const { from, ...cab } = newCab.parse(req.body)
  if (!runsOn(cab, cab.date)) fail(400, 'Choose a time that hasn’t passed')
  const { coordinates, km } = await getRoute([from, cab.to])
  if (km < 1) fail(400, 'Those places are too close together')
  await Cab.create({ ...cab, route: { coordinates }, host: req.user._id, members: [{ user: req.user._id, from }] })
  res.status(201).json({ ok: true })
})

cabs.post('/search', async (req, res) => {
  const wanted = search.parse(req.body)
  const hidden = [req.user._id, ...(await User.distinct('_id', { suspended: true })), ...(await hiddenFrom(req.user))]
  let found = await findCabs(wanted, hidden)
  if (!found.length && TEST_MODE) {
    await addSampleCab(wanted, hidden)
    found = await findCabs(wanted, hidden)
  }
  res.json(found)
})

cabs.post('/:id/join', async (req, res) => {
  const { from, to } = search.pick({ from: true, to: true }).parse(req.body)
  const hidden = await hiddenFrom(req.user)
  const cab = await Cab.findOne({ _id: req.params.id, ...OPEN, 'members.user': { $nin: hidden } })
  if (!cab || !fits(cab, from, to)) fail(404, 'That cab is no longer open')
  // One atomic step, so two people can't get the last seat.
  const joined = await Cab.findOneAndUpdate(
    { _id: cab._id, ...OPEN, 'members.user': { $ne: req.user._id }, $expr: { $lt: [{ $size: '$members' }, '$seats'] } },
    { $push: { members: { user: req.user._id, from } } },
  )
  if (!joined) fail(409, 'That cab is full, or you’re already in it')
  await tellOthers(req, cab, 'joined your shared cab')
  res.json({ ok: true })
})

// People can leave, and the person who started it can remove someone.
cabs.post('/:id/leave', async (req, res) => {
  const me = req.user._id
  const { user = String(me) } = z.object({ user: z.string().optional() }).parse(req.body)
  const leaving = user === String(me)
  const cab = await Cab.findOneAndUpdate(
    { _id: req.params.id, ...OPEN, host: leaving ? { $ne: me } : me, 'members.user': user },
    { $pull: { members: { user } } },
  )
  if (!cab) fail(409, 'This cab is already booked or cancelled')
  if (leaving) await tellOthers(req, cab, 'left your shared cab')
  else await tell([user], `${req.user.name} removed you from a shared cab`, '/trips')
  res.json({ ok: true })
})

cabs.post('/:id/cancel', async (req, res) => {
  const cab = await Cab.findOneAndUpdate({ _id: req.params.id, host: req.user._id, cancelled: false }, { cancelled: true })
  if (!cab) fail(404, 'Cab not found')
  await tellOthers(req, cab, 'cancelled your shared cab')
  res.json({ ok: true })
})

// Uber and Rapido don't tell us about the booking, so the person who booked adds the details.
cabs.post('/:id/booked', async (req, res) => {
  const { fare, plate } = z.object({
    fare: z.coerce.number().int('Enter the fare in rupees').min(1, 'Enter the total fare').max(10000, 'That fare looks too high'),
    plate: z.string().trim().min(4, 'Enter the vehicle number').max(15, 'That vehicle number is too long').toUpperCase(),
  }).parse(req.body)
  // The pipeline reads the number of people in the same step that closes the cab to new ones.
  const cab = await Cab.findOneAndUpdate(
    { _id: req.params.id, host: req.user._id, cancelled: false },
    [{ $set: { booked: true, plate: { $literal: plate }, fare, share: { $round: { $divide: [fare, { $size: '$members' }] } } } }],
    { updatePipeline: true },
  )
  if (!cab) fail(404, 'Cab not found')
  await tellOthers(req, cab, `booked your cab, ${plate}`)
  res.json({ ok: true })
})
