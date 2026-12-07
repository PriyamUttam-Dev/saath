import { addDays, timeNow, today, weekday } from './format.js'

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const toTime = (total) => `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
export const greeting = () => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

// The next time someone makes their daily trip. Once today's has left, it's the next day they go.
export function nextCommute({ from, to, leave, days = [1, 2, 3, 4, 5] }) {
  const now = timeNow()
  const date = Array.from({ length: 8 }, (_, i) => addDays(today(), i))
    .find((day) => days.includes(weekday(day)) && (day > today() || leave > now)) ?? addDays(today(), 1)
  const label = date === today() ? 'Today' : date === addDays(today(), 1) ? 'Tomorrow' : DAYS[weekday(date)]
  return { date, label, from, to, time: leave }
}

// The places a person saves: where their daily trip starts and ends, and their workplace.
export function savedPlaces(me) {
  const work = me.location && { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] }
  const commute = me.commute && { ...me.commute, from: me.commute.from ?? me.commute.home, to: me.commute.to ?? work }
  return { work, commute }
}

// Screens pass a whole trip (places, date, time) to each other as one parameter.
export const asParam = (trip) => JSON.stringify(trip)
export const fromParam = (value) => {
  try {
    return value ? JSON.parse(value) : null
  } catch {
    return null
  }
}

// Times the next few hours, every 15 minutes, for the "Leave at" chips.
export function timesFrom(date, count = 8) {
  const start = date === today() ? Math.ceil((minutes(timeNow()) + 10) / 15) * 15 : 8 * 60
  return Array.from({ length: count }, (_, i) => start + i * 15).filter((m) => m < 24 * 60).map(toTime)
}
