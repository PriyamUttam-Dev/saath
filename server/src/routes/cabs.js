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
const time = z.iso.time({ precision: -1, error: 'Choose a time' })
const seats = z.coerce.number().int().min(2, 'Share with at least 1 person').max(6, 'A cab fits up to 6 people')
const newCab = search.extend({ time, seats })
const APPS = ['Uber', 'Rapido', 'Ola', 'Other']
const OPEN = { booked: false, cancelled: false }
const groupChat = (cab) => `/chats/group/cab.${cab._id}`
const tellOthers = (req, cab, says, url = '/rides/trips') => tell(
  cab.members.map((member) => member.user).filter((user) => !user.equals(req.user._id)), `${req.user.name} ${says}`, url,
)

// Anyone whose pickup and drop are both on the cab's way, within a short walk, in that order.
// The drop can be before the cab's end, like an office on the way.
const fits = (cab, from, to) => runsOn(cab, cab.date) && Boolean(matchRide(cab, from, to))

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
    .map(({ _id, host, time, to, seats, members, meet }) => ({ _id, host, time, to, seats, meet, from: members[0].from, joined: members.length }))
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
    // A drop is only kept when it's before the cab's end, like an office on the way.
    { $push: { members: { user: req.user._id, from, ...(distance(to, cab.to) > MAX_WALK && { to }) } } },
    { new: true },
  )
  if (!joined) fail(409, 'That cab is full, or you’re already in it')
  if (joined.members.length < joined.seats) await tellOthers(req, joined, 'joined your shared cab', groupChat(joined))
  else {
    // The last seat is taken: everyone plans the pickup and booking together.
    await tellOthers(req, joined, `took the last seat. Your cab to ${joined.to.name.split(',')[0]} is full, so agree on a pickup`, groupChat(joined))
    await tell([req.user._id], 'Your shared cab is full. Agree on a pickup in the group chat', groupChat(joined))
  }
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
  else await tell([user], `${req.user.name} removed you from a shared cab`, '/rides/trips')
  res.json({ ok: true })
})

// The person who started it can change the time or the size while it's open.
cabs.patch('/:id', async (req, res) => {
  const change = z.object({ time, seats }).parse(req.body)
  const cab = await Cab.findOne({ _id: req.params.id, host: req.user._id, ...OPEN })
  if (!cab) fail(404, 'This cab is already booked or cancelled')
  if (change.seats < cab.members.length) fail(400, `${cab.members.length} people have joined, so it needs at least ${cab.members.length} seats`)
  if (!runsOn({ ...cab.toObject(), time: change.time }, cab.date)) fail(400, 'Choose a time that hasn’t passed')
  const moved = change.time !== cab.time
  // Only if nobody joined or left in between, so the size check above still holds.
  const saved = await Cab.findOneAndUpdate({ _id: cab._id, ...OPEN, members: { $size: cab.members.length } }, { ...change, ...(moved && { reminded: false }) })
  if (!saved) fail(409, 'Someone just joined or left. Try again.')
  if (moved) await tellOthers(req, cab, `moved your shared cab to ${change.time}`)
  res.json({ ok: true })
})

// Anyone in the cab can set one place to meet, so the cab makes one stop instead of several.
cabs.post('/:id/meet', async (req, res) => {
  const meet = place.parse(req.body.meet)
  const cab = await Cab.findOneAndUpdate({ _id: req.params.id, ...OPEN, 'members.user': req.user._id }, { meet })
  if (!cab) fail(404, 'This cab is already booked or cancelled')
  await tellOthers(req, cab, `set the pickup for your shared cab: ${meet.name.split(',')[0]}`, groupChat(cab))
  res.json({ ok: true })
})

// Anyone in the cab can say what Uber, Rapido or Ola is showing, so the group picks the cheapest.
cabs.post('/:id/quote', async (req, res) => {
  const quote = z.object({
    app: z.enum(APPS, 'Choose the app'),
    fare: z.coerce.number().int('Enter the fare in rupees').min(1, 'Enter the fare').max(10000, 'That fare looks too high'),
  }).parse(req.body)
  const me = req.user._id
  const cab = await Cab.findOne({ _id: req.params.id, ...OPEN, 'members.user': me })
  if (!cab) fail(404, 'This cab is already booked or cancelled')
  // One price per person per app: a newer one replaces theirs.
  await Cab.updateOne({ _id: cab._id }, { $pull: { quotes: { by: me, app: quote.app } } })
  await Cab.updateOne({ _id: cab._id }, { $push: { quotes: { ...quote, by: me, at: new Date() } } })
  await tellOthers(req, cab, `found ${quote.app} for ₹${quote.fare}, about ₹${Math.ceil(quote.fare / cab.members.length)} each`, groupChat(cab))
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
