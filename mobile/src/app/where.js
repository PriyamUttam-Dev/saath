import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useMe, useSend } from '../api.js'
import { addDays, formatDay, formatTime, today } from '../format.js'
import PlaceSearch from '../PlaceSearch.js'
import { color } from '../theme.js'
import { asParam, fromParam, savedPlaces, timesFrom } from '../trip.js'
import { BackButton, Button, Chip, Problem, Title, Txt } from '../ui.js'

// Where to: pickup and drop, and when you leave. Also sets your daily trip, when opened for that.
export default function Where() {
  const start = fromParam(useLocalSearchParams().trip) ?? {}
  const { data: me } = useMe()
  const { work, commute } = savedPlaces(me)
  const [from, setFrom] = useState(start.from ?? null)
  const [to, setTo] = useState(start.to ?? null)
  const [editing, setEditing] = useState(!start.from ? 'from' : 'to')
  const [date, setDate] = useState(start.date ?? today())
  const times = timesFrom(start.save ? addDays(today(), 1) : date)
  const [time, setTime] = useState(start.time ?? commute?.leave ?? (start.save ? '09:00' : times[0]))
  const send = useSend()
  const saved = [
    commute && { ...commute.from, label: 'Daily trip start', icon: 'home', area: commute.from.name },
    commute && { ...commute.to, label: 'Daily trip end', icon: 'pin', area: commute.to.name },
    work && { ...work, label: 'Your workplace', icon: 'pin', area: work.name },
  ].filter(Boolean)
  const pick = (place) => {
    if (editing === 'from') {
      setFrom(place)
      if (!to) setEditing('to')
      else setEditing(null)
    } else {
      setTo(place)
      if (!from) setEditing('from')
      else setEditing(null)
    }
  }
  const ready = from && to
  const go = () => {
    if (start.save) {
      return send.mutate(['/me/commute', { from, to, leave: time, days: me.commute?.days }, 'PUT'], { onSuccess: () => router.back() })
    }
    router.push({ pathname: '/choose', params: { trip: asParam({ from, to, date, time, mode: start.mode ?? 'find' }) } })
  }
  const dates = [today(), addDays(today(), 1), addDays(today(), 2)]
  const morning = ['07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '17:30', '18:00', '18:30', '19:00']

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <View style={s.top}>
            <BackButton />
            <Title size={22}>{start.save ? 'Your daily trip' : start.mode === 'cab' ? 'Share a cab' : 'Where to?'}</Title>
          </View>

          {/* Pickup and drop, joined by the route line like stops. */}
          <View style={s.ends}>
            <View style={s.line}>
              <View style={s.start} />
              <View style={s.dots} />
              <View style={s.end} />
            </View>
            <View style={{ flex: 1, gap: 10 }}>
              <End label="Pickup" place={from} on={editing === 'from'} onPress={() => setEditing('from')} />
              <End label="Drop" place={to} on={editing === 'to'} onPress={() => setEditing('to')} />
            </View>
          </View>

          {editing ? (
            <PlaceSearch key={editing} autoFocus label={editing === 'from' ? 'Search for your pickup' : 'Search for where you’re going'}
              onPick={pick} saved={saved} />
          ) : (
            <View style={{ gap: 18 }}>
              {!start.save && (
                <View style={{ gap: 8 }}>
                  <Txt weight="bold" size={15}>Day</Txt>
                  <View style={s.chips}>{dates.map((day) => <Chip key={day} label={formatDay(day)} on={date === day} onPress={() => setDate(day)} />)}</View>
                </View>
              )}
              <View style={{ gap: 8 }}>
                <Txt weight="bold" size={15}>Leave at</Txt>
                <View style={s.chips}>
                  {(start.save ? morning : times).map((one) => <Chip key={one} label={formatTime(one)} on={time === one} onPress={() => setTime(one)} />)}
                </View>
              </View>
              {start.save && <Txt soft size={15}>Only you can see these places. We look for rides on weekdays.</Txt>}
              {send.error && <Problem>{send.error.message}</Problem>}
              <Button busy={send.isPending} disabled={!ready} onPress={go}>
                {start.save ? 'Save my daily trip' : start.mode === 'cab' ? 'Find people to share with' : 'See rides'}
              </Button>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const End = ({ label, place, on, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${place?.name ?? 'not chosen'}`} onPress={onPress}
    style={[s.field, on && { borderColor: color.ink }]}>
    <Txt soft size={12}>{label}</Txt>
    <Txt weight={place ? 'semibold' : 'regular'} soft={!place} size={16} numberOfLines={1}>{place?.name ?? `Choose ${label.toLowerCase()}`}</Txt>
  </Pressable>
)

const s = StyleSheet.create({
  page: { padding: 20, gap: 20 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -10 },
  ends: { flexDirection: 'row', gap: 12 },
  line: { width: 18, alignItems: 'center', paddingVertical: 24 },
  start: { width: 14, height: 14, borderRadius: 7, borderWidth: 3.5, borderColor: color.ink, backgroundColor: color.white },
  dots: { flex: 1, width: 0, borderLeftWidth: 3, borderColor: color.pink, borderStyle: 'dotted', marginVertical: 4 },
  end: { width: 14, height: 14, borderRadius: 3, backgroundColor: color.pink },
  field: { height: 60, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: color.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
