import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { z } from 'zod'
import { readAccess } from './auth.js'
import { timeNow, today } from './dates.js'
import { Booking, mayTalk, User } from './models.js'
import { tell } from './tell.js'

let io

const position = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
// Phones report position many times a second. One every few seconds is enough to follow a car.
const SHARE_EVERY_MS = 3000

export function startRealtime(server) {
  io = new Server(server, { path: '/api/live' })
  io.use((socket, next) => {
    cookieParser()(socket.request, {}, () => {
      // The app sends its token when it connects; browsers send their cookie.
      const token = socket.handshake.auth?.token
      socket.data.userId = readAccess(typeof token === 'string' ? token : socket.request.cookies.access)
      next(socket.data.userId ? undefined : new Error('Log in to continue'))
    })
  })
  io.on('connection', (socket) => {
    socket.join(socket.data.userId)
    // Whether the person is looking at this page. Someone who isn't gets an alert when called.
    socket.on('seen', (visible) => { socket.data.visible = visible === true })
    socket.on('where', (data) => shareWhere(socket, data).catch((err) => console.error('Position failed', err.message)))
    // One page's call messages are handled in order. Connection details (ICE) follow the offer within milliseconds,
    // and would be dropped if they overtook the offer while its permission check waits on the database.
    let calls = Promise.resolve()
    socket.on('call', (data) => { calls = calls.then(() => relayCall(socket, data)).catch((err) => console.error('Call failed', err.message)) })
  })
}

// Tells people's open pages to fetch fresh data. It carries no private data itself.
export function notify(...userIds) {
  io?.to(userIds.map(String)).emit('change')
}

// Pops up a notification on people's open pages, the same text they'd find under the bell.
export function alert(userIds, message) {
  io?.to(userIds.map(String)).emit('alert', message)
}

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
// The rider starts showing the driver where to pick them up this long before the ride leaves.
const PICKUP_MINUTES = 60
export const pickupSoon = (trip) => trip.status === 'accepted' && trip.date === today() && minutes(timeNow()) >= minutes(trip.time) - PICKUP_MINUTES

// Who may see this person move. On a running trip, the driver sees each rider and each rider sees the driver.
// Before pickup, only the driver sees the rider, so they can find them. The driver's place stays private until the trip starts.
export async function watchers(userId) {
  const trips = await Booking.find({
    $and: [{ $or: [{ driver: userId }, { rider: userId }] }, { $or: [{ status: 'riding' }, { status: 'accepted', date: today() }] }],
  }).select('driver rider status date time')
  return trips.filter((trip) => trip.status === 'riding' || (pickupSoon(trip) && trip.rider?.equals(userId)))
    .map((trip) => (trip.driver.equals(userId) ? trip.rider : trip.driver)).filter(Boolean).map(String)
}

// Passed straight on and never stored, so there is no trail of where anyone went.
async function shareWhere(socket, data) {
  const now = Date.now()
  const spot = position.safeParse(data)
  if (!spot.success || now - (socket.data.sharedAt ?? 0) < SHARE_EVERY_MS) return
  socket.data.sharedAt = now
  const to = await watchers(socket.data.userId)
  if (to.length) io.to(to).emit('position', { user: socket.data.userId, ...spot.data, at: now })
}

// Voice calls run browser to browser (WebRTC). The server only passes the setup messages between two people
// who may talk, so it never hears the call.
const id = z.string().regex(/^[a-f\d]{24}$/)
const callMessage = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['offer', 'answer']), to: id, sdp: z.object({ type: z.enum(['offer', 'answer']), sdp: z.string().max(20000) }) }),
  z.object({ type: z.literal('ice'), to: id, candidate: z.object({
    candidate: z.string().max(2000), sdpMid: z.string().max(100).nullish(), sdpMLineIndex: z.number().int().nullish(), usernameFragment: z.string().max(200).nullish(),
  }) }),
  z.object({ type: z.literal('end'), to: id, reason: z.enum(['hangup', 'declined', 'busy', 'missed', 'failed']) }),
])

async function relayCall(socket, data) {
  const message = callMessage.safeParse(data)
  if (!message.success) return
  const { type, to } = message.data
  const me = socket.data.userId
  socket.data.callable ??= new Set()
  const back = (reason) => socket.emit('call', { type: 'end', from: { _id: to }, reason })

  if (type === 'ice') {
    // Candidates only go to someone this page already called or answered.
    if (socket.data.callable.has(to)) io.to(to).emit('call', { ...message.data, from: { _id: me } })
    return
  }
  const user = await User.findById(me).select('name blocked suspended')
  if (!user || user.suspended || !(await mayTalk(user, to))) return type === 'end' ? undefined : back('not-allowed')
  if (type === 'end') {
    socket.data.callable.delete(to)
    if (message.data.reason === 'missed') await tell([to], `Missed call from ${user.name}`, `/chats/${me}`)
    return io.to(to).emit('call', { ...message.data, from: { _id: me } })
  }
  socket.data.callable.add(to)
  if (type === 'offer') {
    const pages = await io.in(to).fetchSockets()
    if (!pages.length) {
      await tell([to], `Missed call from ${user.name}`, `/chats/${me}`)
      return back('offline')
    }
    // Saath is open but in the background, such as the app behind another one. The alert brings them to the call.
    if (!pages.some((page) => page.data.visible)) await tell([to], `${user.name} is calling you`, `/chats/${me}`)
  }
  // Another of their pages answered, so the rest stop ringing.
  if (type === 'answer') socket.to(me).emit('call', { type: 'end', from: { _id: to }, reason: 'answered-elsewhere' })
  io.to(to).emit('call', { ...message.data, from: { _id: me, name: user.name } })
}

// Where two phones look for each other. STUN finds each one's public address. Some mobile networks and office
// firewalls block a direct path, so with a Cloudflare TURN key the audio can go through Cloudflare's relay instead.
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }]
export async function iceServers(req, res) {
  const { TURN_KEY_ID: key, TURN_KEY_API_TOKEN: token } = process.env
  if (!key || !token) return res.json({ iceServers: STUN })
  // shortcut: fresh relay credentials for each call; cache them per person if calls get busy.
  const reply = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${key}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 4 * 60 * 60 }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null)
  const servers = reply?.ok && (await reply.json().catch(() => null))?.iceServers
  if (!servers) console.error('TURN credentials failed', reply?.status)
  res.json({ iceServers: servers || STUN })
}
