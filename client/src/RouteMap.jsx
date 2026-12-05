import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { initials } from './Face.jsx'
import s from './app.module.css'

setWorkerUrl(workerUrl)

const line = (coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })

function dotFor(person) {
  const dot = document.createElement('div')
  dot.className = s.dot
  dot.dataset.mine = Boolean(person.mine)
  dot.textContent = person.mine ? 'You' : initials(person.name)
  dot.setAttribute('aria-label', person.mine ? 'You' : person.name)
  return dot
}

// Shown once a trip has started: the stops, the road between them, and the people on it as they move.
export default function RouteMap({ from, stops = [], to, route, people = [] }) {
  const box = useRef(null)
  const [map, setMap] = useState(null)
  const dots = useRef({})
  // Bumped to build the map again after the phone threw its graphics away.
  const [build, setBuild] = useState(0)

  useEffect(() => {
    const created = new Map({
      container: box.current, style: 'https://tiles.openfreemap.org/styles/positron', center: [77.12, 28.53], zoom: 9.5,
      // The credit folds into an (i) button, so it doesn't cover the map on phones.
      attributionControl: { compact: true },
    })
    created.addControl(new NavigationControl({ showCompass: false }))
    created.on('load', () => {
      // MapLibre opens the folded credit at first. Start it closed; the (i) button still shows it.
      box.current?.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show')
      created.addSource('route', { type: 'geojson', data: line([]) })
      created.addLayer({
        id: 'route', type: 'line', source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c8145c', 'line-width': 6 },
      })
      setMap(created)
    })
    // Phones drop a background tab's graphics. Build the map again once the page is back on screen.
    let lost = false
    const back = () => lost && !document.hidden && setBuild((n) => n + 1)
    created.on('webglcontextlost', () => {
      lost = true
      back()
    })
    document.addEventListener('visibilitychange', back)
    return () => {
      document.removeEventListener('visibilitychange', back)
      created.remove()
      dots.current = {}
      setMap(null)
    }
  }, [build])

  useEffect(() => {
    if (!map) return
    const spots = [[from, '#10372e'], ...stops.map((stop) => [stop, '#718981']), [to, '#c8145c']]
    const markers = spots.map(([place, color]) => new Marker({ color, scale: color === '#718981' ? 0.7 : 1 }).setLngLat(place).addTo(map))
    const bounds = spots.reduce((box, [place]) => box.extend(place), new LngLatBounds(from, from))
    map.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 0 })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, from, stops, to])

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

  // Each person glides to their new place, so it reads as moving rather than jumping.
  useEffect(() => {
    if (!map) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const frames = []
    for (const person of people) {
      const to = [person.lng, person.lat]
      const dot = dots.current[person.id]
      if (!dot) {
        dots.current[person.id] = new Marker({ element: dotFor(person) }).setLngLat(to).addTo(map)
        if (!map.getBounds().contains(to)) map.fitBounds(map.getBounds().extend(to), { padding: 50, maxZoom: 15, duration: still ? 0 : 600 })
        continue
      }
      dot.getElement().dataset.old = Boolean(person.old)
      const [x, y] = dot.getLngLat().toArray()
      const start = performance.now()
      const glide = (now) => {
        const done = still ? 1 : Math.min(1, (now - start) / 1000)
        dot.setLngLat([x + (to[0] - x) * done, y + (to[1] - y) * done])
        if (done < 1) frames.push(requestAnimationFrame(glide))
      }
      glide(start)
    }
    for (const id of Object.keys(dots.current)) {
      if (people.some((person) => String(person.id) === id)) continue
      dots.current[id].remove()
      delete dots.current[id]
    }
    return () => frames.forEach(cancelAnimationFrame)
  }, [map, people])

  return <div ref={box} className={s.map} />
}
