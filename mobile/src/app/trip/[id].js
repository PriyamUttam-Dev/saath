import * as Location from 'expo-location'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useGet, useMe } from '../../api.js'
import { formatDay, formatFare, formatTime, timeNow, today } from '../../format.js'
import { socket } from '../../live.js'
import { routeOf, short } from '../../places.js'
import RouteMap from '../../RouteMap.js'
import { color, font } from '../../theme.js'
import { minutes } from '../../trip.js'
import { Action, BackButton, Button, Empty, Initials, Loading, Title, Txt } from '../../ui.js'

const STEPS = ['requested', 'accepted', 'riding', 'completed']
const LABELS = ['Asked', 'Confirmed', 'On the way', 'Done']
// The server takes one position every 3 seconds, so sending more often is wasted.
const SEND_EVERY_MS = 4000
// The same rule as the server: from an hour before an accepted ride, the rider shows the driver where they are.
const pickupSoon = (trip) => trip.status === 'accepted' && trip.date === today() && minutes(timeNow()) >= minutes(trip.time) - 60
const isLive = (trip) => trip.status === 'riding' || pickupSoon(trip)

export default function Trip() {
  const { id } = useLocalSearchParams()
  const trips = useGet('/bookings')
  const trip = trips.data?.find((one) => one._id === id)
  const { top } = useSafeAreaInsets()
  if (trips.isPending) return <Loading />
  if (!trip) return <View style={{ paddingTop: top + 8, paddingHorizontal: 16 }}><BackButton /><Empty>This trip is no longer here.</Empty></View>
  return <TripView trip={trip} top={top} />
}

function TripView({ trip, top }) {
  const { data: me } = useMe()
  const other = (trip.isRider ? trip.driver : trip.rider) ?? { name: 'Deleted account' }
  const first = other.name.split(' ')[0]
  const route = useGet(routeOf([trip.from, ...(trip.stops ?? []), trip.to]), { staleTime: Infinity })
  const where = useWhereabouts(isLive(trip))
  const [pin, setPin] = useState('')
  const at = STEPS.indexOf(trip.status)
  const going = ['accepted', 'riding'].includes(trip.status)
  // Before pickup only the driver sees the rider. Once the trip starts, both see each other.
  const theirs = (trip.status === 'riding' || !trip.isRider) && where.others[other._id]
  const people = [where.mine && { id: 'me', ...where.mine, mine: true }, theirs && { id: other._id, name: other.name, ...theirs }].filter(Boolean)
  const step = (action, label, props) => <Action key={action} to={`/bookings/${trip._id}/${action}`} {...props}>{label}</Action>
  const headline = {
    requested: trip.isRider ? `Waiting for ${first} to answer` : `${first} wants a seat`,
    accepted: trip.isRider ? `${first} is taking you` : `You’re taking ${first}`,
    riding: 'On the way',
    completed: 'Trip done',
  }[trip.status] ?? (trip.status === 'declined' ? 'Request declined' : 'Cancelled')

  return (
    <View style={{ flex: 1, backgroundColor: color.map }}>
      <View style={{ height: '40%' }}>
        <RouteMap from={trip.from} stops={trip.stops} to={trip.to} route={route.data?.coordinates} people={people} top={top} bottom={24} />
        <View style={{ position: 'absolute', left: 16, top: top + 8 }}><BackButton floating /></View>
      </View>
      <ScrollView style={s.sheet} contentContainerStyle={s.inside}>
        <View style={s.handle} />
        <View style={{ gap: 4 }}>
          <Title size={24}>{headline}</Title>
          <Txt soft size={15}>{formatDay(trip.date)}, {formatTime(trip.time)} · {short(trip.from)} to {short(trip.to)}</Txt>
        </View>

        {/* The trip as a route: each step is a stop, and the pink line fills as it moves on. */}
        {at >= 0 && (
          <View style={s.steps} accessibilityLabel={`Step ${at + 1} of 4: ${LABELS[at]}`}>
            {LABELS.map((label, i) => (
              <View key={label} style={s.stepBox}>
                <View style={s.stepLine}>
                  <View style={[s.bar, { opacity: i === 0 ? 0 : 1 }, i <= at && { backgroundColor: color.pink }]} />
                  <View style={[s.dot, i <= at && { backgroundColor: color.pink, borderColor: color.pink }]} />
                  <View style={[s.bar, { opacity: i === 3 ? 0 : 1 }, i < at && { backgroundColor: color.pink }]} />
                </View>
                <Txt size={12} weight={i === at ? 'bold' : 'regular'} soft={i !== at}>{label}</Txt>
              </View>
            ))}
          </View>
        )}

        <View style={s.who}>
          <Initials person={other} size={52} dark />
          <View style={{ flex: 1 }}>
            <Txt weight="bold">{other.name}</Txt>
            <Txt soft size={14}>{[other.role, other.company].filter(Boolean).join(' at ') || 'Working'} (not verified)</Txt>
          </View>
          <Txt weight="heavy" size={20}>{formatFare(trip.fare)}</Txt>
        </View>

        {trip.isRider && trip.status === 'accepted' && (
          <View style={s.pin}>
            <Txt size={15} style={{ flex: 1 }}>Tell {first} this PIN when you get in</Txt>
            <Text style={s.pinText} accessibilityLabel={`PIN ${trip.pin.split('').join(' ')}`}>{trip.pin}</Text>
          </View>
        )}
        {isLive(trip) && (
          <Txt soft size={14}>
            {where.problem || (theirs ? `${first}’s location is on the map.` : trip.status === 'riding' || !trip.isRider
              ? `Waiting for ${first}’s location. They need Saath open on their phone.`
              : `${first} sees where you are so they can pick you up. Keep Saath open.`)}
          </Txt>
        )}

        <View style={s.actions}>
          {!trip.isRider && trip.status === 'requested' && [step('accept', 'Accept'), step('decline', 'Decline', { kind: 'plain' })]}
          {!trip.isRider && trip.status === 'accepted' && (
            <View style={{ gap: 10 }}>
              <TextInput value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={4} placeholder={`${first}’s 4-digit PIN`}
                placeholderTextColor={color.soft} accessibilityLabel="Rider’s PIN" style={s.input} />
              {step('start', 'Start trip', { body: { pin }, disabled: pin.length < 4 })}
            </View>
          )}
          {!trip.isRider && trip.status === 'riding' && step('complete', 'Finish trip')}
          {trip.active && other._id && (
            <View style={s.row}>
              <Button kind="plain" icon="chats" style={{ flex: 1 }} onPress={() => router.push(`/chats/${other._id}`)}>Message</Button>
              <Button kind="plain" icon="send" style={{ flex: 1 }} onPress={() => Share.share({
                message: `I’m on a Saath ride with ${other.name}, ${formatDay(trip.date)} at ${formatTime(trip.time)}, from ${trip.from.name} to ${trip.to.name}.`,
              })}>Share trip</Button>
            </View>
          )}
          {trip.riders >= 2 && going && (
            <Button kind="plain" onPress={() => router.push(`/chats/group/ride.${trip.ride}.${trip.date}`)}>Group chat</Button>
          )}
          {going && <Button kind="danger" icon="shield" onPress={() => Linking.openURL('tel:112')}>Call 112 in an emergency</Button>}
          {['requested', 'accepted'].includes(trip.status) && step('cancel', 'Cancel trip', { kind: 'danger', confirm: 'Cancel this trip?' })}
        </View>
        {trip.fare > 0 && <Money trip={trip} other={other} step={step} me={me} />}
      </ScrollView>
    </View>
  )
}

// While a trip is running, sends where you are and collects where the others on it are.
// Positions only pass through the server. Nothing is kept.
function useWhereabouts(live) {
  const [mine, setMine] = useState(null)
  const [others, setOthers] = useState({})
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!live) return
    let last, sentAt = 0, watch, stopped = false
    const send = () => {
      sentAt = Date.now()
      socket.emit('where', last)
    }
    const heard = (spot) => setOthers((all) => ({ ...all, [spot.user]: spot }))
    socket.on('position', heard)
    // A phone standing still reports nothing, so the last place is sent again now and then.
    const again = setInterval(() => last && Date.now() - sentAt > 10000 && send(), 5000)
    Location.requestForegroundPermissionsAsync().then(async ({ granted }) => {
      if (!granted) return setProblem('Allow location for Saath in your phone’s settings, so the other person can find you.')
      const watching = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 }, ({ coords }) => {
        last = { lat: coords.latitude, lng: coords.longitude }
        setMine(last)
        setProblem('')
        if (Date.now() - sentAt >= SEND_EVERY_MS) send()
      })
      if (stopped) watching.remove()
      else watch = watching
    }, () => setProblem('We can’t find your location right now.'))
    return () => {
      stopped = true
      socket.off('position', heard)
      clearInterval(again)
      watch?.remove()
    }
  }, [live])
  return { mine, others, problem }
}

function UpiPay({ to, amount }) {
  if (!to.upiId) return <Txt size={15}>{to.name} hasn’t added a UPI ID. Ask them in chat.</Txt>
  const link = `upi://pay?pa=${encodeURIComponent(to.upiId)}&pn=${encodeURIComponent(to.name)}&am=${amount}&cu=INR&tn=${encodeURIComponent('Saath ride')}`
  return (
    <View style={{ gap: 8 }}>
      <Txt size={15}>Send ₹{amount} to <Txt weight="bold" size={15}>{to.upiId}</Txt></Txt>
      <Button kind="ink" onPress={() => Linking.openURL(link).catch(() => {})}>Open UPI app</Button>
    </View>
  )
}

// Paying after the ride, and refunds. The same steps as the website.
function Money({ trip, other, step }) {
  const { payment, refund, isRider, fare } = trip
  const going = ['accepted', 'riding', 'completed'].includes(trip.status)
  const plain = { kind: 'plain' }
  let body = null
  if (refund === 'asked') {
    body = isRider ? <><Txt>You asked {other.name} for a ₹{fare} refund.</Txt>{step('dispute', 'Ask an admin to check', plain)}</>
      : <><Txt>{other.name} asked for a ₹{fare} refund.</Txt><UpiPay to={other} amount={fare} />{step('sendRefund', 'I’ve sent it')}{step('dispute', 'Ask an admin to check', plain)}</>
  } else if (refund === 'sent') {
    body = isRider ? <><Txt>{other.name} says they sent your ₹{fare} refund.</Txt>{step('gotRefund', 'I got it')}{step('dispute', 'I didn’t get it', plain)}</>
      : <Txt>Waiting for {other.name} to confirm the ₹{fare} refund.</Txt>
  } else if (refund === 'disputed') body = <Txt>An admin is checking this ₹{fare} refund.</Txt>
  else if (refund === 'done') body = <Txt>₹{fare} refunded.</Txt>
  else if (refund === 'settled') body = <Txt>An admin settled this refund.</Txt>
  else if (payment === 'due' && going) {
    body = isRider ? <><UpiPay to={other} amount={fare} />{step('paid', 'I’ve paid')}</> : <Txt>{other.name} hasn’t paid the ₹{fare} yet.</Txt>
  } else if (payment === 'marked' && !isRider) {
    body = <><Txt>{other.name} says they paid ₹{fare}. Check your UPI app.</Txt>{step('received', 'I got it')}{step('notReceived', 'I didn’t get it', plain)}</>
  } else if (payment === 'marked' || payment === 'confirmed') {
    body = <><Txt>{payment === 'marked' ? `Waiting for ${other.name} to confirm your ₹${fare}.` : isRider ? `You paid ₹${fare}.` : `You received ₹${fare}.`}</Txt>
      {isRider && step('askRefund', 'Ask for a refund', plain)}</>
  }
  return body && <View style={s.money}><Txt weight="bold" size={18}>Payment</Txt>{body}</View>
}

const s = StyleSheet.create({
  sheet: { flex: 1, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: color.white },
  inside: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32, gap: 16 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: color.line },
  steps: { flexDirection: 'row' },
  stepBox: { flex: 1, alignItems: 'center', gap: 6 },
  stepLine: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  bar: { flex: 1, height: 4, backgroundColor: color.line },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: color.line, backgroundColor: color.white },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: color.edge },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: color.pinkTint },
  pinText: { fontFamily: font.wide, fontSize: 28, letterSpacing: 4, color: color.ink },
  actions: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  input: { height: 56, paddingHorizontal: 16, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, fontFamily: font.bold, fontSize: 20, letterSpacing: 4, color: color.ink },
  money: { gap: 10, padding: 16, borderRadius: 18, backgroundColor: color.tint },
})
