import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import s from './app.module.css'

setWorkerUrl(workerUrl)

const line = (coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })

export default function RouteMap({ from, to, route, onPick }) {
  const box = useRef(null)
  const pick = useRef(onPick)
  const [map, setMap] = useState(null)
  useEffect(() => { pick.current = onPick })

  useEffect(() => {
    const created = new Map({
      container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', center: [77.12, 28.53], zoom: 9.5,
    })
    created.addControl(new NavigationControl({ showCompass: false }))
    created.on('click', (event) => pick.current(event.lngLat))
    created.on('load', () => {
      created.addSource('route', { type: 'geojson', data: line([]) })
      created.addLayer({
        id: 'route', type: 'line', source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c8145c', 'line-width': 6 },
      })
      setMap(created)
    })
    return () => created.remove()
  }, [])

  useEffect(() => {
    if (!map) return
    const markers = [[from, '#10372e'], [to, '#c8145c']].filter(([place]) => place)
      .map(([place, color]) => new Marker({ color }).setLngLat(place).addTo(map))
    if (from && to) map.fitBounds(new LngLatBounds(from, from).extend(to), { padding: { top: 90, bottom: 45, left: 50, right: 60 }, maxZoom: 14 })
    else if (from || to) map.easeTo({ center: from ?? to, zoom: Math.max(map.getZoom(), 12) })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, from, to])

  // Draws the route from pickup to drop, so the direction is clear.
  useEffect(() => {
    if (!map) return
    const points = route ?? []
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let frame
    const draw = (now) => {
      const done = still ? 1 : Math.min(1, Math.max(0, now - start) / 900)
      map.getSource('route').setData(line(points.slice(0, Math.ceil(points.length * done))))
      if (done < 1) frame = requestAnimationFrame(draw)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [map, route])

  return <div ref={box} className={s.map} />
}
