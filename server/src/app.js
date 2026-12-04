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
import { places } from './routes/places.js'
import { referrals, resumes } from './routes/referrals.js'
import { rides } from './routes/rides.js'

export const app = express()

app.use(helmet())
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
app.use('/api/referrals', referrals)
app.use('/api/resumes', resumes)
app.use('/api/admin', requireAdmin, admin)

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))
app.use(onError)
