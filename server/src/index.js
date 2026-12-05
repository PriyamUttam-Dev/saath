import { createServer } from 'node:http'
import mongoose from 'mongoose'
import { app } from './app.js'
import { TEST_MODE } from './auth.js'
import { startRealtime } from './realtime.js'
import { remindTrips } from './reminders.js'
import { addSamplePeople } from './samples.js'

// Laptops use their own database name, so sample people never mix with real ones on the live site.
const dbName = process.env.MONGODB_DB || 'saath'
// Test mode shows login codes and adds sample people, so it must never touch the live database.
if (TEST_MODE && dbName === 'saath') {
  console.error('Test mode can’t use the live database "saath". Set MONGODB_DB=saath-dev in .env.')
  process.exit(1)
}
await mongoose.connect(process.env.MONGODB_URI, { dbName })
console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}`)
// Wait for the unique indexes, which stop duplicate accounts and bookings.
await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
if (TEST_MODE) await addSamplePeople()

// Checks every minute for rides and shared cabs about to leave.
setInterval(() => remindTrips().catch((err) => console.error('Reminders failed', err.message)), 60e3)

const server = createServer(app)
startRealtime(server)
const port = process.env.PORT ?? 3000
// Test mode shows login codes, so keep it off the network.
server.listen(port, TEST_MODE ? 'localhost' : undefined, () => console.log(`API running on http://localhost:${port}`))

// Render's free plan sleeps after 15 minutes without visits, and waking takes about a minute.
// Visiting our own public address every 10 minutes keeps it awake. Render gives enough free hours for one site all month.
const site = process.env.RENDER_EXTERNAL_URL
if (site) setInterval(() => fetch(`${site}/api/health`, { signal: AbortSignal.timeout(30000) }).catch((err) => console.error('Keep-awake failed', err.name)), 10 * 60e3)
