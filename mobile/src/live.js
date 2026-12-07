import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { io } from 'socket.io-client'
import { accessToken, renew, SITE } from './api.js'

// One live connection for the whole app: fresh-data nudges, alerts, and positions during a trip.
// The login goes in the handshake, read again on every reconnect so a renewed token is used.
export const socket = io(SITE, {
  path: '/api/live',
  transports: ['websocket'],
  autoConnect: false,
  auth: (send) => send({ token: accessToken() }),
})

// Tells the server whether the app is in front, so a call to someone who isn't looking also sends an alert.
const seen = () => socket.emit('seen', AppState.currentState === 'active')
socket.on('connect', seen)
AppState.addEventListener('change', () => socket.connected && seen())

export function useLive() {
  const client = useQueryClient()
  useEffect(() => {
    let retry
    const change = () => client.invalidateQueries()
    const refused = () => {
      if (socket.active) return
      // The server refused an expired login: renew it, then try again.
      retry = setTimeout(() => renew().then((ok) => ok && socket.connect(), () => {}), 3000)
    }
    socket.on('change', change).on('connect_error', refused).connect()
    return () => {
      clearTimeout(retry)
      socket.off('change', change).off('connect_error', refused).disconnect()
    }
  }, [client])
}
