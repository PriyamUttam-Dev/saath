import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, logOut, SITE, useMe } from '../../api.js'
import { formatTime, formatWork } from '../../format.js'
import { short } from '../../places.js'
import { INTENTS } from '../../ProfileForm.js'
import { color } from '../../theme.js'
import { asParam, savedPlaces } from '../../trip.js'
import { Button, Icon, Initials, Problem, Tag, Title, Txt } from '../../ui.js'

export default function Profile() {
  const { data: me } = useMe()
  const { work, commute } = savedPlaces(me)
  const [problem, setProblem] = useState('')
  const leave = () => logOut().catch((err) => setProblem(err.message))
  const remove = () => Alert.alert('Delete your account?', 'Your profile, rides, chats and connections are deleted. This can’t be undone.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => api('/me', undefined, 'DELETE').then(logOut, (err) => setProblem(err.message)) },
  ])
  const rows = [
    ['Edit your profile', 'you', () => router.push('/edit')],
    [commute ? `Daily trip: ${short(commute.from)} to ${short(commute.to)}, ${formatTime(commute.leave)}` : 'Set your daily trip', 'home',
      () => router.push({ pathname: '/where', params: { trip: asParam({ from: commute?.from, to: commute?.to ?? work, time: commute?.leave, save: true }) } })],
    ['Notifications and alerts', 'bell', () => router.push('/notifications')],
    ['Chats', 'chats', () => router.push('/chats')],
    ['Resume and links (on the website)', 'next', () => WebBrowser.openBrowserAsync(`${SITE}/profile`)],
    ['Privacy', 'shield', () => WebBrowser.openBrowserAsync(`${SITE}/privacy`)],
  ]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={['top']}>
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.head}>
          <Initials person={me} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <Title size={24}>{me.name}</Title>
            <Txt soft size={15}>{formatWork(me)}</Txt>
            <Txt soft size={14}>{me.hub}</Txt>
          </View>
        </View>
        {me.intents?.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {me.intents.map((intent) => INTENTS[intent] && <Tag key={intent} pink>{INTENTS[intent]}</Tag>)}
          </View>
        )}
        {!me.upiId && <Txt soft size={15}>Add a UPI ID to your profile to be paid for the seats you offer.</Txt>}
        <View>
          {rows.map(([label, icon, onPress]) => (
            <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: color.tint }]}>
              <View style={s.icon}><Icon name={icon} size={20} /></View>
              <Txt weight="semibold" size={16} style={{ flex: 1 }} numberOfLines={2}>{label}</Txt>
              <Icon name="next" size={18} stroke={color.soft} />
            </Pressable>
          ))}
        </View>
        {problem ? <Problem>{problem}</Problem> : null}
        <Button kind="plain" onPress={leave}>Log out</Button>
        <Button kind="quiet" small onPress={remove}>Delete my account</Button>
        <Txt soft size={13} style={{ textAlign: 'center' }}>Signed in as {me.email}</Txt>
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  page: { padding: 20, gap: 18 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 4, borderRadius: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
})
