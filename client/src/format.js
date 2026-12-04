const zone = { timeZone: 'Asia/Kolkata' }

export const today = () => new Date().toLocaleDateString('en-CA', zone)
export const formatDay = (day) =>
  day === today() ? 'Today' : new Date(`${day}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
export const formatTime = (time) =>
  new Date(`2000-01-01T${time}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
export const formatFare = (fare) => (fare ? `₹${fare}` : 'Free')
export const formatWork = (person) =>
  person.workStatus === 'looking' ? 'Looking for work' : [person.role, person.company].filter(Boolean).join(' at ') || 'Working'
