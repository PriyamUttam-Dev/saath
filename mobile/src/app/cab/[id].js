import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet, useMe, useSend } from '../../api.js'
import { formatDay, formatTime } from '../../format.js'
import { short } from '../../places.js'
import PlaceSearch from '../../PlaceSearch.js'
import { color, font } from '../../theme.js'
import { Action, BackButton, Button, Chip, Empty, Initials, Loading, Problem, Title, Txt } from '../../ui.js'

const vehicle = (seats) => (seats < 4 ? 'Auto' : seats === 4 ? 'Cab' : 'XL cab')

// Opens Uber with the stops filled in. With a meeting point, that's the one pickup.
// Uber takes a pickup and 5 more stops, so a 6th pickup is left out.
function uberTrip({ members, to, meet }) {
  const spot = ({ name, lat, lng }) => JSON.stringify({ latitude: lat, longitude: lng, addressLine1: name })
  const pickups = meet ? [spot(meet)] : [...new Set(members.map((member) => spot(member.from)))].slice(0, 5)
  const drops = [...new Set([...members.filter((member) => member.to).map((member) => spot(member.to)), spot(to)])]
  const stops = [...pickups.slice(1), ...drops].slice(0, 5).map((stop, i) => `drop[${i}]=${encodeURIComponent(stop)}`)
  return { link: `https://m.uber.com/looking?pickup=${encodeURIComponent(pickups[0])}&${stops.join('&')}`, leftOut: !meet && members.find((member) => !pickups.includes(spot(member.from))) }
}
const APPS = { Uber: (cab) => uberTrip(cab).link, Rapido: () => 'https://www.rapido.bike/', Ola: () => 'https://book.olacabs.com/' }

// A shared cab, planned like a route: fill the seats, agree on a pickup, compare prices, book and split.
export default function SharedCab() {
  const { id } = useLocalSearchParams()
  const cabs = useGet('/cabs')
  const { data: me } = useMe()
  const cab = cabs.data?.find((one) => one._id === id)
  if (cabs.isPending) return <Loading />
  if (!cab) return <SafeAreaView style={{ padding: 16 }}><BackButton /><Empty>This cab is no longer here.</Empty></SafeAreaView>

  const { host, isHost, members, seats, booked, cancelled } = cab
  const open = !booked && !cancelled
  const full = members.length >= seats
  const best = cab.quotes?.slice().sort((a, b) => a.fare - b.fare)[0]
  const done = [full || booked, Boolean(cab.meet) || booked, Boolean(best) || booked, booked]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={{ marginLeft: -10 }}><BackButton /></View>
        <View style={{ gap: 4 }}>
          <Title size={26}>{vehicle(seats)} to {short(cab.to)}</Title>
          <Txt soft>{formatDay(cab.date)}, {formatTime(cab.time)} · {members.length} of {seats} people{booked ? ` · ₹${cab.share} each` : ''}</Txt>
          {cancelled && <Txt weight="bold" style={{ color: color.danger }}>Cancelled</Txt>}
        </View>

        <View style={{ gap: 0 }}>
          {members.map(({ user, from, to }) => (
            <View key={user._id} style={s.member}>
              <Initials person={user} size={36} />
              <View style={{ flex: 1 }}>
                <Txt weight="bold" size={16}>{user._id === me._id ? 'You' : user.name}</Txt>
                <Txt soft size={14} numberOfLines={1}>{cab.meet ? `Meets at ${short(cab.meet)}` : `From ${short(from)}`}{to && to.name !== cab.to.name ? `, gets off at ${short(to)}` : ''}</Txt>
              </View>
              {isHost && open && user._id !== me._id && (
                <Action small kind="plain" to={`/cabs/${cab._id}/leave`} body={{ user: user._id }} confirm={`Remove ${user.name}?`}>Remove</Action>
              )}
            </View>
          ))}
        </View>

        {!cancelled && (
          <View>
            <Step n={0} done={done} title="Fill the seats">
              <Txt soft size={15}>{booked ? 'Closed to new people.' : full ? 'Full. Everyone’s in.' : `${seats - members.length === 1 ? '1 seat' : `${seats - members.length} seats`} free. Anyone whose way passes yours can find and join it.`}</Txt>
            </Step>
            <Step n={1} done={done} title="Agree on a pickup"><Meet cab={cab} open={open} /></Step>
            <Step n={2} done={done} title="Compare prices"><Prices cab={cab} open={open} me={me} /></Step>
            <Step n={3} done={done} title="Book and split" last>
              {isHost ? <Book cab={cab} /> : booked ? (
                <>
                  <Txt size={15}>{host.name} booked <Txt weight="heavy" size={15}>{cab.plate}</Txt>. Check the number before you get in.</Txt>
                  {host.upiId ? <Button kind="ink" onPress={() => Linking.openURL(`upi://pay?pa=${encodeURIComponent(host.upiId)}&pn=${encodeURIComponent(host.name)}&am=${cab.share}&cu=INR&tn=${encodeURIComponent('Saath cab')}`).catch(() => {})}>Pay {host.name.split(' ')[0]} ₹{cab.share} by UPI</Button>
                    : <Txt soft size={15}>{host.name} hasn’t added a UPI ID. Ask them in the group chat.</Txt>}
                </>
              ) : <Txt soft size={15}>{host.name} books it in the app with the best price, then everyone pays them their share by UPI.</Txt>}
            </Step>
          </View>
        )}

        {!cancelled && (
          <View style={{ gap: 10 }}>
            {members.length >= 2 && <Button kind="plain" icon="chats" onPress={() => router.push(`/chats/group/cab.${cab._id}`)}>Group chat</Button>}
            <Button kind="danger" icon="shield" onPress={() => Linking.openURL('tel:112')}>Call 112 in an emergency</Button>
            {isHost ? <Action kind="danger" to={`/cabs/${cab._id}/cancel`} confirm="Cancel this cab for everyone?">Cancel the cab</Action>
              : open && <Action kind="danger" to={`/cabs/${cab._id}/leave`} confirm="Leave this cab?" onDone={() => router.back()}>Leave</Action>}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

// Each step is a stop on a route: the pink fills in as the group gets ready.
const Step = ({ n, done, title, last, children }) => (
  <View style={{ flexDirection: 'row', gap: 14 }}>
    <View style={{ alignItems: 'center', width: 18 }}>
      <View style={[s.stop, done[n] && { backgroundColor: color.pink, borderColor: color.pink }]} />
      {!last && <View style={[s.track, done[n] && done[n + 1] && { backgroundColor: color.pink }]} />}
    </View>
    <View style={{ flex: 1, gap: 8, paddingBottom: last ? 0 : 22 }}>
      <Txt weight="bold">{title}</Txt>
      {children}
    </View>
  </View>
)

// One place everyone walks to, so the cab stops once. Anyone in the cab can set it.
function Meet({ cab, open }) {
  const send = useSend()
  const [changing, setChanging] = useState(false)
  if (cab.meet && !changing) {
    return (
      <>
        <Txt size={15}>Everyone meets at <Txt weight="bold" size={15}>{cab.meet.name}</Txt>.</Txt>
        {open && <Button small kind="plain" style={{ alignSelf: 'flex-start' }} onPress={() => setChanging(true)}>Change the pickup</Button>}
      </>
    )
  }
  if (!open) return <Txt soft size={15}>Each person is picked up on the way.</Txt>
  return (
    <>
      <Txt soft size={15}>{cab.members.length < 2 ? 'Once someone joins, choose one place to meet.' : 'Choose one place everyone can walk to, so the cab stops once.'}</Txt>
      {cab.members.length >= 2 && <PlaceSearch label="Meet at" onPick={(meet) => send.mutate([`/cabs/${cab._id}/meet`, { meet }], { onSuccess: () => setChanging(false) })} />}
      {send.error && <Problem>{send.error.message}</Problem>}
    </>
  )
}

// Each person checks an app and shares the fare it shows. The cheapest goes first, with each person's share.
function Prices({ cab, open, me }) {
  const send = useSend()
  const [app, setApp] = useState('Uber')
  const [fare, setFare] = useState('')
  const quotes = (cab.quotes ?? []).slice().sort((a, b) => a.fare - b.fare)
  const people = cab.members.length
  const who = (id) => (id === me._id ? 'you' : cab.members.find((member) => member.user._id === id)?.user.name ?? 'someone who left')
  return (
    <>
      {quotes.length > 0 ? quotes.map((quote, i) => (
        <View key={`${quote.by}${quote.app}`} style={[s.quote, i === 0 && { borderColor: color.pink, borderWidth: 2 }]}>
          <Txt weight="bold" style={{ flex: 1 }}>{quote.app} · ₹{quote.fare}</Txt>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt weight="heavy">₹{Math.ceil(quote.fare / people)} each</Txt>
            <Txt soft size={12}>found by {who(quote.by)}</Txt>
          </View>
        </View>
      )) : <Txt soft size={15}>Open an app, check the fare for this trip, and share it here. Everyone sees what they’d each pay.</Txt>}
      {open && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>{Object.keys(APPS).map((name) => <Chip key={name} label={name} on={app === name} onPress={() => setApp(name)} />)}</View>
          <Button small kind="plain" onPress={() => Linking.openURL(APPS[app](cab))}>Open {app}</Button>
          <TextInput value={fare} onChangeText={(text) => setFare(text.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Fare it shows (₹)"
            placeholderTextColor={color.soft} accessibilityLabel="Fare it shows, in rupees" style={s.input} />
          {send.error && <Problem>{send.error.message}</Problem>}
          <Button small busy={send.isPending} disabled={!fare} onPress={() => send.mutate([`/cabs/${cab._id}/quote`, { app, fare }], { onSuccess: () => setFare('') })}>Share the price</Button>
        </View>
      )}
    </>
  )
}

function Book({ cab }) {
  const send = useSend()
  const [fare, setFare] = useState(cab.fare ? String(cab.fare) : '')
  const [plate, setPlate] = useState(cab.plate ?? '')
  const { leftOut } = uberTrip(cab)
  return (
    <View style={{ gap: 10 }}>
      {!cab.booked && <Txt soft size={15}>Book in the app with the best price. Uber opens with the stops filled in; Rapido and Ola need them typed.</Txt>}
      {!cab.booked && leftOut && <Txt size={15}>Uber allows 5 pickups. Set one place to meet, or ask {leftOut.user.name} to meet you at another stop.</Txt>}
      <TextInput value={fare} onChangeText={(text) => setFare(text.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Total fare (₹)" placeholderTextColor={color.soft} accessibilityLabel="Total fare, in rupees" style={s.input} />
      <TextInput value={plate} onChangeText={setPlate} autoCapitalize="characters" maxLength={15} placeholder="Vehicle number, like DL 01 AB 1234" placeholderTextColor={color.soft} accessibilityLabel="Vehicle number" style={s.input} />
      {!cab.booked && <Txt soft size={14}>Saving splits the fare and stops new people joining.</Txt>}
      {send.error && <Problem>{send.error.message}</Problem>}
      <Button small busy={send.isPending} disabled={!fare || plate.trim().length < 4} onPress={() => send.mutate([`/cabs/${cab._id}/booked`, { fare, plate }])}>
        {cab.booked ? 'Save changes' : 'I’ve booked it'}
      </Button>
    </View>
  )
}

const s = StyleSheet.create({
  page: { padding: 20, gap: 20 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  stop: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: color.line, backgroundColor: color.white },
  track: { flex: 1, width: 4, backgroundColor: color.line },
  quote: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: color.edge },
  input: { height: 52, paddingHorizontal: 14, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, fontFamily: font.medium, fontSize: 16, color: color.ink },
})
