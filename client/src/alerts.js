import { registerPlugin } from '@capacitor/core'
import { api } from './api.js'

// In the Android app, alerts come through Firebase. Everywhere else, through the browser.
export const inAndroidApp = () => window.Capacitor?.getPlatform?.() === 'android'
const appPush = async () => (await import('@capacitor/push-notifications')).PushNotifications
// Our own check in MainActivity. Older app builds don't have it, and say no.
let check
const firebaseReady = () => (check ??= registerPlugin('AlertsCheck')).ready().then(({ ready }) => ready, () => false)
export const appAlertsReady = async () => inAndroidApp() && firebaseReady()

const subscription = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()

export async function alertsOn() {
  if (inAndroidApp()) return (await (await appPush()).checkPermissions()).receive === 'granted'
  return Boolean(await subscription())
}

export async function turnOffAlerts() {
  // Firebase then reports the token as gone, and the server forgets it.
  if (inAndroidApp()) return (await appPush()).unregister()
  await (await subscription())?.unsubscribe()
}

export async function turnOnAlerts() {
  if (inAndroidApp()) return turnOnAppAlerts()
  if ((await window.Notification.requestPermission()) !== 'granted') {
    throw new Error('Your browser is blocking alerts. Allow notifications for Saath in its site settings, then try again.')
  }
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const { key } = await api('/notifications/key')
  const created = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    .catch(() => { throw new Error('This browser couldn’t turn on alerts. Try Chrome, Edge, Firefox or Safari.') })
  try {
    await api('/notifications/devices', created.toJSON())
  } catch (err) {
    await created.unsubscribe()
    throw err
  }
}

async function turnOnAppAlerts() {
  if (!(await firebaseReady())) throw new Error('This version of the app can’t send alerts yet. Download the newest one from the Saath home page.')
  const push = await appPush()
  if ((await push.requestPermissions()).receive !== 'granted') {
    throw new Error('Android is blocking alerts. Allow notifications for Saath in your phone’s settings, then try again.')
  }
  const listeners = []
  const token = await new Promise((done, failed) => {
    listeners.push(push.addListener('registration', ({ value }) => done(value)))
    listeners.push(push.addListener('registrationError', () => failed(new Error('Saath couldn’t turn on alerts. Check your connection and try again.'))))
    push.register()
  }).finally(() => listeners.forEach(async (listener) => (await listener).remove()))
  await api('/notifications/devices', { token })
}

// When the app opens: asks for alerts the first time, renews the token Firebase may have changed,
// and opens the right page when someone taps an alert.
export async function startAppAlerts(open) {
  if (!(await appAlertsReady())) return
  const push = await appPush()
  if ((await push.checkPermissions()).receive !== 'denied') await turnOnAppAlerts().catch(() => {})
  push.addListener('pushNotificationActionPerformed', ({ notification }) => notification.data?.url && open(notification.data.url))
}
