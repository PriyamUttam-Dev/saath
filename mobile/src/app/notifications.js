import { useEffect, useState } from 'react'
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet, useSend } from '../api.js'
import { alertsOn, openUrl, turnOnAlerts } from '../alerts.js'
import { color } from '../theme.js'
import { BackButton, Button, Loading, Problem, Title, Txt } from '../ui.js'

const when = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

export default function Notifications() {
  const list = useGet('/notifications')
  const { mutate } = useSend()
  const unread = list.data?.some((item) => !item.read)
  useEffect(() => { if (unread) mutate(['/notifications/read']) }, [unread, mutate])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <View style={s.top}><BackButton /><Title size={24}>Notifications</Title></View>
      <FlatList data={list.data} keyExtractor={(item) => item._id} contentContainerStyle={{ padding: 20, gap: 10 }}
        onRefresh={list.refetch} refreshing={list.isRefetching}
        ListHeaderComponent={<><Alerts />{list.isPending && <Loading />}{list.error && <Problem>{list.error.message}</Problem>}</>}
        ListEmptyComponent={list.data && <Txt soft style={{ paddingVertical: 20 }}>Nothing yet. Requests, messages and trip changes will show up here.</Txt>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => openUrl(item.url)} style={[s.item, !item.read && { borderColor: color.pink }]}>
            <Txt weight={item.read ? 'regular' : 'semibold'}>{item.text}</Txt>
            <Txt soft size={13}>{when(item.at)}</Txt>
          </Pressable>
        )} />
    </SafeAreaView>
  )
}

// Alerts that arrive while Saath is closed.
function Alerts() {
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useEffect(() => { alertsOn().then(setOn, () => setOn(false)) }, [])
  if (on === null) return null
  const turnOn = async () => {
    setBusy(true)
    setProblem('')
    try {
      await turnOnAlerts()
      setOn(true)
    } catch (err) {
      setProblem(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={s.alerts}>
      <Txt size={15}>{on ? 'Alerts are on. Ride requests, messages, calls and reminders 5 minutes before a ride reach you even when Saath is closed.'
        : 'Turn on alerts to hear about ride requests, messages and calls, and get a reminder 5 minutes before a ride, even when Saath is closed.'}</Txt>
      {on ? <Button small kind="plain" onPress={() => Linking.openSettings()}>Change in phone settings</Button>
        : <Button small busy={busy} onPress={turnOn}>Turn on alerts</Button>}
      {problem ? <Problem>{problem}</Problem> : null}
    </View>
  )
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  item: { gap: 4, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: color.edge },
  alerts: { gap: 10, padding: 16, marginBottom: 14, borderRadius: 18, backgroundColor: color.tint },
})
