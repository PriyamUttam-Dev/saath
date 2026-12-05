import * as webpush from 'web-push'
import { firebase, sendFcm } from './fcm.js'
import { Device, Notification, PushKeys } from './models.js'
import { alert, notify } from './realtime.js'

// Made once and kept, because browsers tie their permission to this key.
export async function pushKeys() {
  return (await PushKeys.findById('push')) ?? PushKeys.findOneAndUpdate(
    { _id: 'push' }, { $setOnInsert: webpush.generateVAPIDKeys() }, { upsert: true, returnDocument: 'after' },
  )
}

// Can be replaced in tests.
export const push = { send: webpush.sendNotification, app: sendFcm }
// Android app devices are saved with this in front of their Firebase token.
export const APP = 'app:'

async function pushTo(users, message) {
  const all = await Device.find({ user: { $in: users } })
  // Without a Firebase key, the app gets alerts only while it's open.
  const devices = all.filter((device) => !device.endpoint.startsWith(APP) || firebase())
  if (!devices.length) return
  const { publicKey, privateKey } = await pushKeys()
  const subject = process.env.RENDER_EXTERNAL_URL ?? 'https://example.com'
  await Promise.all(devices.map(async (device) => {
    try {
      if (device.endpoint.startsWith(APP)) await push.app(device.endpoint.slice(APP.length), message)
      else await push.send({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify(message), {
        vapidDetails: { subject, publicKey, privateKey }, TTL: 86400, timeout: 10000,
      })
    } catch (err) {
      // The person turned alerts off, cleared their browser or removed the app.
      if ([404, 410].includes(err.statusCode)) await device.deleteOne()
      else console.error('Alert failed', err.statusCode ?? err.code)
    }
  }))
}

// Tells people something happened: in their notifications, on open pages and on devices with alerts on.
export async function tell(users, text, url) {
  // Repeats of something they haven't read yet, such as messages from one person, stay as one.
  await Promise.all(users.map((user) => Notification.updateOne(
    { user, text, url, read: false }, { $set: { at: new Date() } }, { upsert: true },
  )))
  notify(...users)
  alert(users, { text, url })
  // Not awaited, so a slow alert never holds up the person who caused it.
  pushTo(users, { text, url }).catch((err) => console.error('Alerts failed', err.message))
}
