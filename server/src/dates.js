// Dates are stored as YYYY-MM-DD and times as HH:mm, always in India's time zone.
const zone = { timeZone: 'Asia/Kolkata' }

export const dayOf = (date) => date.toLocaleDateString('en-CA', zone)
export const today = () => dayOf(new Date())
export const daysAgo = (n) => dayOf(new Date(Date.now() - n * 864e5))
export const timeNow = () => new Date().toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' })
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay()
