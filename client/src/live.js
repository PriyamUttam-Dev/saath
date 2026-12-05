import { io } from 'socket.io-client'

// One live connection for the whole site: fresh-data nudges, and positions during a trip.
export const socket = io({ path: '/api/live', autoConnect: false })

// Tells the server whether this page is in front, so a call to someone who isn't looking also sends an alert.
const seen = () => socket.emit('seen', document.visibilityState === 'visible')
socket.on('connect', seen)
document.addEventListener('visibilitychange', () => socket.connected && seen())
