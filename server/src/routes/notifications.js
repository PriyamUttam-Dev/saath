import { Router } from 'express'
import { z } from 'zod'
import { Device, Notification } from '../models.js'
import { APP, pushKeys } from '../tell.js'

// Our server sends requests to this address, so only accept the browsers' own alert services.
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)\//
const device = z.object({
  endpoint: z.string().max(1000).regex(SERVICES, 'This browser’s alerts aren’t supported'),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
})

// The Android app sends its Firebase token instead.
const app = z.object({ token: z.string().regex(/^[\w:-]{20,4096}$/, 'That alert token isn’t valid') })

export const notifications = Router()

notifications.get('/', async (req, res) => {
  res.json(await Notification.find({ user: req.user._id }).sort('-at').limit(50))
})

notifications.post('/read', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true })
  res.json({ ok: true })
})

notifications.get('/key', async (req, res) => {
  res.json({ key: (await pushKeys()).publicKey })
})

// A browser belongs to whoever turned alerts on last.
notifications.post('/devices', async (req, res) => {
  if (req.body?.token !== undefined) {
    const { token } = app.parse(req.body)
    await Device.updateOne({ endpoint: APP + token }, { user: req.user._id }, { upsert: true })
    return res.json({ ok: true })
  }
  const { endpoint, keys } = device.parse(req.body)
  await Device.updateOne({ endpoint }, { user: req.user._id, keys }, { upsert: true })
  res.json({ ok: true })
})
