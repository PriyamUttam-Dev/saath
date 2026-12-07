import { router } from 'expo-router'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet } from '../../api.js'
import { formatDay, formatFare, formatTime } from '../../format.js'
import { short } from '../../places.js'
import { color } from '../../theme.js'
import { DAYS } from '../../trip.js'
import { Button, Icon, Initials, Loading, Problem, Tag, Title, Txt } from '../../ui.js'

const STEPS = { requested: 'Asked', accepted: 'Confirmed', riding: 'On the way', completed: 'Done', declined: 'Declined', cancelled: 'Cancelled' }
const vehicle = (seats) => (seats < 4 ? 'Auto' : seats === 4 ? 'Cab' : 'XL cab')

// Still needs something from someone: a trip ahead, or money or a refund to settle.
export const isOpen = (trip) => trip.active || trip.payment === 'marked' || ['asked', 'sent', 'disputed'].includes(trip.refund)
  || (trip.status === 'completed' && trip.payment === 'due' && trip.fare > 0)

// Your rides: the ones you take, the ones you drive, shared cabs, and the rides you offer.
export default function Rides() {
  const trips = useGet('/bookings')
  const cabs = useGet('/cabs')
  const offered = useGet('/rides/mine')
  const refresh = () => Promise.all([trips.refetch(), cabs.refetch(), offered.refetch()])
  const groups = [
    ['Riding', trips.data?.filter((trip) => isOpen(trip) && trip.isRider)],
    ['Driving', trips.data?.filter((trip) => isOpen(trip) && !trip.isRider)],
  ]
  const past = trips.data?.filter((trip) => !isOpen(trip))
  const nothing = trips.data?.length === 0 && cabs.data?.length === 0 && offered.data?.length === 0

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={['top']}>
      <ScrollView contentContainerStyle={s.page} refreshControl={<RefreshControl refreshing={trips.isRefetching} onRefresh={refresh} colors={[color.pink]} />}>
        <View style={s.top}>
          <Title>Rides</Title>
          <Button small kind="plain" icon="plus" onPress={() => router.push('/offer')}>Offer a seat</Button>
        </View>
        {trips.isPending && <Loading />}
        {(trips.error ?? cabs.error ?? offered.error) && <Problem>{(trips.error ?? cabs.error ?? offered.error).message}</Problem>}
        {nothing && (
          <View style={s.empty}>
            <Txt weight="bold">No trips yet</Txt>
            <Txt soft>Find a seat in a car going your way, share a cab, or offer the empty seats in yours.</Txt>
            <Button onPress={() => router.push('/where')}>Find a ride</Button>
          </View>
        )}
        {groups.map(([title, list]) => list?.length > 0 && (
          <Section key={title} title={title}>{list.map((trip) => <TripRow key={trip._id} trip={trip} />)}</Section>
        ))}
        {cabs.data?.length > 0 && (
          <Section title="Shared cabs">
            {cabs.data.map((cab) => (
              <Row key={cab._id} onPress={() => router.push(`/cab/${cab._id}`)} time={cab.time}
                title={`${vehicle(cab.seats)} to ${short(cab.to)}`} detail={`${formatDay(cab.date)}, ${cab.members.length} of ${cab.seats} people`}
                tag={cab.cancelled ? 'Cancelled' : cab.booked ? `Booked · ₹${cab.share} each` : cab.members.length >= cab.seats ? 'Full' : 'Filling up'} />
            ))}
          </Section>
        )}
        {offered.data?.length > 0 && (
          <Section title="Rides you offer">
            {offered.data.map((ride) => (
              <Row key={ride._id} time={ride.time} title={`${short(ride.from)} to ${short(ride.to)}`}
                detail={`${ride.date ? formatDay(ride.date) : ride.days.length === 7 ? 'Every day' : `Every ${ride.days.map((day) => DAYS[day].slice(0, 3)).join(', ')}`} · ${ride.coming.length ? `${ride.coming.length} coming or asked` : 'no one yet'}`}
                tag={ride.pricePerKm ? `₹${ride.pricePerKm}/km` : 'Free'} onPress={() => router.push({ pathname: '/offer', params: { id: ride._id } })} />
            ))}
          </Section>
        )}
        {past?.length > 0 && (
          <Section title="Past trips">{past.map((trip) => <TripRow key={trip._id} trip={trip} />)}</Section>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const Section = ({ title, children }) => (
  <View style={{ gap: 10 }}>
    <Txt weight="bold" size={18}>{title}</Txt>
    {children}
  </View>
)

function TripRow({ trip }) {
  const other = (trip.isRider ? trip.driver : trip.rider) ?? { name: 'Deleted account' }
  const asks = !trip.isRider && trip.status === 'requested'
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/trip/${trip._id}`)} style={[s.row, asks && { borderColor: color.pink, borderWidth: 2 }]}>
      <Initials person={other} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt weight="bold" size={16} numberOfLines={1}>{trip.isRider ? `Ride with ${other.name}` : `${other.name} rides with you`}</Txt>
        <Txt soft size={14} numberOfLines={1}>{formatDay(trip.date)}, {formatTime(trip.time)} · {short(trip.from)} to {short(trip.to)}</Txt>
        <Tag pink={asks || trip.status === 'riding'}>{asks ? 'Wants a seat' : STEPS[trip.status]}</Tag>
      </View>
      <Txt weight="heavy">{formatFare(trip.fare)}</Txt>
    </Pressable>
  )
}

const Row = ({ time, title, detail, tag, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={s.row}>
    <View style={s.time}><Txt weight="heavy" size={15}>{formatTime(time)}</Txt></View>
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Txt weight="bold" size={16} numberOfLines={1}>{title}</Txt>
      <Txt soft size={14} numberOfLines={1}>{detail}</Txt>
      {tag && <Tag>{tag}</Tag>}
    </View>
    <Icon name="next" size={20} stroke={color.soft} />
  </Pressable>
)

const s = StyleSheet.create({
  page: { padding: 20, gap: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { gap: 10, padding: 18, borderRadius: 18, backgroundColor: color.tint },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: color.edge },
  time: { width: 64 },
})
