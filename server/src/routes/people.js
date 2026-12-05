import { Router } from 'express'
import { z } from 'zod'
import { daysAgo } from '../dates.js'
import { distance } from '../geo.js'
import { fail } from '../http.js'
import { Booking, Cab, Connection, hiddenFrom, Message, Notification, pairKey, PUBLIC, Report, User } from '../models.js'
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
  const person = await User.findOne({ _id: req.params.id, name: { $exists: true }, suspended: false }).select(`${PUBLIC} location`)
  if (!person || person._id.equals(req.user._id) || hidden.some((id) => id.equals(person._id))) fail(404, 'Person not found')
  return person
}

export const people = Router()

people.get('/', async (req, res) => {
  const { tab, q, role } = z.object({
    tab: z.enum(['work', 'nearby', 'other']), q: z.string().trim().max(60).optional(), role: z.string().max(120).optional(),
  }).parse(req.query)
  const match = q && { $regex: RegExp.escape(q), $options: 'i' }
  const me = req.user._id
  const { coordinates } = req.user.location
  // $nearSphere also sorts by distance, so people at the same workplace come first.
  const location = tab !== 'other'
    ? { $nearSphere: { $geometry: { type: 'Point', coordinates }, $maxDistance: (tab === 'work' ? SAME_PLACE_KM : NEARBY_KM) * 1000 } }
    : { $not: { $geoWithin: { $centerSphere: [coordinates, NEARBY_KM / EARTH_KM] } } }
  const query = User.find({
    _id: { $nin: [me, ...(await hiddenFrom(req.user))] },
    name: { $exists: true },
    suspended: false,
    location,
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

// People can chat once they're connected, or while they share a ride or cab.
async function findChatPartner(req) {
  const person = await findPerson(req)
  const ids = [req.user._id, person._id]
  const allowed = (await Connection.exists({ pair: pairKey(...ids), accepted: true }))
    ?? (await Booking.exists({ rider: { $in: ids }, driver: { $in: ids }, active: true }))
    ?? (await Cab.exists({ 'members.user': { $all: ids }, cancelled: false, date: { $gte: daysAgo(7) } }))
  if (!allowed) fail(403, 'Connect with this person before you chat')
  return person
}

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
  res.json(pairs.filter((pair) => byId.has(otherId(pair))).map((pair) => ({
    person: byId.get(otherId(pair)), last: byPair.get(pair)?.last.text, unread: byPair.get(pair)?.unread ?? 0,
  })))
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
