import { api } from './api.js'

const subscription = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()

export const alertsOn = async () => Boolean(await subscription())
export const turnOffAlerts = async () => { await (await subscription())?.unsubscribe() }

export async function turnOnAlerts() {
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
