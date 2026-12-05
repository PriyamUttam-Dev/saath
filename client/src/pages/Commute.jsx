import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { addDays, formatDay, formatFare, formatTime, formatWalk, timeNow, today, weekday } from '../format.js'
import { Action, Bones, Button, Icon, Road, Sample } from '../parts.jsx'
import PlaceField from '../PlaceField.jsx'
import TimeField, { EVENING, MORNING } from '../TimeField.jsx'
import app from '../app.module.css'
import s from './Commute.module.css'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
// Rides leaving more than this far from your time are shown as other ways, not as your match.
const CLOSE_MINUTES = 60

export default function Commute() {
  const { data: me } = useMe()
  const [editing, setEditing] = useState(false)
  const work = { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] }
  if (!me.commute || editing) return <Setup me={me} work={work} onDone={() => setEditing(false)} />
  return <Week me={me} work={work} onEdit={() => setEditing(true)} />
}

function Setup({ me, work, onDone }) {
  const send = useSend()
  const joined = useLocation().state?.joined
  const saved = me.commute
  const [home, setHome] = useState(saved?.home ?? null)
  const save = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    send.mutate(['/me/commute', { home, leave: form.get('leave'), back: form.get('back'), days: form.getAll('days').map(Number) }, 'PUT'], { onSuccess: onDone })
  }
  return (
    <div className={app.narrow}>
      {joined && !saved && <p className={s.step}>Step 3 of 3</p>}
      <h1>Tell us your commute once</h1>
      <p className={app.lead}>We’ll find your ride every working day. Only you can see your home stop.</p>
      <form className={app.form} onSubmit={save}>
        <div className={app.ends}>
          <PlaceField label="Home stop" place={home} onPick={setHome} />
          <div className={s.work}>
            <span>Work</span>
            <p>{work.name} <Link to="/profile">Change</Link></p>
          </div>
        </div>
        <div className={app.pair}>
          <TimeField label="Leave home at" name="leave" defaultValue={saved?.leave ?? '09:00'} suggest={MORNING} />
          <TimeField label="Leave work at" name="back" defaultValue={saved?.back ?? '18:30'} suggest={EVENING} />
        </div>
        <fieldset className={app.choice}>
          <legend>Days</legend>
          {DAYS.map((day, i) => (
            <label key={day}><input type="checkbox" name="days" value={i} defaultChecked={saved ? saved.days.includes(i) : i > 0 && i < 6} />{day}</label>
          ))}
        </fieldset>
        {send.error && <p className={app.error} role="alert">{send.error.message}</p>}
        <Button busy={send.isPending} disabled={!home}>{home ? 'Find people going my way' : 'Choose your home stop first'}</Button>
        {saved ? <button type="button" className={app.plain} onClick={onDone}>Keep my commute as it is</button>
          : <Link className={`${app.button} ${app.plain}`} to="/people">Not commuting? Meet people instead</Link>}
      </form>
    </div>
  )
}

function Week({ me, work, onEdit }) {
  const { home, leave, back, days } = me.commute
  const now = timeNow()
  // The next 5 commute days, skipping today once the ride home has left.
  const dates = Array.from({ length: 8 }, (_, i) => addDays(today(), i))
    .filter((day) => days.includes(weekday(day)) && (day > today() || back > now)).slice(0, 5)
  const [picked, setPicked] = useState(dates[0])
  const date = dates.includes(picked) ? picked : dates[0]
  const trips = useGet('/bookings')
  const legs = [
    { title: 'To work', from: home, to: work, time: leave },
    { title: 'Home', from: work, to: home, time: back },
  ].filter((leg) => date > today() || leg.time > now)
  const asks = trips.data?.filter((trip) => !trip.isRider && trip.status === 'requested').length

  return (
    <div className={s.page}>
      <div className={app.top}>
        <h1>{date === today() ? 'Today’s commute' : `${formatDay(date).split(',')[0]}’s commute`}</h1>
        <button type="button" className={app.plain} onClick={onEdit}>Edit</button>
      </div>
      <div className={s.days}>
        {dates.map((day) => (
          <button key={day} type="button" aria-pressed={day === date} onClick={() => setPicked(day)}>
            {day === today() ? 'Today' : DAYS[weekday(day)]}
          </button>
        ))}
      </div>
      {asks > 0 && (
        <Link to="/trips" className={s.alert}>
          <span>{asks === 1 ? '1 person wants' : `${asks} people want`} a seat in your car</span><Icon name="next" />
        </Link>
      )}
      <div className={s.legs}>
        {legs.map((leg, i) => <Leg key={`${date}${leg.title}`} {...leg} date={date} dark={i === 0} trips={trips.data} />)}
      </div>
      <div className={s.more}>
        <Link className={`${app.button} ${app.plain}`} to="/rides">Go somewhere else</Link>
        <Link className={`${app.button} ${app.plain}`} to="/rides" state={{ mode: 'offer', from: home, to: work }}>Offer your car</Link>
      </div>
      <Nearby me={me} />
    </div>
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
      <h2>{title}<span>{formatTime(time)}</span></h2>
      {rides.isPending && <Bones />}
      {rides.error && <p className={app.error} role="alert">{rides.error.message}</p>}
      {mine ? (
        <>
          <Road people={[mine.driver]} />
          <p className={s.ends}><span>{from.name}</span><span>{to.name}</span></p>
          <p><strong>{mine.status === 'requested' ? `You asked ${mine.driver.name} for a seat.` : `${mine.driver.name} is taking you at ${formatTime(mine.time)}.`}</strong>
            {mine.status === 'requested' ? ' Waiting for their answer.' : ` Your PIN is ${mine.pin}.`}</p>
          <Link className={app.button} to="/trips">See your trip</Link>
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

function Nearby({ me }) {
  const people = useGet(`/people?${new URLSearchParams({ tab: 'nearby', q: '', role: '' })}`)
  if (!people.data?.length) return null
  return (
    <Link to="/people" className={s.people}>
      <Road people={people.data.slice(0, 4)} />
      <span><strong>Meet people near {me.hub}</strong><span>Nearby, or at your workplace</span></span>
      <Icon name="next" />
    </Link>
  )
}
