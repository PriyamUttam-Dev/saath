import { Router } from 'express'
import { z } from 'zod'
import { fail } from '../http.js'

const DELHI_NCR = '76.7,28.1,77.8,29.0'
export const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
export const place = point.extend({ name: z.string().trim().min(1, 'Choose a place').max(160) })

async function ask(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!res?.ok) fail(502, 'The map service isn’t responding. Try again in a moment.')
  return res.json()
}

function toPlace({ properties: p, geometry }) {
  const parts = [p.name ?? p.street, p.locality ?? p.district, p.city ?? p.county]
  const [lng, lat] = geometry.coordinates
  return { name: [...new Set(parts.filter(Boolean))].join(', ') || 'Pinned location', lat, lng }
}

export async function getRoute(from, to) {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
  const [route] = (await ask(url)).routes ?? []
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
  const found = await ask(`https://photon.komoot.io/api/?limit=5&bbox=${DELHI_NCR}&q=${encodeURIComponent(q)}`)
  res.json(found.features.map(toPlace))
})

places.get('/at', async (req, res) => {
  const { lat, lng } = point.parse(req.query)
  const [found] = (await ask(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`)).features
  res.json({ name: found ? toPlace(found).name : 'Pinned location', lat, lng })
})

places.get('/route', async (req, res) => {
  const { fromLat, fromLng, toLat, toLng } = req.query
  res.json(await getRoute(point.parse({ lat: fromLat, lng: fromLng }), point.parse({ lat: toLat, lng: toLng })))
})
