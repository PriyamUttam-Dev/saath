import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGet, useMe } from '../../api.js'
import { formatFare, formatTime, formatWalk } from '../../format.js'
import { short } from '../../places.js'
import { here } from '../../PlaceSearch.js'
import RouteMap from '../../RouteMap.js'
import { color, font, shadow } from '../../theme.js'
import { asParam, greeting, minutes, nextCommute, savedPlaces } from '../../trip.js'
import { Chip, Icon, Initials, Title, Txt } from '../../ui.js'

// People lists stop at 60, so a full list means at least that many.
const count = (list) => (list ? (list.length >= 60 ? '60+' : String(list.length)) : '…')

// Home: a map of where you are, and the one question that matters: where are you going?
export default function Home() {
  const { data: me } = useMe()
  const { top } = useSafeAreaInsets()
  const { work, commute } = savedPlaces(me)
  const [spot, setSpot] = useState(null)
  const next = commute && nextCommute(commute)
  const chats = useGet('/chats').data
  const unread = chats?.reduce((total, chat) => total + chat.unread, 0) ?? 0
  const news = useGet('/notifications').data?.filter((item) => !item.read).length ?? 0
  const asks = useGet('/bookings').data?.filter((trip) => !trip.isRider && trip.status === 'requested').length
  const go = (trip) => router.push({ pathname: '/where', params: { trip: asParam(trip) } })

  return (
    <View style={{ flex: 1, backgroundColor: color.map }}>
      <View style={s.map}>
        <RouteMap center={spot ?? commute?.from ?? work} people={spot ? [{ id: 'me', ...spot, mine: true }] : []} top={top} />
      </View>
      <View style={[s.top, { top: top + 8 }]}>
        <Text style={s.brand} accessibilityLanguage="hi" accessibilityLabel="Saath">साथ</Text>
        <View style={{ flex: 1 }} />
        <Round label={`Chats${unread ? `, ${unread} unread` : ''}`} icon="chats" count={unread} onPress={() => router.push('/chats')} />
        <Round label={`Notifications${news ? `, ${news} new` : ''}`} icon="bell" count={news} onPress={() => router.push('/notifications')} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Show my location" style={s.locate}
        onPress={() => here().then(setSpot, () => {})}>
        <Icon name="locate" size={22} />
      </Pressable>

      <ScrollView style={s.sheet} contentContainerStyle={s.sheetInside} showsVerticalScrollIndicator={false}>
        <View style={s.handle} />
        <View style={{ gap: 2 }}>
          <Txt soft size={15}>{greeting()}, {me.name.split(' ')[0]}</Txt>
          <Title size={26}>Where are you going?</Title>
        </View>
        <Pressable accessibilityRole="button" style={s.whereTo} onPress={() => go({ from: commute?.from, to: null })}>
          <Icon name="search" size={22} />
          <Txt weight="semibold" size={18} style={{ flex: 1 }}>Where to?</Txt>
          <View style={s.now}><Icon name="clock" size={16} /><Txt weight="semibold" size={14}>Now</Txt></View>
        </Pressable>
        <View style={s.chips}>
          {commute && <Chip icon="home" label={short(commute.from)} onPress={() => go({ from: commute.to, to: commute.from })} />}
          {work && <Chip icon="pin" label={short(work)} onPress={() => go({ from: commute?.from, to: work })} />}
        </View>

        {asks > 0 && (
          <Pressable accessibilityRole="button" style={s.asks} onPress={() => router.navigate('/rides')}>
            <Txt weight="bold" style={{ flex: 1, color: color.white }}>{asks === 1 ? '1 person wants' : `${asks} people want`} a seat in your car</Txt>
            <Icon name="next" stroke={color.white} />
          </Pressable>
        )}

        <View style={{ gap: 10 }}>
          <Txt weight="bold" size={18}>Ways to go</Txt>
          <View style={s.ways}>
            <Way icon="car" label="Seat in a car" onPress={() => go({ from: commute?.from, to: null, mode: 'find' })} />
            <Way icon="people" label="Share a cab" onPress={() => go({ from: commute?.from, to: null, mode: 'cab' })} />
            <Way icon="plus" label="Offer a seat" onPress={() => router.push({ pathname: '/offer', params: { trip: asParam({ from: commute?.from, to: commute?.to ?? work }) } })} />
          </View>
        </View>

        {next ? <Commute next={next} /> : (
          <Pressable accessibilityRole="button" style={s.commute} onPress={() => router.push({ pathname: '/where', params: { trip: asParam({ to: work, save: true }) } })}>
            <Txt weight="bold">Set your daily trip</Txt>
            <Txt soft size={15}>Where do you go most days? We’ll find people going your way. Only you see these places.</Txt>
          </Pressable>
        )}
        <Matches me={me} />
      </ScrollView>
    </View>
  )
}

const Round = ({ label, icon, count: n, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.round}>
    <Icon name={icon} size={22} />
    {n > 0 && <View style={s.badge}><Text style={s.badgeText}>{n > 9 ? '9+' : n}</Text></View>}
  </Pressable>
)

const Way = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.way, pressed && { backgroundColor: color.line }]}>
    <Icon name={icon} size={26} />
    <Txt weight="semibold" size={14} style={{ textAlign: 'center' }}>{label}</Txt>
  </Pressable>
)

// Your next daily trip, with the drivers already going that way around that time.
function Commute({ next }) {
  const search = { from: next.from, to: next.to, date: next.date }
  const rides = useQuery({ queryKey: ['/rides/search', search] })
  const near = rides.data?.filter((ride) => Math.abs(minutes(ride.time) - minutes(next.time)) <= 60)
  const best = near?.slice().sort((a, b) => Math.abs(minutes(a.time) - minutes(next.time)) - Math.abs(minutes(b.time) - minutes(next.time)))[0]
  return (
    <Pressable accessibilityRole="button" style={s.commute}
      onPress={() => router.push({ pathname: '/choose', params: { trip: asParam({ ...search, time: next.time, mode: 'find' }) } })}>
      <Txt soft size={14}>{next.label}, {formatTime(next.time)} · Your daily trip</Txt>
      <Txt weight="bold" numberOfLines={1}>{short(next.from)} to {short(next.to)}</Txt>
      {rides.isPending ? <Txt soft size={15}>Looking for drivers…</Txt> : near?.length ? (
        <View style={s.road}>
          {near.slice(0, 3).map((ride, i) => (
            <View key={ride._id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              {i > 0 && <View style={s.link} />}
              <Initials person={ride.driver} size={36} dark />
            </View>
          ))}
          <Txt weight="semibold" size={14} style={{ marginLeft: 10, flex: 1 }}>
            {near.length === 1 ? '1 driver' : `${near.length} drivers`} on your route{best ? `. ${formatFare(best.match.fare)}, ${formatWalk(best.match.walk)}` : ''}
          </Txt>
        </View>
      ) : <Txt soft size={15}>No one drives this way around then yet. Tap to see shared cabs.</Txt>}
    </Pressable>
  )
}

const usePeople = (tab) => useGet(`/people?tab=${tab}&q=&role=`).data

// Real counts from the same searches the Network tab runs.
function Matches({ me }) {
  const tiles = [
    [count(usePeople('work')), `At ${short({ name: me.hub })}`, 'work'],
    [count(usePeople('nearby')), 'Working nearby', 'nearby'],
    [count(usePeople('referrals')), 'Open to referrals', 'referrals'],
  ]
  return (
    <View style={{ gap: 10 }}>
      <Txt weight="bold" size={18}>Your Saath matches</Txt>
      <View style={s.ways}>
        {tiles.map(([number, label, tab]) => (
          <Pressable key={tab} accessibilityRole="button" style={s.tile} onPress={() => router.navigate({ pathname: '/network', params: { tab } })}>
            <Text style={s.number}>{number}</Text>
            <Txt soft size={13} numberOfLines={2}>{label}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  map: { height: '42%' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: font.hindi, fontSize: 30, lineHeight: 42, color: color.pink, paddingHorizontal: 12, borderRadius: 14, backgroundColor: color.white, overflow: 'hidden' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.white, alignItems: 'center', justifyContent: 'center', ...shadow },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.white },
  badgeText: { fontFamily: font.bold, fontSize: 11, color: color.white },
  locate: { position: 'absolute', right: 16, top: '42%', marginTop: -84, width: 44, height: 44, borderRadius: 22, backgroundColor: color.white, alignItems: 'center', justifyContent: 'center', ...shadow },
  sheet: { flex: 1, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: color.white },
  sheetInside: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 16 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: color.line },
  whereTo: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 60, paddingLeft: 16, paddingRight: 8, borderRadius: 18, backgroundColor: color.tint },
  now: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 12, borderRadius: 14, backgroundColor: color.white },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  asks: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 16, backgroundColor: color.pink },
  ways: { flexDirection: 'row', gap: 10 },
  way: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 16, backgroundColor: color.tint },
  commute: { gap: 6, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: color.edge },
  road: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  link: { width: 14, height: 4, backgroundColor: color.pink },
  tile: { flex: 1, gap: 2, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: color.edge },
  number: { fontFamily: font.wide, fontSize: 24, color: color.ink },
})
