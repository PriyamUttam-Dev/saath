import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet } from '../../api.js'
import { formatWork } from '../../format.js'
import { INTENTS } from '../../ProfileForm.js'
import { color, font, shadow } from '../../theme.js'
import { Action, Button, Empty, Icon, Initials, Loading, Problem, Tag, Title, Txt } from '../../ui.js'

const TABS = [['nearby', 'Nearby'], ['work', 'Same office'], ['referrals', 'Referrals']]
const LEADS = {
  nearby: 'Working within 5 km of your workplace, closest first.',
  work: 'People at your workplace.',
  referrals: 'Open to giving referrals, closest first.',
  other: 'People working further away.',
}
const STATUS = { sent: 'Waiting for a reply', accepted: 'Accepted', declined: 'Declined', referred: 'Referred' }

// Network: professionals near you, at your office, and those open to referrals.
export default function Network() {
  // The tab lives in the address, so Home can open a chosen one.
  const tab = useLocalSearchParams().tab ?? 'nearby'
  const setTab = (next) => router.setParams({ tab: next })
  const [q, setQ] = useState('')
  const [typed, setTyped] = useState('')
  useEffect(() => {
    const later = setTimeout(() => setQ(typed.trim()), 300)
    return () => clearTimeout(later)
  }, [typed])
  const people = useGet(`/people?tab=${tab}&q=${encodeURIComponent(q)}&role=`)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={['top']}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={people.isRefetching} onRefresh={people.refetch} colors={[color.pink]} />}>
        <View style={s.top}>
          <Title>Network</Title>
          <Pressable accessibilityRole="button" accessibilityLabel="Chats" style={s.round} onPress={() => router.push('/chats')}>
            <Icon name="chats" size={22} />
          </Pressable>
        </View>
        <View style={s.search}>
          <Icon name="search" size={20} stroke={color.soft} />
          <TextInput value={typed} onChangeText={setTyped} placeholder="Search by name, role or company" placeholderTextColor={color.soft}
            accessibilityLabel="Search people" style={s.input} returnKeyType="search" />
        </View>
        <View style={s.tabs} accessibilityRole="tablist">
          {TABS.map(([key, label]) => {
            const on = tab === key || (key === 'nearby' && tab === 'other')
            return (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(key)} style={[s.tab, on && s.tabOn]}>
                <Text style={[s.tabText, on && { fontFamily: font.bold, color: color.ink }]}>{label}</Text>
              </Pressable>
            )
          })}
        </View>
        <Txt soft size={14}>{LEADS[tab]}</Txt>
        {tab === 'referrals' && <Requests />}
        {people.isPending && <Loading />}
        {people.error && <Problem>{people.error.message}</Problem>}
        {people.data?.length === 0 && <Empty>{q ? `No one matches “${q}” here.` : tab === 'referrals' ? 'No one has said they’re open to referrals yet.' : 'No one here yet.'}</Empty>}
        <View style={{ gap: 10 }}>
          {people.data?.map((person, i) => <Card key={person._id} person={person} i={i} />)}
        </View>
        {(tab === 'nearby' || tab === 'other') && (
          <Button kind="plain" small onPress={() => setTab(tab === 'other' ? 'nearby' : 'other')}>
            {tab === 'other' ? 'Back to people nearby' : 'See people further than 5 km away'}
          </Button>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function Card({ person, i }) {
  const connect = `/people/${person._id}/connect`
  const open = () => router.push(`/person/${person._id}`)
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 40).duration(300)}>
      <Pressable accessibilityRole="button" onPress={open} style={s.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Initials person={person} dark />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt weight="bold" size={16} numberOfLines={1}>{person.name}</Txt>
            <Txt soft size={14} numberOfLines={1}>{formatWork(person)}</Txt>
          </View>
          {person.connection === 'connected' && <Button small onPress={() => router.push(`/chats/${person._id}`)}>Message</Button>}
          {person.connection === 'none' && <Action small to={connect}>Connect</Action>}
          {person.connection === 'sent' && <Txt soft size={14}>Request sent</Txt>}
          {person.connection === 'received' && <Action small to={connect} onDone={() => router.push(`/chats/${person._id}`)}>Accept</Action>}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {person.intents?.slice(0, 2).map((intent) => INTENTS[intent] && <Tag key={intent} pink>{INTENTS[intent]}</Tag>)}
          {person.hub ? <Tag>{person.hub.split(',')[0]}</Tag> : null}
        </View>
      </Pressable>
    </Animated.View>
  )
}

// Referral requests you sent, and ones people sent you.
function Requests() {
  const referrals = useGet('/referrals')
  if (referrals.error) return <Problem>{referrals.error.message}</Problem>
  if (!referrals.data) return null
  const received = referrals.data.filter((item) => item.received)
  const sent = referrals.data.filter((item) => !item.received)
  return (
    <View style={{ gap: 10 }}>
      {received.length > 0 && <Txt weight="bold" size={18}>People asking you</Txt>}
      {received.map(({ _id, from, role, note, status }) => (
        <View key={_id} style={s.card}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Initials person={from} />
            <View style={{ flex: 1 }}>
              <Txt weight="bold" size={16}>{from.name} wants a referral for {role}</Txt>
              <Txt soft size={14}>{[formatWork(from), from.experience > 0 && `${from.experience} years of experience`].filter(Boolean).join(', ')}</Txt>
            </View>
          </View>
          {note ? <Txt size={15}>{note}</Txt> : null}
          <Tag pink>{STATUS[status]}</Tag>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {status === 'sent' && <Action small to={`/referrals/${_id}/accepted`}>Accept</Action>}
            {status === 'accepted' && <Action small to={`/referrals/${_id}/referred`}>I’ve referred them</Action>}
            {['sent', 'accepted'].includes(status) && <Action small kind="plain" to={`/referrals/${_id}/declined`}>Decline</Action>}
          </View>
        </View>
      ))}
      {sent.length > 0 && <Txt weight="bold" size={18}>You asked</Txt>}
      {sent.map(({ _id, to, role, status }) => (
        <View key={_id} style={[s.card, { flexDirection: 'row', alignItems: 'center' }]}>
          <Initials person={to} />
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={16}>{role}</Txt>
            <Txt soft size={14}>{to.name}, {formatWork(to)}</Txt>
          </View>
          <Tag pink={status === 'referred'}>{STATUS[status]}</Tag>
        </View>
      ))}
    </View>
  )
}

const s = StyleSheet.create({
  page: { padding: 20, gap: 14, paddingBottom: 32 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: color.tint },
  input: { flex: 1, fontFamily: font.medium, fontSize: 16, color: color.ink, paddingVertical: 0 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: color.tint },
  tab: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.white, ...shadow, shadowOpacity: 0.12, shadowRadius: 4, elevation: 2 },
  tabText: { fontFamily: font.semibold, fontSize: 14, color: color.soft },
  card: { gap: 10, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: color.edge },
})
