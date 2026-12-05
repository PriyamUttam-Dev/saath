import { useId, useState } from 'react'
import { formatTime, timeNow, today } from './format.js'
import s from './app.module.css'

const STEP = 15
const DAY = 24 * 60
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
export const MORNING = ['07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30']
export const EVENING = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00']

// A time in a tap or two: common times as buttons, and minus or plus 15 minutes to fine-tune.
// The phone's own time wheel was slow to set, so this replaces it. The value goes in a hidden input named `name`.
export default function TimeField({ label, name, defaultValue = '09:00', date, suggest = [...MORNING, ...EVENING], onChange }) {
  const id = useId()
  const isToday = date === today()
  const now = toMinutes(timeNow())
  const next = Math.ceil((now + 10) / STEP) * STEP // at least 10 minutes away, to get ready
  // A default that has already gone today starts at the next free time instead.
  const [time, setTime] = useState(() => (isToday && toMinutes(defaultValue) <= now && next < DAY ? toTime(next) : defaultValue))
  const set = (next) => { setTime(next); onChange?.(next) }
  const step = (by) => {
    const at = toMinutes(time)
    // Snap to the quarter hour first, so 9:10 goes to 9:15 or 9:00.
    const next = by > 0 ? Math.floor(at / STEP) * STEP + STEP : Math.ceil(at / STEP) * STEP - STEP
    set(toTime((next + DAY) % DAY))
  }
  // Today, the earliest choices are the next quarter hours, and times already gone are left out.
  const soon = isToday ? [0, 15, 45].map((add) => toTime(Math.min(DAY - STEP, next + add))) : []
  const choices = [...new Set([...soon, ...suggest])].filter((choice) => !isToday || toMinutes(choice) > now).sort()
  const gone = isToday && toMinutes(time) <= now

  return (
    <div className={s.clock} role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div>
        <button type="button" className={s.icon} aria-label={`${STEP} minutes earlier`} onClick={() => step(-1)}>−</button>
        <output aria-live="polite">{formatTime(time)}</output>
        <button type="button" className={s.icon} aria-label={`${STEP} minutes later`} onClick={() => step(1)}>+</button>
      </div>
      <ul aria-label={`Quick choices for ${label.toLowerCase()}`}>
        {choices.map((choice) => (
          <li key={choice}><button type="button" aria-pressed={choice === time} onClick={() => set(choice)}>{formatTime(choice)}</button></li>
        ))}
      </ul>
      {gone && <small className={s.error}>That time has passed today.</small>}
      <input type="hidden" name={name} value={time} />
    </div>
  )
}
