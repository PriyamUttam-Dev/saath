const zone = { timeZone: 'Asia/Kolkata' }

export const today = () => new Date().toLocaleDateString('en-CA', zone)
export const timeNow = () => new Date().toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' })
export const addDays = (day, count) => new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10)
export const weekday = (day) => new Date(day).getUTCDay()
export const formatDay = (day) =>
  day === today() ? 'Today' : new Date(`${day}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
export const formatTime = (time) =>
  new Date(`2000-01-01T${time}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
export const splitList = (text) => (text ?? '').split(',').map((item) => item.trim()).filter(Boolean)
export const formatWalk = (metres) => (metres < 1000 ? `${metres} m walk` : `${(metres / 1000).toFixed(1)} km walk`)
export const formatFare = (fare) => (fare ? `₹${fare}` : 'Free')
export const formatWork = (person) =>
  person.workStatus === 'looking' ? 'Looking for work' : [person.role, person.company].filter(Boolean).join(' at ') || 'Working'
