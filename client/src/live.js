import { io } from 'socket.io-client'

// One live connection for the whole site: fresh-data nudges, and positions during a trip.
export const socket = io({ path: '/api/live', autoConnect: false })
