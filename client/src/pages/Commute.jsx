import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { addDays, formatFare, formatTime, formatWalk, timeNow, today, weekday } from '../format.js'
import { Action, Bones, Button, Icon, Road, Sample } from '../parts.jsx'
import PlaceField from '../PlaceField.jsx'
import TimeField, { EVENING, MORNING } from '../TimeField.jsx'
import app from '../app.module.css'
import s from './Commute.module.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
// Rides leaving more than this far from your time are shown as other ways, not as your match.
const CLOSE_MINUTES = 60
const greeting = () => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}
// People lists stop at 60, so a full list means at least that many.
const count = (list) => (list ? (list.length >= 60 ? '60+' : list.length) : '…')

// Home: where you're going, who's going your way, and who you could meet.
export default function Commute() {
  const { data: me } = useMe()
  const [editing, setEditing] = useState(false)
  const work = { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] }
  const next = me.commute && nextCommute(me.commute)
  const trips = useGet('/bookings')
  const asks = trips.data?.filter((trip) => !trip.isRider && trip.status === 'requested').length
  if (useLocation().state?.joined) return <Welcome me={me} />

  return (
    <div className={s.page}>
      <h1>{greeting()}, {me.name.split(' ')[0]}</h1>
      <p className={app.lead}>{me.commute ? `${me.commute.home.name} to ${me.hub}, and back.` : 'Where do you start from? We’ll find people going your way.'}</p>
      {asks > 0 && (
        <Link to="/rides/trips" className={s.alert}>
          <span>{asks === 1 ? '1 person wants' : `${asks} people want`} a seat in your car</span><Icon name="next" />
        </Link>
      )}
      {!me.commute || editing
        ? <Setup me={me} work={work} onDone={() => setEditing(false)} />
        : <Next commute={me.commute} next={next} work={work} trips={trips.data} onEdit={() => setEditing(true)} />}
      <div className={s.more}>
        <Link className={app.button} to="/rides">Find a ride</Link>
        <Link className={`${app.button} ${app.plain}`} to="/rides" state={{ mode: 'offer', from: me.commute?.home, to: work }}>Offer a seat</Link>
      </div>
      <Matches me={me} work={work} next={next} />
    </div>
  )
}

// Step 3 of signing up: one tap to the first useful screen.
function Welcome({ me }) {
  const navigate = useNavigate()
  const choices = [
    ['Find a carpool', 'Rides on your way to work', () => navigate('/', { replace: true })],
    ['Offer a seat', 'Share your car and the cost', () => navigate('/rides', { replace: true, state: { mode: 'offer' } })],
    ['Meet professionals nearby', 'Connections and referrals', () => navigate('/people', { replace: true })],
    ['All of the above', 'Start with your commute', () => navigate('/', { replace: true })],
  ]
  return (
    <div className={`${app.narrow} ${s.join}`}>
      <p className={app.step}>Step 3 of 3</p>
      <h1>What brings you here, {me.name.split(' ')[0]}?</h1>
      <p className={app.lead}>Pick one to start. Everything else is a tap away.</p>
      <ul className={s.welcome}>
        {choices.map(([title, text, go]) => (
          <li key={title}><button type="button" onClick={go}><strong>{title}</strong><span>{text}</span><Icon name="next" /></button></li>
        ))}
      </ul>
    </div>
  )
}

// The next day you commute, with the legs still to come. After the ride home has left, it's the next working day.
function nextCommute({ home, leave, back, days }) {
  const now = timeNow()
  const date = Array.from({ length: 8 }, (_, i) => addDays(today(), i))
    .find((day) => days.includes(weekday(day)) && (day > today() || back > now)) ?? today()
  const label = date === today() ? 'Today' : date === addDays(today(), 1) ? 'Tomorrow' : DAYS[weekday(date)]
  return { date, label, legs: [{ title: 'To work', from: home, time: leave }, { title: 'Home', to: home, time: back }]
    .filter((leg) => date > today() || leg.time > now) }
}

function Setup({ me, work, onDone }) {
  const send = useSend()
  const saved = me.commute
  const [home, setHome] = useState(saved?.home ?? null)
  const save = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    send.mutate(['/me/commute', { home, leave: form.get('leave'), back: form.get('back'), days: saved?.days }, 'PUT'], { onSuccess: onDone })
  }
  return (
    <form className={`${app.form} ${s.setup}`} onSubmit={save}>
      <div className={app.ends}>
        <PlaceField label="Your home locality" place={home} onPick={setHome} />
        <div className={s.work}>
          <span>Your office</span>
          <p>{work.name} <Link to="/profile">Change</Link></p>
        </div>
      </div>
      <div className={app.pair}>
        <TimeField label="Leave home at" name="leave" defaultValue={saved?.leave ?? '09:00'} suggest={MORNING} />
        <TimeField label="Leave work at" name="back" defaultValue={saved?.back ?? '18:30'} suggest={EVENING} />
      </div>
      <p className={app.hint}>Only you can see your locality. We look for rides on weekdays.</p>
      {send.error && <p className={app.error} role="alert">{send.error.message}</p>}
      <div className={app.actions}>
        <Button busy={send.isPending} disabled={!home}>{home ? 'Find my commute' : 'Choose your locality first'}</Button>
        {saved && <button type="button" className={app.plain} onClick={onDone}>Cancel</button>}
      </div>
    </form>
  )
}

function Next({ commute, next, work, trips, onEdit }) {
  return (
    <section className={s.next}>
      <div className={app.top}>
        <h2>{next.label}</h2>
        <button type="button" className={app.plain} onClick={onEdit}>Change</button>
      </div>
      <div className={s.legs}>
        {next.legs.map((leg, i) => (
          <Leg key={`${next.date}${leg.title}`} title={leg.title} time={leg.time} date={next.date} dark={i === 0} trips={trips}
            from={leg.from ?? work} to={leg.to ?? work} />
        ))}
      </div>
      {next.legs.length === 0 && <p className={app.empty}>No more rides today. {commute.home.name} to {work.name} again tomorrow.</p>}
    </section>
  )
}

function Leg({ title, from, to, date, time, dark, trips }) {
  const search = { from, to, date }
  const rides = useQuery({ queryKey: ['/rides/search', search] })
  const mine = trips?.find((trip) => trip.isRider && trip.active && trip.date === date && trip.from.name === from.name && trip.to.name === to.name)
  const near = rides.data?.filter((ride) => Math.abs(minutes(ride.time) - minutes(time)) <= CLOSE_MINUTES)
    .sort((a, b) => Math.abs(minutes(a.time) - minutes(time)) - Math.abs(minutes(b.time) - minutes(time)))
  const best = near?.[0]
  const others = (rides.data?.length ?? 0) - (best ? 1 : 0)
  // Shared cabs going your way, even if you get off before their end.
  const cabs = useQuery({ queryKey: ['/cabs/search', search] }).data?.length
  const more = { from, to, date, mode: 'find' }

  return (
    <section className={s.leg} data-dark={dark}>
      <h3>{title}<span>{formatTime(time)}</span></h3>
      {rides.isPending && <Bones />}
      {rides.error && <p className={app.error} role="alert">{rides.error.message}</p>}
      {mine ? (
        <>
          <Road people={[mine.driver]} />
          <p className={s.ends}><span>{from.name}</span><span>{to.name}</span></p>
          <p><strong>{mine.status === 'requested' ? `You asked ${mine.driver.name} for a seat.` : `${mine.driver.name} is taking you at ${formatTime(mine.time)}.`}</strong>
            {mine.status === 'requested' ? ' Waiting for their answer.' : ` Your PIN is ${mine.pin}.`}</p>
          <Link className={app.button} to="/rides/trips">See your trip</Link>
        </>
      ) : best ? (
        <>
          <Road people={[best.driver]} />
          <p className={s.ends}><span>{from.name}</span><span>{to.name}</span></p>
          <p><strong>{best.driver.name}</strong> <Sample person={best.driver} /> leaves at {formatTime(best.time)}. {formatWalk(best.match.walk)}, {formatFare(best.match.fare)}.</p>
          <Action to="/bookings" body={{ ...search, rideId: best._id }}>Ask for a seat</Action>
        </>
      ) : rides.data && (
        <>
          <p className={s.ends}><span>{from.name}</span><span>{to.name}</span></p>
          <p>No one drives this way around {formatTime(time)} yet.</p>
          <Link className={app.button} to="/rides" state={{ ...more, mode: 'cab' }}>Share a cab instead</Link>
        </>
      )}
      {others > 0 && !mine && <Link className={s.others} to="/rides" state={more}>See {others === 1 ? '1 other way' : `${others} other ways`}</Link>}
      {cabs > 0 && !mine && <Link className={s.others} to="/rides" state={{ ...more, mode: 'cab' }}>{cabs === 1 ? '1 shared cab' : `${cabs} shared cabs`} going your way</Link>}
    </section>
  )
}

const usePeople = (tab) => useGet(`/people?${new URLSearchParams({ tab, q: '', role: '' })}`).data

// Real counts from the same searches the Rides and Network pages run.
function Matches({ me, work, next }) {
  const atWork = usePeople('work')
  const nearby = usePeople('nearby')
  const refer = usePeople('referrals')
  const leg = next?.legs[0]
  const search = leg && { from: leg.from ?? work, to: leg.to ?? work, date: next.date }
  const rides = useQuery({ queryKey: ['/rides/search', search], enabled: Boolean(search) }).data
  const cabs = useQuery({ queryKey: ['/cabs/search', search], enabled: Boolean(search) }).data
  const tiles = [
    search && [rides && cabs ? rides.length + cabs.length : '…', `Ways to ${leg.title === 'Home' ? 'get home' : 'work'}`, '/rides', { ...search, mode: 'find' }],
    [count(atWork), `At ${me.hub}`, '/people?tab=work'],
    [count(nearby), 'Working nearby', '/people?tab=nearby'],
    [count(refer), 'Open to referrals', '/people?tab=referrals'],
  ].filter(Boolean)

  return (
    <section className={s.matches}>
      <h2>Your Saath matches</h2>
      <ul>
        {tiles.map(([number, label, to, state]) => (
          <li key={label}><Link to={to} state={state}><b>{number}</b><span>{label}</span></Link></li>
        ))}
      </ul>
      {nearby?.length > 0 && (
        <Link to="/people" className={s.people}>
          <Road people={nearby.slice(0, 4)} />
          <span><strong>People around your workplace</strong><span>Connect, chat and ask about referrals</span></span>
          <Icon name="next" />
        </Link>
      )}
    </section>
  )
}
