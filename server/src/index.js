import { createServer } from 'node:http'
import mongoose from 'mongoose'
import { app } from './app.js'
import { TEST_MODE } from './auth.js'
import { startRealtime } from './realtime.js'
import { addSamplePeople } from './samples.js'

// Laptops use their own database name, so sample people never mix with real ones on the live site.
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'saath' })
console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}`)
// Wait for the unique indexes, which stop duplicate accounts and bookings.
await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
if (TEST_MODE) await addSamplePeople()

const server = createServer(app)
startRealtime(server)
const port = process.env.PORT ?? 3000
// Test mode shows login codes, so keep it off the network.
server.listen(port, TEST_MODE ? 'localhost' : undefined, () => console.log(`API running on http://localhost:${port}`))
