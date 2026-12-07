import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { initialsOf } from './ui.js'
import { color, font } from './theme.js'

// Free tiles with no key, the same light map the website uses.
const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const DELHI = [77.209, 28.6139]

const boundsOf = (points) => {
  const lngs = points.map((p) => p[0])
  const lats = points.map((p) => p[1])
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
}

// The trip as Saath draws it everywhere: an ink road with the pink route line on top,
// a ring where you start and a square where you get off. People show as initials.
export default function RouteMap({ from, stops = [], to, route, people = [], center, bottom = 0, top = 0, style }) {
  const ends = [from, ...stops, to].filter(Boolean)
  const line = route ?? (ends.length > 1 ? ends.map((p) => [p.lng, p.lat]) : null)
  const all = [...(line ?? []), ...people.map((p) => [p.lng, p.lat])]
  const pad = { top: 60 + top, bottom: 40 + bottom, left: 40, right: 40 }
  const camera = all.length > 1 ? { bounds: boundsOf(all), padding: pad }
    : { center: all[0] ?? (center ? [center.lng, center.lat] : DELHI), zoom: all[0] || center ? 14 : 10.5, padding: { ...pad, top: pad.top - 40 } }

  return (
    <Map style={[StyleSheet.absoluteFill, style]} mapStyle={STYLE} logo={false} compass={false} attributionPosition={{ top: 8 + top, right: 8 }}>
      <Camera {...camera} duration={600} easing="ease" />
      {line && (
        <GeoJSONSource id="route" data={{ type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: {} }}>
          <Layer id="road" type="line" style={{ lineColor: color.ink, lineWidth: 9, lineCap: 'round', lineJoin: 'round' }} />
          <Layer id="line" type="line" style={{ lineColor: color.pink, lineWidth: 5, lineCap: 'round', lineJoin: 'round' }} />
        </GeoJSONSource>
      )}
      {from && (
        <Marker id="from" lngLat={[from.lng, from.lat]}>
          <View style={m.start} accessibilityLabel={`Pickup: ${from.name}`} />
        </Marker>
      )}
      {stops.map((stop, i) => (
        <Marker key={`stop${i}`} id={`stop${i}`} lngLat={[stop.lng, stop.lat]}>
          <View style={[m.start, { width: 14, height: 14 }]} accessibilityLabel={`Stop: ${stop.name}`} />
        </Marker>
      ))}
      {to && (
        <Marker id="to" lngLat={[to.lng, to.lat]}>
          <View style={m.end} accessibilityLabel={`Drop: ${to.name}`} />
        </Marker>
      )}
      {people.map((person) => (
        <Marker key={person.id} id={`p${person.id}`} lngLat={[person.lng, person.lat]}>
          <View style={[m.person, person.mine && { backgroundColor: color.pink }, person.old && { opacity: 0.5 }]} accessibilityLabel={person.mine ? 'You' : person.name}>
            <Text style={m.personText}>{person.mine ? 'You' : initialsOf(person.name)}</Text>
          </View>
        </Marker>
      ))}
    </Map>
  )
}

const m = StyleSheet.create({
  start: { width: 18, height: 18, borderRadius: 9, backgroundColor: color.white, borderWidth: 4, borderColor: color.ink },
  end: { width: 18, height: 18, borderRadius: 4, backgroundColor: color.pink, borderWidth: 3, borderColor: color.white },
  person: { minWidth: 40, height: 40, paddingHorizontal: 6, borderRadius: 20, backgroundColor: color.ink, borderWidth: 3, borderColor: color.white, alignItems: 'center', justifyContent: 'center' },
  personText: { fontFamily: font.bold, fontSize: 13, color: color.white },
})
