const METRES_PER_DEGREE = 111320
export const MAX_WALK = 1000 // metres between a stop and the driver's route

// A polygon close to a circle, because MongoDB can't search for lines near a point with a plain radius.
export function circle({ lat, lng }, metres = MAX_WALK) {
  const ring = Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * 2 * Math.PI
    return [
      lng + (metres * Math.cos(angle)) / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)),
      lat + (metres * Math.sin(angle)) / METRES_PER_DEGREE,
    ]
  })
  return { type: 'Polygon', coordinates: [[...ring, ring[0]]] }
}

// How far a point is from a line, and how far along the line its closest spot is. Both in metres.
// shortcut: uses the single closest spot, so a route passing the same place twice may match once; revisit if loops matter
export function locate(line, { lat, lng }) {
  const scaleX = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)
  const points = line.map(([x, y]) => [(x - lng) * scaleX, (y - lat) * METRES_PER_DEGREE])
  let best = { away: Infinity, along: 0 }
  let travelled = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const dx = points[i][0] - ax
    const dy = points[i][1] - ay
    const length = Math.hypot(dx, dy)
    const t = length ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length ** 2)) : 0
    const away = Math.hypot(ax + t * dx, ay + t * dy)
    if (away < best.away) best = { away, along: travelled + t * length }
    travelled += length
  }
  return best
}

export const distance = (a, b) => locate([[a.lng, a.lat], [a.lng, a.lat]], b).away

// The part of a ride someone would take, or null if it doesn't pass every stop in order.
export function matchRide(ride, from, to, stops = []) {
  const spots = [from, ...stops, to].map((spot) => locate(ride.route.coordinates, spot))
  const [start, end] = [spots[0], spots.at(-1)]
  if (spots.some((spot) => spot.away > MAX_WALK)) return null
  if (spots.some((spot, i) => i && spot.along < spots[i - 1].along) || end.along - start.along < 500) return null
  const km = (end.along - start.along) / 1000
  return { km: Math.round(km * 10) / 10, fare: Math.round(km * ride.pricePerKm), walk: Math.round(start.away + end.away) }
}
