import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { api } from './api.js'
import { socket } from './live.js'

// While the app is open, alerts arrive over the live connection and pop up inside it,
// so the phone's own banner is only needed when that connection is down.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: !socket.connected, shouldShowList: true, shouldPlaySound: !socket.connected, shouldSetBadge: false,
  }),
})

// The server links alerts to website pages. These are the app's screens for them.
export function openUrl(url = '/') {
  const [path, query = ''] = url.split('?')
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'chats' && parts[1] === 'group' && parts[2]) return router.push(`/chats/group/${parts[2]}`)
  if (parts[0] === 'chats' && parts[1]) return router.push(`/chats/${parts[1]}`)
  if (parts[0] === 'chats') return router.push('/chats')
  if (parts[0] === 'people' && parts[1]) return router.push(`/person/${parts[1]}`)
  if (parts[0] === 'people' || parts[0] === 'referrals') return router.navigate(query.includes('referrals') || parts[0] === 'referrals' ? '/network?tab=referrals' : '/network')
  if (parts[0] === 'rides' || parts[0] === 'trips') return router.navigate('/rides')
  if (parts[0] === 'notifications') return router.push('/notifications')
  if (parts[0] === 'profile') return router.navigate('/profile')
  return router.navigate('/')
}

export async function alertsOn() {
  return (await Notifications.getPermissionsAsync()).granted
}

export async function turnOnAlerts() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Rides, chats and calls', importance: AndroidImportance.HIGH, lightColor: '#c8145c',
    })
  }
  const asked = await Notifications.requestPermissionsAsync()
  if (!asked.granted) throw new Error('Your phone is blocking alerts. Allow notifications for Saath in its settings, then try again.')
  // shortcut: iOS needs an Apple push key on the server before this token works; Android uses Firebase directly.
  const { data: token } = await Notifications.getDevicePushTokenAsync()
  await api('/notifications/devices', { token })
}

// When someone is logged in: turns alerts on the first time (and renews the token Firebase may have changed),
// and opens the right screen when an alert is tapped, even one that started the app.
export function useAlerts() {
  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    Notifications.getPermissionsAsync()
      .then(({ status }) => status !== 'denied' && turnOnAlerts())
      .catch(() => {})
  }, [])
  useEffect(() => {
    const url = tapped?.notification.request.content.data?.url
    if (url && tapped.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) openUrl(url)
  }, [tapped])
}
