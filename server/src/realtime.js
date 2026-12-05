import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { z } from 'zod'
import { readAccess } from './auth.js'
import { Booking } from './models.js'

let io

const position = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
// Phones report position many times a second. One every few seconds is enough to follow a car.
const SHARE_EVERY_MS = 3000

export function startRealtime(server) {
  io = new Server(server, { path: '/api/live' })
  io.use((socket, next) => {
    cookieParser()(socket.request, {}, () => {
      socket.data.userId = readAccess(socket.request.cookies.access)
      next(socket.data.userId ? undefined : new Error('Log in to continue'))
    })
  })
  io.on('connection', (socket) => {
    socket.join(socket.data.userId)
    socket.on('where', (data) => shareWhere(socket, data).catch((err) => console.error('Position failed', err.message)))
  })
}

// Tells people's open pages to fetch fresh data. It carries no private data itself.
export function notify(...userIds) {
  io?.to(userIds.map(String)).emit('change')
}

// Who may see this person move: on a running trip, the driver sees each rider and each rider sees the driver.
export async function watchers(userId) {
  const trips = await Booking.find({ status: 'riding', $or: [{ driver: userId }, { rider: userId }] }).select('driver rider')
  return trips.map((trip) => (trip.driver.equals(userId) ? trip.rider : trip.driver)).filter(Boolean).map(String)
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
