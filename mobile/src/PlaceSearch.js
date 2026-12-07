import * as Location from 'expo-location'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { placeAt, searchPlaces } from './places.js'
import { color, font } from './theme.js'
import { Icon, Problem, Txt } from './ui.js'

// Where am I? Asks once, then turns the phone's position into a place name.
export async function here() {
  const { granted } = await Location.requestForegroundPermissionsAsync()
  if (!granted) throw new Error('Allow location for Saath in your phone’s settings, or search for the place.')
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
  return placeAt(coords.latitude, coords.longitude)
}

// Search for a place in Delhi NCR. Typing waits a moment before searching, so each letter isn't a request.
export default function PlaceSearch({ label, value, onPick, autoFocus, saved = [], onFocus, focused = true }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    if (q.trim().length < 3) return
    let current = true
    const later = setTimeout(() => {
      setBusy(true)
      searchPlaces(q.trim())
        .then((list) => current && (setFound(list), setProblem('')), (err) => current && setProblem(err.message))
        .finally(() => current && setBusy(false))
    }, 350)
    return () => { current = false; clearTimeout(later) }
  }, [q])

  const pick = (place) => {
    setQ('')
    setFound([])
    onPick({ name: place.name, lat: place.lat, lng: place.lng })
  }
  const locate = async () => {
    setBusy(true)
    try {
      pick(await here())
    } catch (err) {
      setProblem(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={[s.field, focused && s.on]}>
        <TextInput value={q} onChangeText={setQ} onFocus={onFocus} placeholder={value?.name ?? label} placeholderTextColor={value ? color.ink : color.soft}
          accessibilityLabel={label} autoFocus={autoFocus} returnKeyType="search" style={s.input} />
        {busy ? <ActivityIndicator color={color.pink} /> : q ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={8} onPress={() => setQ('')}><Icon name="close" size={20} stroke={color.soft} /></Pressable>
        ) : null}
      </View>
      {problem ? <Problem>{problem}</Problem> : null}
      {focused && (
        <View>
          {(q.trim().length >= 3 ? found : [{ here: true }, ...saved]).map((item, i) => item.here ? (
            <Row key="here" icon="locate" title="Use where I am now" onPress={locate} />
          ) : (
            <Row key={`${item.name}${i}`} icon={item.icon ?? 'pin'} title={item.label ?? item.title ?? item.name.split(',')[0]}
              area={item.area ?? item.name.split(',').slice(1).join(',').trim()} onPress={() => pick(item)} />
          ))}
          {!busy && q.trim().length >= 3 && found.length === 0 && !problem && (
            <Txt soft size={15} style={{ padding: 12 }}>No places match. Try a sector, landmark or office name.</Txt>
          )}
        </View>
      )}
    </View>
  )
}

const Row = ({ icon, title, area, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: color.tint }]}>
    <View style={s.rowIcon}><Icon name={icon} size={20} /></View>
    <View style={{ flex: 1 }}>
      <Txt weight="semibold" size={16} numberOfLines={1}>{title}</Txt>
      {area ? <Txt soft size={14} numberOfLines={1}>{area}</Txt> : null}
    </View>
  </Pressable>
)

const s = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.white },
  on: { borderColor: color.ink },
  input: { flex: 1, fontFamily: font.medium, fontSize: 16, color: color.ink, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 6, borderRadius: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
})
