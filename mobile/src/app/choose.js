import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGet, useSend } from '../api.js'
import { formatDay, formatFare, formatTime, formatWalk } from '../format.js'
import { routeOf, short } from '../places.js'
import RouteMap from '../RouteMap.js'
import { color, font } from '../theme.js'
import { fromParam, minutes } from '../trip.js'
import { BackButton, Button, Chip, Empty, Initials, Loading, Problem, Title, Txt } from '../ui.js'

const vehicle = (seats) => (seats < 4 ? 'Auto' : seats === 4 ? 'Cab' : 'XL cab')

// Choose your ride: seats in cars going your way, or shared cabs, on the route map.
export default function Choose() {
  const trip = fromParam(useLocalSearchParams().trip)
  const { top } = useSafeAreaInsets()
  const [mode, setMode] = useState(trip.mode === 'cab' ? 'cab' : 'find')
  const search = { from: trip.from, to: trip.to, date: trip.date }
  const route = useGet(routeOf([trip.from, trip.to]), { staleTime: Infinity })
  const rides = useQuery({ queryKey: ['/rides/search', search] })
  const cabs = useQuery({ queryKey: ['/cabs/search', search] })
  const closest = (a, b) => Math.abs(minutes(a.time) - minutes(trip.time)) - Math.abs(minutes(b.time) - minutes(trip.time))
  const options = mode === 'find'
    ? rides.data?.slice().sort(closest).map((ride) => ({
      id: ride._id, person: ride.driver, title: `${ride.driver.name.split(' ')[0]} · leaves ${formatTime(ride.time)}`,
      detail: `${formatWalk(ride.match.walk)} · ${ride.seats === 1 ? '1 seat' : `${ride.seats} seats`} left`,
      price: formatFare(ride.match.fare), note: 'a seat', cta: `Ask ${ride.driver.name.split(' ')[0]} for a seat`,
      send: ['/bookings', { ...search, stops: [], rideId: ride._id }],
    }))
    : cabs.data?.slice().sort(closest).map((cab) => ({
      id: cab._id, cab: true, title: `${vehicle(cab.seats)} · leaves ${formatTime(cab.time)}`,
      detail: `${cab.joined} of ${cab.seats} joined · ${cab.meet ? `meets at ${short(cab.meet)}` : `from ${short(cab.from)}`}`,
      price: 'Split', note: 'the fare', cta: 'Join the shared cab',
      send: [`/cabs/${cab._id}/join`, search],
    }))
  const [picked, setPicked] = useState(null)
  const chosen = options?.find((one) => one.id === picked) ?? options?.[0]
  const send = useSend()
  const loading = mode === 'find' ? rides : cabs
  const done = () => router.dismissTo('/rides')

  return (
    <View style={{ flex: 1, backgroundColor: color.map }}>
      <View style={{ height: '38%' }}>
        <RouteMap from={trip.from} to={trip.to} route={route.data?.coordinates} top={top} bottom={24} />
        <View style={[s.back, { top: top + 8 }]}><BackButton floating /></View>
        {route.data && (
          <View style={s.distance}><Text style={s.distanceText}>{route.data.km} km · about {route.data.minutes} min</Text></View>
        )}
      </View>
      <ScrollView style={s.sheet} contentContainerStyle={s.inside}>
        <View style={s.handle} />
        <View style={{ gap: 2 }}>
          <Title size={22}>Choose your ride</Title>
          <Txt soft size={14} numberOfLines={1}>{formatDay(trip.date)}, {formatTime(trip.time)} · {short(trip.from)} to {short(trip.to)}</Txt>
        </View>
        <View style={s.modes}>
          <Chip label="Seat in a car" on={mode === 'find'} onPress={() => { setMode('find'); setPicked(null) }} />
          <Chip label="Share a cab" on={mode === 'cab'} onPress={() => { setMode('cab'); setPicked(null) }} />
        </View>

        {loading.isPending && <Loading />}
        {loading.error && <Problem>{loading.error.message}</Problem>}
        {options?.length === 0 && (
          <Empty>{mode === 'find' ? 'No one is driving this way on that day yet. Try sharing a cab, or another day.' : 'No one is sharing a cab this way yet. Start one below.'}</Empty>
        )}
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {options?.map((one, i) => {
            const on = one.id === chosen?.id
            return (
              <Animated.View key={one.id} entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(300)}>
                <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPicked(one.id)} style={[s.option, on && s.on]}>
                  {one.cab ? <View style={s.cab}><Text style={s.cabText}>CAB</Text></View> : <Initials person={one.person} dark />}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight="bold" size={16} numberOfLines={1}>{one.title}</Txt>
                    <Txt soft size={13} numberOfLines={1}>{one.detail}</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={s.price}>{one.price}</Text>
                    <Txt soft size={12}>{one.note}</Txt>
                  </View>
                </Pressable>
              </Animated.View>
            )
          })}
        </View>

        {mode === 'find' && options?.length > 0 && (
          <View style={s.pay}>
            <View style={s.upi}><Text style={s.upiText}>UPI</Text></View>
            <Txt size={15} style={{ flex: 1 }}>Pay the driver by UPI after the ride</Txt>
          </View>
        )}
        {send.error && <Problem>{send.error.message}</Problem>}
        {chosen && <Button busy={send.isPending} onPress={() => send.mutate(chosen.send, { onSuccess: done })}>{chosen.cta}</Button>}
        {mode === 'cab' && cabs.data && <StartCab trip={trip} onDone={done} />}
      </ScrollView>
    </View>
  )
}

// A new shared cab: how many people, with you. The size decides auto, cab or XL.
function StartCab({ trip, onDone }) {
  const [seats, setSeats] = useState(3)
  const send = useSend()
  return (
    <View style={s.start}>
      <Txt weight="bold">Start a new shared cab</Txt>
      <Txt soft size={15}>People going your way can join. Once it fills up, you agree on a pickup, compare Uber, Rapido and Ola, and split the fare.</Txt>
      <View style={s.modes}>
        {[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={`${n} · ${vehicle(n)}`} on={seats === n} onPress={() => setSeats(n)} />)}
      </View>
      {send.error && <Problem>{send.error.message}</Problem>}
      <Button kind="ink" busy={send.isPending} onPress={() => send.mutate(['/cabs', { from: trip.from, to: trip.to, date: trip.date, time: trip.time, seats }], { onSuccess: onDone })}>
        Start it, leaving {formatTime(trip.time)}
      </Button>
    </View>
  )
}

const s = StyleSheet.create({
  back: { position: 'absolute', left: 16 },
  distance: { position: 'absolute', right: 16, bottom: 40, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: color.ink },
  distanceText: { fontFamily: font.semibold, fontSize: 13, color: color.white },
  sheet: { flex: 1, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: color.white },
  inside: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32, gap: 14 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: color.line },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: color.edge },
  on: { borderWidth: 2, borderColor: color.ink, backgroundColor: 'rgba(16,55,46,0.03)', paddingHorizontal: 13 },
  cab: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#f2b705', alignItems: 'center', justifyContent: 'center' },
  cabText: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  price: { fontFamily: font.heavy, fontSize: 18, color: color.ink },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  upi: { width: 36, height: 24, borderRadius: 6, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
  upiText: { fontFamily: font.heavy, fontSize: 11, color: color.ink },
  start: { gap: 12, marginTop: 8, padding: 16, borderRadius: 18, backgroundColor: color.tint },
})
