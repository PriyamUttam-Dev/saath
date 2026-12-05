import { Router } from 'express'
import { z } from 'zod'
import { fail } from '../http.js'

export const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
export const place = point.extend({ name: z.string().trim().min(1, 'Choose a place').max(160) })
export const stops = z.array(place).max(3, 'Add up to 3 stops').default([])

// The free route services ask apps to say who they are. Place search runs in the browser instead: see client/src/places.js.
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
      console.error('Map service failed', new URL(url).host, err.name, err.cause?.code ?? '', `${Date.now() - started}ms`)
    }
  }
  fail(502, 'The map service isn’t responding. Try again in a moment.')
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

// points=lng,lat;lng,lat for the pickup, up to 3 stops and the drop.
places.get('/route', async (req, res) => {
  const points = z.string().max(400).parse(req.query.points).split(';').map((pair) => {
    const [lng, lat] = pair.split(',')
    return point.parse({ lng, lat })
  })
  if (points.length < 2 || points.length > 5) fail(400, 'Choose a pickup and a drop, with up to 3 stops')
  res.json(await getRoute(points))
})
