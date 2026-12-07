import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet, useMe, useSend } from '../api.js'
import { addDays, formatDay, formatTime, today } from '../format.js'
import { routeOf, short } from '../places.js'
import PlaceSearch from '../PlaceSearch.js'
import { color } from '../theme.js'
import { fromParam } from '../trip.js'
import { Action, BackButton, Button, Chip, Initials, Problem, Title, Txt } from '../ui.js'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00']
const PRICES = [0, 0.5, 1, 1.5, 2, 2.5, 3]
const STATUS = { requested: 'asked', accepted: 'coming', riding: 'in the car' }

// Offer the empty seats in your car, once or every week. Opened with an id, it changes a ride you offer.
export default function Offer() {
  const params = useLocalSearchParams()
  const start = fromParam(params.trip) ?? {}
  const ride = useGet('/rides/mine').data?.find((one) => one._id === params.id)
  const { data: me } = useMe()
  const editing = Boolean(params.id)
  if (editing && !ride) return null
  return <Form key={ride?._id ?? 'new'} ride={ride} start={start} me={me} />
}

function Form({ ride, start, me }) {
  const send = useSend()
  const [from, setFrom] = useState(ride?.from ?? start.from ?? null)
  const [to, setTo] = useState(ride?.to ?? start.to ?? null)
  const [choosing, setChoosing] = useState(ride ? null : !start.from ? 'from' : !start.to ? 'to' : null)
  const [repeats, setRepeats] = useState(ride ? !ride.date : false)
  const [date, setDate] = useState(ride?.date ?? today())
  const [days, setDays] = useState(ride?.days?.length ? ride.days : [1, 2, 3, 4, 5])
  const [time, setTime] = useState(ride?.time ?? '09:00')
  const [seats, setSeats] = useState(ride?.seats ?? 3)
  const [price, setPrice] = useState(ride?.pricePerKm ?? 0)
  const route = useGet(from && to && routeOf([from, to]), { enabled: Boolean(from && to && !ride), staleTime: Infinity })
  const km = ride?.km ?? route.data?.km
  const toggle = (day) => setDays(days.includes(day) ? days.filter((one) => one !== day) : [...days, day].sort())
  const plan = { time, seats, pricePerKm: price, ...(repeats ? { days } : { date }) }
  const save = () => (ride
    ? send.mutate([`/rides/${ride._id}`, plan, 'PATCH'], { onSuccess: () => router.back() })
    : send.mutate(['/rides', { from, to, stops: [], ...plan }], { onSuccess: () => router.dismissTo('/rides') }))
  const byDay = (ride?.coming ?? []).reduce((all, seat) => ({ ...all, [seat.date]: [...(all[seat.date] ?? []), seat] }), {})

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.top}>
          <BackButton />
          <Title size={22}>{ride ? 'Your ride' : 'Offer a seat'}</Title>
        </View>

        {ride ? (
          <Txt weight="bold">{short(ride.from)} to {short(ride.to)}</Txt>
        ) : (
          <View style={{ gap: 10 }}>
            <Place label="From" place={from} on={choosing === 'from'} onPress={() => setChoosing('from')} />
            <Place label="To" place={to} on={choosing === 'to'} onPress={() => setChoosing('to')} />
            {choosing && (
              <PlaceSearch key={choosing} autoFocus label={choosing === 'from' ? 'Where you start' : 'Where you’re driving to'}
                onPick={(place) => {
                  if (choosing === 'from') setFrom(place)
                  else setTo(place)
                  setChoosing(choosing === 'from' && !to ? 'to' : null)
                }} />
            )}
            {route.error && <Problem>{route.error.message}</Problem>}
            {route.data && <Txt soft size={15}>{route.data.km} km, about {route.data.minutes} minutes without traffic</Txt>}
          </View>
        )}

        {ride && (
          <View style={{ gap: 8 }}>
            <Txt weight="bold" size={15}>Who’s coming</Txt>
            {ride.coming.length === 0 ? <Txt soft size={15}>Nobody has asked yet. People going your way see this ride when they search.</Txt>
              : Object.entries(byDay).map(([day, list]) => (
                <View key={day} style={{ gap: 6 }}>
                  <Txt weight="semibold" size={15}>{formatDay(day)} · {ride.seatsLeft[day] ?? ride.seats} of {ride.seats} free</Txt>
                  {list.map((seat) => (
                    <Pressable key={seat._id} accessibilityRole="button" onPress={() => router.push(`/trip/${seat._id}`)} style={s.coming}>
                      <Initials person={seat.rider ?? {}} size={32} />
                      <Txt size={15} style={{ flex: 1 }}>{seat.rider?.name ?? 'Deleted account'}</Txt>
                      <Txt soft size={14}>{STATUS[seat.status]}</Txt>
                    </Pressable>
                  ))}
                </View>
              ))}
          </View>
        )}

        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={15}>How often</Txt>
          <View style={s.chips}>
            <Chip label="Once" on={!repeats} onPress={() => setRepeats(false)} />
            <Chip label="Every week" on={repeats} onPress={() => setRepeats(true)} />
          </View>
          <View style={s.chips}>
            {repeats ? DAYS.map((day, i) => <Chip key={day} label={day} on={days.includes(i)} onPress={() => toggle(i)} />)
              : [today(), addDays(today(), 1), addDays(today(), 2), addDays(today(), 3)].map((day) => <Chip key={day} label={formatDay(day)} on={date === day} onPress={() => setDate(day)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={15}>Leaving at</Txt>
          <View style={s.chips}>{TIMES.map((one) => <Chip key={one} label={formatTime(one)} on={time === one} onPress={() => setTime(one)} />)}</View>
        </View>
        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={15}>Free seats</Txt>
          <View style={s.chips}>{[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} label={String(n)} on={seats === n} onPress={() => setSeats(n)} />)}</View>
        </View>
        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={15}>Price: {price ? `₹${price} per km` : 'free'}{km && price > 0 ? `, up to ₹${Math.round(km * price)} a seat` : ''}</Txt>
          <View style={s.chips}>{PRICES.map((n) => <Chip key={n} label={n ? `₹${n}` : 'Free'} on={price === n} onPress={() => setPrice(n)} />)}</View>
          {price > 0 && !me.upiId && (
            <Pressable accessibilityRole="link" onPress={() => router.push('/edit')}>
              <Txt size={15} style={{ color: color.pink }}>Add your UPI ID to your profile so riders can pay you.</Txt>
            </Pressable>
          )}
          {ride && <Txt soft size={14}>The route stays the same, because riders asked for a seat on it. People coming keep the price they were given, and they’re told if the time changes.</Txt>}
        </View>

        {send.error && <Problem>{send.error.message}</Problem>}
        <Button busy={send.isPending} disabled={!from || !to || (repeats && !days.length)} onPress={save}>
          {ride ? 'Save changes' : from && to ? 'Offer this ride' : 'Choose both places first'}
        </Button>
        {ride && (
          <Action kind="danger" to={`/rides/${ride._id}`} method="DELETE" onDone={() => router.back()}
            confirm={ride.coming.length ? 'People have asked for seats. Stop offering this ride? Their seats stay booked.' : 'Stop offering this ride?'}>
            Stop offering
          </Action>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const Place = ({ label, place, on, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${place?.name ?? 'not chosen'}`} onPress={onPress} style={[s.field, on && { borderColor: color.ink }]}>
    <Txt soft size={12}>{label}</Txt>
    <Txt weight={place ? 'semibold' : 'regular'} soft={!place} size={16} numberOfLines={1}>{place?.name ?? `Choose where you ${label === 'From' ? 'start' : 'go'}`}</Txt>
  </Pressable>
)

const s = StyleSheet.create({
  page: { padding: 20, gap: 22 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { height: 60, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: color.line },
  coming: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
})
