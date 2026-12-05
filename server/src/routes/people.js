import { Router } from 'express'
import { z } from 'zod'
import { distance } from '../geo.js'
import { fail } from '../http.js'
import mongoose from 'mongoose'
import { daysAgo } from '../dates.js'
import { Booking, Cab, Connection, GroupMessage, hiddenFrom, mayTalk, Message, Notification, pairKey, PUBLIC, Referral, Report, Ride, User } from '../models.js'
import { notify } from '../realtime.js'
import { tell } from '../tell.js'

const NEARBY_KM = 5
const SAME_PLACE_KM = 0.3
const EARTH_KM = 6378.1

// How many of the wanted words appear in a job role. "design" also matches "designer".
const splitWords = (text = '') => text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter((word) => word.length > 1)
const roleScore = (wanted, role) => {
  const words = splitWords(role)
  return wanted.filter((want) => words.some((word) => word.startsWith(want))).length
}

async function findPerson(req) {
  const hidden = await hiddenFrom(req.user)
  const person = await User.findOne({ _id: req.params.id, name: { $exists: true }, suspended: false }).select(`${PUBLIC} location resume resumePublic`)
  if (!person || person._id.equals(req.user._id) || hidden.some((id) => id.equals(person._id))) fail(404, 'Person not found')
  return person
}

export const people = Router()

people.get('/', async (req, res) => {
  const { tab, q, role } = z.object({
    tab: z.enum(['work', 'nearby', 'other', 'referrals']), q: z.string().trim().max(60).optional(), role: z.string().max(120).optional(),
  }).parse(req.query)
  const match = q && { $regex: RegExp.escape(q), $options: 'i' }
  const me = req.user._id
  const { coordinates } = req.user.location
  // $nearSphere also sorts by distance, so people at the same workplace come first.
  // People open to giving referrals come from anywhere, closest first.
  const near = (km) => ({ $nearSphere: { $geometry: { type: 'Point', coordinates }, ...(km && { $maxDistance: km * 1000 }) } })
  const location = {
    work: near(SAME_PLACE_KM), nearby: near(NEARBY_KM), referrals: near(),
    other: { $not: { $geoWithin: { $centerSphere: [coordinates, NEARBY_KM / EARTH_KM] } } },
  }[tab]
  const query = User.find({
    _id: { $nin: [me, ...(await hiddenFrom(req.user))] },
    name: { $exists: true },
    suspended: false,
    location,
    ...(tab === 'referrals' && { workStatus: 'working', intents: 'refer' }),
    ...(q && { $or: [{ name: match }, { company: match }, { role: match }, { hub: match }, { skills: match }] }),
  }).select(PUBLIC).limit(500).lean()
  const matches = await (tab === 'other' ? query.sort('hub name') : query)
  // shortcut: ranks the first 500 people in memory, move this into the database when one area has more.
  // Sorting keeps the order above for people whose roles match equally well.
  const wanted = splitWords(role)
  const found = matches.sort((a, b) => roleScore(wanted, b.role) - roleScore(wanted, a.role)).slice(0, 60)

  const links = await Connection.find({ $or: [{ from: me }, { to: me }] })
  const byPair = new Map(links.map((link) => [link.pair, link]))
  res.json(found.map((person) => {
    const link = byPair.get(pairKey(me, person._id))
    const connection = !link ? 'none' : link.accepted ? 'connected' : link.from.equals(me) ? 'sent' : 'received'
    return { ...person, connection }
  }))
})

// One person's profile, opened by tapping their name anywhere.
people.get('/:id', async (req, res) => {
  const person = await findPerson(req)
  const link = await Connection.findOne({ pair: pairKey(req.user._id, person._id) })
  const connection = !link ? 'none' : link.accepted ? 'connected' : link.from.equals(req.user._id) ? 'sent' : 'received'
  const { location, resume, resumePublic, ...shown } = person.toObject()
  const asked = await Referral.findOne({ from: req.user._id, to: person._id }).sort('-_id').select('role status')
  // Their resume shows if they chose to share it, or if they asked you for a referral.
  const resumeShown = Boolean(resume) && (resumePublic || Boolean(await Referral.exists({ from: person._id, to: req.user._id, status: { $ne: 'declined' } })))
  res.json({ ...shown, connection, canChat: await mayTalk(req.user, person._id), resume: resumeShown, asked })
})

// Sends a request, or accepts theirs if they asked first.
people.post('/:id/connect', async (req, res) => {
  const person = await findPerson(req)
  const pair = pairKey(req.user._id, person._id)
  const accepted = await Connection.findOneAndUpdate({ pair, to: req.user._id }, { accepted: true })
  if (accepted) {
    await tell([person._id], `${req.user.name} accepted your request`, `/chats/${req.user._id}`)
  } else {
    await Connection.create({ pair, from: req.user._id, to: person._id })
    // Opens the tab and search that show this person.
    const [mine, theirs] = [req.user, person].map(({ location: { coordinates: [lng, lat] } }) => ({ lng, lat }))
    const tab = distance(mine, theirs) <= NEARBY_KM * 1000 ? 'nearby' : 'other'
    await tell([person._id], `${req.user.name} wants to connect`, `/people?${new URLSearchParams({ tab, q: req.user.name })}`)
  }
  res.json({ ok: true })
})

people.post('/:id/block', async (req, res) => {
  const person = await findPerson(req)
  await User.updateOne({ _id: req.user._id }, { $addToSet: { blocked: person._id } })
  await Connection.deleteOne({ pair: pairKey(req.user._id, person._id) })
  res.json({ ok: true })
})

people.post('/:id/report', async (req, res) => {
  const reason = z.string().trim().min(5, 'Say what happened').max(500).parse(req.body.reason)
  const about = await User.findById(req.params.id).select('_id')
  if (!about) fail(404, 'Person not found')
  await Report.create({ from: req.user._id, about: about._id, reason })
  res.status(201).json({ ok: true })
})

export const chats = Router()

async function findChatPartner(req) {
  const person = await findPerson(req)
  if (!(await mayTalk(req.user, person._id))) fail(403, 'Connect with this person before you chat')
  return person
}

const GOING = ['accepted', 'riding', 'completed']
const shortName = (place) => place.name.split(',')[0]

// Everyone going together: the driver and riders of one ride on one day ("ride.<id>.<date>"),
// or everyone in a shared cab ("cab.<id>"). Groups close a week after the day.
async function findGroup(group) {
  const [kind, id, date, extra] = group.split('.')
  if (extra || !mongoose.isValidObjectId(id)) return null
  if (kind === 'ride' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= daysAgo(7)) {
    const seats = await Booking.find({ ride: id, date, status: { $in: GOING } }).select('driver rider')
    const ride = seats.length && await Ride.findById(id).select('from to')
    if (!ride) return null
    return { title: `${shortName(ride.from)} to ${shortName(ride.to)}`, date, members: [seats[0].driver, ...seats.map((seat) => seat.rider).filter(Boolean)] }
  }
  if (kind === 'cab' && !date) {
    const cab = await Cab.findOne({ _id: id, cancelled: false, date: { $gte: daysAgo(7) } }).select('to date members')
    return cab && { title: `Cab to ${shortName(cab.to)}`, date: cab.date, cab: id, members: cab.members.map((member) => member.user) }
  }
  return null
}

async function myGroup(req) {
  const group = await findGroup(req.params.group)
  if (!group?.members.some((id) => id.equals(req.user._id))) fail(404, 'Group not found')
  return group
}

// The groups someone is in with at least two other people. With fewer, the normal chat is the same thing.
async function myGroups(me) {
  const seats = await Booking.find({ $or: [{ driver: me }, { rider: me }], status: { $in: GOING }, date: { $gte: daysAgo(7) } }).select('ride date')
  const cabs = await Cab.find({ 'members.user': me, cancelled: false, date: { $gte: daysAgo(7) } }).select('_id')
  const ids = [...new Set([...seats.map((seat) => `ride.${seat.ride}.${seat.date}`), ...cabs.map((cab) => `cab.${cab._id}`)])]
  const found = await Promise.all(ids.map(async (id) => ({ id, ...(await findGroup(id)) })))
  // Two people on a ride already have their own chat. A cab's chat is where they plan, so it opens at two.
  return found.filter((group) => group.members?.length >= (group.id.startsWith('cab.') ? 2 : 3))
}

chats.get('/group/:group', async (req, res) => {
  const me = req.user._id
  const { title, date, cab, members } = await myGroup(req)
  const people = await User.find({ _id: { $in: members } }).select(PUBLIC)
  const messages = await GroupMessage.find({ group: req.params.group }).select('-readBy').sort('-_id').limit(100)
  const { modifiedCount } = await GroupMessage.updateMany({ group: req.params.group, readBy: { $ne: me } }, { $addToSet: { readBy: me } })
  await Notification.updateMany({ user: me, url: `/chats/group/${req.params.group}`, read: false }, { read: true })
  // Only when something changed: a refresh here reloads this chat, so an unconditional one never stops.
  if (modifiedCount) notify(me)
  res.json({ title, date, cab, members: people, messages: messages.reverse() })
})

chats.post('/group/:group', async (req, res) => {
  const text = z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1,000 characters').parse(req.body.text)
  const { title, members } = await myGroup(req)
  await GroupMessage.create({ group: req.params.group, from: req.user._id, text, readBy: [req.user._id] })
  const others = members.filter((id) => !id.equals(req.user._id))
  await tell(others, `New message in ${title}`, `/chats/group/${req.params.group}`)
  res.status(201).json({ ok: true })
})

chats.get('/', async (req, res) => {
  const me = req.user._id
  const mine = { $or: [{ from: me }, { to: me }] }
  const threads = await Message.aggregate([
    { $match: mine },
    { $sort: { _id: -1 } },
    { $group: {
      _id: '$pair', last: { $first: '$$ROOT' },
      unread: { $sum: { $cond: [{ $and: [{ $eq: ['$to', me] }, { $eq: ['$read', false] }] }, 1, 0] } },
    } },
    { $sort: { 'last._id': -1 } },
  ])
  const links = await Connection.find({ ...mine, accepted: true })
  const pairs = [...new Set([...threads.map((t) => t._id), ...links.map((l) => l.pair)])]
  const otherId = (pair) => pair.split('_').find((id) => id !== String(me))
  const hidden = (await hiddenFrom(req.user)).map(String)
  const found = await User.find({ _id: { $in: pairs.map(otherId).filter((id) => !hidden.includes(id)) } }).select(PUBLIC)
  const byId = new Map(found.map((person) => [String(person._id), person]))
  const byPair = new Map(threads.map((t) => [t._id, t]))
  const groups = await Promise.all((await myGroups(me)).map(async ({ id, title, date, members }) => ({
    group: { id, title, date, members: await User.find({ _id: { $in: members.slice(0, 3) } }).select('name isDemo') },
    last: (await GroupMessage.findOne({ group: id }).sort('-_id'))?.text,
    unread: await GroupMessage.countDocuments({ group: id, readBy: { $ne: me } }),
  })))
  res.json([...groups, ...pairs.filter((pair) => byId.has(otherId(pair))).map((pair) => ({
    person: byId.get(otherId(pair)), last: byPair.get(pair)?.last.text, unread: byPair.get(pair)?.unread ?? 0,
  }))])
})

chats.get('/:id', async (req, res) => {
  const person = await findChatPartner(req)
  const pair = pairKey(req.user._id, person._id)
  const messages = await Message.find({ pair }).sort('-_id').limit(100)
  await Notification.updateMany({ user: req.user._id, url: `/chats/${person._id}`, read: false }, { read: true })
  const { modifiedCount } = await Message.updateMany({ pair, to: req.user._id, read: false }, { read: true })
  if (modifiedCount) notify(req.user._id)
  const { location, ...shown } = person.toObject()
  res.json({ person: shown, messages: messages.reverse() })
})

chats.post('/:id', async (req, res) => {
  const text = z.string().trim().min(1, 'Write a message').max(1000, 'Keep it under 1,000 characters').parse(req.body.text)
  const person = await findChatPartner(req)
  await Message.create({ pair: pairKey(req.user._id, person._id), from: req.user._id, to: person._id, text })
  await tell([person._id], `New message from ${req.user.name}`, `/chats/${req.user._id}`)
  res.status(201).json({ ok: true })
})
