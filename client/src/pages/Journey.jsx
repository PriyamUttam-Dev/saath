import { Link } from 'react-router'
import { useGet, useMe } from '../api.js'
import { today } from '../format.js'
import app from '../app.module.css'
import s from './Journey.module.css'

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`

export default function Journey() {
  const { data: me } = useMe()
  const queries = [useGet('/bookings'), useGet('/rides/mine'), useGet('/chats'), useGet('/referrals'), useGet('/cabs')]
  const [trips = [], rides = [], chats = [], referrals = [], cabs = []] = queries.map((query) => query.data)
  const error = queries.find((query) => query.error)?.error

  const active = trips.filter((trip) => trip.active).length + cabs.filter((cab) => !cab.cancelled && cab.date >= today()).length
  const unread = chats.reduce((total, chat) => total + chat.unread, 0)
  const toAnswer = referrals.filter((referral) => referral.received && referral.status === 'sent').length
  const stops = [
    { to: '/rides', name: 'Rides', text: 'Find a seat, offer yours or share a cab', done: trips.length + rides.length + cabs.length > 0 },
    { to: '/trips', name: 'Trips', text: active ? count(active, 'active trip', 'active trips') : 'See your PIN and payments', done: trips.some((trip) => trip.status === 'completed') || cabs.some((cab) => cab.booked) },
    { to: '/people', name: 'People', text: 'Meet people who work near you', done: chats.length > 0 },
    { to: '/chats', name: 'Chats', text: unread ? count(unread, 'unread message', 'unread messages') : 'Talk to people you’ve met', done: chats.some((chat) => chat.last) },
    { to: '/referrals', name: 'Referrals', text: toAnswer ? count(toAnswer, 'request to answer', 'requests to answer') : 'Get help with your next job', done: referrals.length > 0 },
  ]
  // The truck waits at the start of the road until we know how far this person has come.
  const firstLeft = stops.findIndex((stop) => !stop.done)
  const at = !queries.every((query) => query.data) ? -1 : firstLeft < 0 ? stops.length : firstLeft

  return (
    <div className={s.page}>
      <h1>Where to, {me.name.split(' ')[0]}?</h1>
      {error && <p className={app.error} role="alert">{error.message}</p>}
      <div className={s.journey}>
        <ol>
          {stops.map((stop, i) => (
            <li key={stop.to} style={{ '--i': i }} data-done={stop.done}>
              <Link to={stop.to} aria-current={i === at ? 'step' : undefined}>
                <strong>{stop.name}</strong>
                <span>{stop.text}</span>
                {i === at && <b className={app.plate}>Next stop</b>}
              </Link>
            </li>
          ))}
        </ol>
        <div className={s.track} style={{ '--i': at }} aria-hidden="true">
          <svg viewBox="0 0 84 40" width="84" height="40">
            <rect x="1.5" y="1.5" width="55" height="37" rx="4" fill="#14649d" stroke="#ffc71f" strokeWidth="3" />
            <path d="M29 8l12 12l-12 12l-12-12z" fill="#ffc71f" />
            <circle cx="29" cy="20" r="5" fill="#c5122f" />
            <path d="M60 3h14q8 0 8 8v18q0 8-8 8H60z" fill="#c5122f" stroke="#ffc71f" strokeWidth="2" />
            <path d="M70 8h4q3 0 3 4v16q0 4-3 4h-4z" fill="#fff" />
          </svg>
        </div>
      </div>
    </div>
  )
}
