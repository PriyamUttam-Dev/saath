import { fileURLToPath } from 'node:url'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { requireAdmin, requireProfile, requireUser } from './auth.js'
import { onError } from './http.js'
import { account } from './routes/account.js'
import { admin } from './routes/admin.js'
import { bookings } from './routes/bookings.js'
import { cabs } from './routes/cabs.js'
import { chats, people } from './routes/people.js'
import { login } from './routes/login.js'
import { notifications } from './routes/notifications.js'
import { places } from './routes/places.js'
import { referrals, resumes } from './routes/referrals.js'
import { rides } from './routes/rides.js'
import { iceServers } from './realtime.js'

export const app = express()

const PRODUCTION = process.env.NODE_ENV === 'production'
// The host passes requests on, so this reads the visitor's details instead of the host's.
if (PRODUCTION) app.set('trust proxy', 1)

const MAPS = 'https://tiles.openfreemap.org'
app.use(helmet({
  contentSecurityPolicy: { directives: { connectSrc: ["'self'", MAPS, 'https://photon.komoot.io'], imgSrc: ["'self'", 'data:', 'blob:', MAPS], workerSrc: ["'self'", 'blob:'] } },
}))
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (req, res) => res.json({ ok: true }))
app.use('/api', login, account)

// People choose their workplace while setting up their profile.
app.use('/api/places', requireUser, places)

// Everything below needs a logged-in person with a finished profile.
app.use('/api', requireUser, requireProfile)
app.use('/api/rides', rides)
app.use('/api/bookings', bookings)
app.use('/api/cabs', cabs)
app.use('/api/people', people)
app.use('/api/chats', chats)
app.use('/api/notifications', notifications)
app.use('/api/referrals', referrals)
app.use('/api/resumes', resumes)
app.use('/api/admin', requireAdmin, admin)
app.get('/api/calls/ice', iceServers)

// The Android app lives on GitHub Releases, so each new version doesn't add 30 MB to the repository.
// The site keeps linking here, so old links keep working and always get the newest release.
export const APK = 'https://github.com/PriyamUttam-Dev/saath/releases/latest/download/saath.apk'
app.get('/downloads/saath.apk', (req, res) => res.redirect(302, APK))
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))
if (PRODUCTION) {
  // One server for the site and the API. Any other address opens the site, which shows the right page.
  const site = fileURLToPath(new URL('../../client/dist', import.meta.url))
  app.use(express.static(site))
  // An old tab asking for a file from an earlier version gets a clear 404, not the page.
  app.use('/assets', (req, res) => res.sendStatus(404))
  app.get('/{*page}', (req, res) => res.sendFile('index.html', { root: site }))
}
app.use(onError)
