import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { z } from 'zod'
import { readAccess } from './auth.js'
import { timeNow, today } from './dates.js'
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
