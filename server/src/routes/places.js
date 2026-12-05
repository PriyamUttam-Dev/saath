import { Router } from 'express'
import { z } from 'zod'
import { fail } from '../http.js'

const DELHI_NCR = '76.7,28.1,77.8,29.0'
export const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
export const place = point.extend({ name: z.string().trim().min(1, 'Choose a place').max(160) })
export const stops = z.array(place).max(3, 'Add up to 3 stops').default([])

// The free map services ask apps to say who they are. Unnamed requests from shared hosting can be refused.
const headers = { 'User-Agent': `Saath/1.0 (${process.env.RENDER_EXTERNAL_URL ?? 'local development'})` }

// Asks each address in turn, trying the first twice, because a sleeping server's first call is often slow.
async function ask(...urls) {
  for (const url of [urls[0], ...urls]) {
    const started = Date.now()
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) })
      if (res.ok) return await res.json()
      console.error('Map service failed', new URL(url).host, res.status, `${Date.now() - started}ms`)
    } catch (err) {
      console.error('Map service failed', new URL(url).host, err.name, `${Date.now() - started}ms`)
    }
  }
  fail(502, 'The map service isn’t responding. Try again in a moment.')
}

// Title and area are only for showing search results. The saved place keeps the full name.
function toPlace({ properties: p, geometry }) {
  const [title, ...area] = [...new Set([p.name ?? p.street, p.locality ?? p.district, p.city ?? p.county].filter(Boolean))]
  const [lng, lat] = geometry.coordinates
  return { name: [title, ...area].join(', ') || 'Pinned location', title: title ?? 'Pinned location', area: area.join(', '), lat, lng }
}

// The road through every point in order: pickup, any stops, then drop.
export async function getRoute(points) {
  const path = `${points.map(({ lng, lat }) => `${lng},${lat}`).join(';')}?overview=full&geometries=geojson`
  // OpenStreetMap Germany runs the same route service, so it stands in when the main one is busy.
  const [route] = (await ask(`https://router.project-osrm.org/route/v1/driving/${path}`, `https://routing.openstreetmap.de/routed-car/route/v1/driving/${path}`)).routes ?? []
  if (!route) fail(400, 'We couldn’t find a road between those places')
  const line = route.geometry.coordinates
  return {
    // MongoDB can reject a line that repeats a point.
    coordinates: line.filter((p, i) => !i || p[0] !== line[i - 1][0] || p[1] !== line[i - 1][1]),
    km: Math.round(route.distance / 100) / 10,
    minutes: Math.round(route.duration / 60),
  }
}

export const places = Router()

places.get('/search', async (req, res) => {
  const q = z.string().trim().min(3).max(100).parse(req.query.q)
  const found = await ask(`https://photon.komoot.io/api/?limit=8&bbox=${DELHI_NCR}&q=${encodeURIComponent(q)}`)
  const list = found.features.map(toPlace)
  res.json(list.filter((one, i) => list.findIndex((other) => other.name === one.name) === i))
})

places.get('/at', async (req, res) => {
  const { lat, lng } = point.parse(req.query)
  const [found] = (await ask(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`)).features
  res.json({ name: found ? toPlace(found).name : 'Pinned location', lat, lng })
})

// points=lng,lat;lng,lat for the pickup, up to 3 stops and the drop.
places.get('/route', async (req, res) => {
  const points = z.string().max(400).parse(req.query.points).split(';').map((pair) => {
    const [lng, lat] = pair.split(',')
    return point.parse({ lng, lat })
  })
  if (points.length < 2 || points.length > 5) fail(400, 'Choose a pickup and a drop, with up to 3 stops')
  res.json(await getRoute(points))
})
