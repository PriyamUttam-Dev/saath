import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { readAccess } from './auth.js'

let io

export function startRealtime(server) {
  io = new Server(server, { path: '/api/live' })
  io.use((socket, next) => {
    cookieParser()(socket.request, {}, () => {
      socket.data.userId = readAccess(socket.request.cookies.access)
      next(socket.data.userId ? undefined : new Error('Log in to continue'))
    })
  })
  io.on('connection', (socket) => socket.join(socket.data.userId))
}

// Tells people's open pages to fetch fresh data. It carries no private data itself.
export function notify(...userIds) {
  io?.to(userIds.map(String)).emit('change')
}
