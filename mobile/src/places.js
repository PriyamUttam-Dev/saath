// Place search runs on the phone, like on the website: Photon refuses requests from shared hosting like Render.
const PHOTON = 'https://photon.komoot.io'
const DELHI_NCR = '76.7,28.1,77.8,29.0'

async function ask(url) {
  const stop = new AbortController()
  const late = setTimeout(() => stop.abort(), 8000)
  const res = await fetch(url, { signal: stop.signal }).catch(() => null).finally(() => clearTimeout(late))
  if (!res?.ok) throw new Error('The map service isn’t responding. Try again in a moment.')
  return res.json()
}

// Title and area are only for showing search results. The saved place keeps the full name.
function toPlace({ properties: p, geometry }) {
  const [title, ...area] = [...new Set([p.name ?? p.street, p.locality ?? p.district, p.city ?? p.county].filter(Boolean))]
  const [lng, lat] = geometry.coordinates
  return { name: [title, ...area].join(', ') || 'Pinned location', title: title ?? 'Pinned location', area: area.join(', '), lat, lng }
}

export async function searchPlaces(q) {
  const found = await ask(`${PHOTON}/api/?limit=8&bbox=${DELHI_NCR}&q=${encodeURIComponent(q)}`)
  const list = found.features.map(toPlace)
  return list.filter((one, i) => list.findIndex((other) => other.name === one.name) === i)
}

export async function placeAt(lat, lng) {
  const [found] = (await ask(`${PHOTON}/reverse?lat=${lat}&lon=${lng}`)).features
  return { name: found ? toPlace(found).name : 'Pinned location', lat, lng }
}

export const short = (place) => place?.name.split(',')[0]
export const routeOf = (points) => `/places/route?points=${points.map(({ lng, lat }) => `${lng},${lat}`).join(';')}`
