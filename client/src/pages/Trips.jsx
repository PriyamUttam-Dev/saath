import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatDay, formatFare, formatTime, formatWork, timeNow, today } from '../format.js'
import { Bones, Action, Button, Name, Pay, Sample } from '../parts.jsx'
import { CallButton } from '../Call.jsx'
import Face from '../Face.jsx'
import { socket } from '../live.js'
import { MyCabs } from './Cabs.jsx'
import { routeOf, Seats } from './Rides.jsx'
import TimeField from '../TimeField.jsx'
import s from '../app.module.css'

const RouteMap = lazy(() => import('../RouteMap.jsx'))
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// Phones report position many times a second. The server takes one every 3 seconds.
const SEND_EVERY_MS = 4000
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
// The same rule as the server: from an hour before an accepted ride, the rider shows the driver where to pick them up.
const pickupSoon = (trip) => trip.status === 'accepted' && trip.date === today() && minutes(timeNow()) >= minutes(trip.time) - 60
const isLive = (trip) => trip.status === 'riding' || pickupSoon(trip)
const STEPS = { requested: 'Asked', accepted: 'Confirmed', riding: 'On the way', completed: 'Done' }

export default function Trips() {
  const trips = useGet('/bookings')
  // Checked again every minute, so sharing starts an hour before pickup without a reload.
  const [, setMinute] = useState(0)
  useEffect(() => {
    const tick = setInterval(() => setMinute((n) => n + 1), 60e3)
    return () => clearInterval(tick)
  }, [])
  const where = useWhereabouts(trips.data?.some(isLive))
  const rides = useGet('/rides/mine')
  const cabs = useGet('/cabs')
  const open = (trip) => trip.active || trip.payment === 'marked' || ['asked', 'sent', 'disputed'].includes(trip.refund)
    || (trip.status === 'completed' && trip.payment === 'due')
  const groups = [
    ['Riding', trips.data?.filter((trip) => open(trip) && trip.isRider)],
    ['Driving', trips.data?.filter((trip) => open(trip) && !trip.isRider)],
    ['Past trips', trips.data?.filter((trip) => !open(trip))],
  ]

  return (
    <div className={s.narrow}>
      <h1>Your trips</h1>
      {trips.isPending && <Bones />}
      {(trips.error ?? rides.error) && <p className={s.error} role="alert">{(trips.error ?? rides.error).message}</p>}
      {trips.data?.length === 0 && cabs.data?.length === 0 && <div className={s.empty}><p>You have no trips yet.</p><div className={s.actions}><Link className={s.button} to="/">See today’s rides</Link><Link className={`${s.button} ${s.plain}`} to="/rides" state={{ mode: 'offer' }}>Offer your car</Link></div></div>}
      <MyCabs />
      {groups.map(([title, list]) => list?.length > 0 && (
        <section key={title}>
          <h2>{title}</h2>
          <ul className={s.list}>{list.map((trip) => <Trip key={trip._id} trip={trip} where={where} />)}</ul>
        </section>
      ))}
      {rides.data?.length > 0 && (
        <section>
          <h2>Rides you offer</h2>
          <ul className={s.list}>{rides.data.map((ride) => <Offered key={ride._id} ride={ride} />)}</ul>
        </section>
      )}
    </div>
  )
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const STATUS = { requested: 'asked', accepted: 'coming', riding: 'in the car' }

// A ride you offer: who asked or is coming on each day, and a form to change it.
function Offered({ ride }) {
  const [editing, setEditing] = useState(false)
  // Grouped by day by hand: Object.groupBy is missing on phones a few years old.
  const days = ride.coming.reduce((all, seat) => ({ ...all, [seat.date]: [...(all[seat.date] ?? []), seat] }), {})
  return (
    <li>
      <strong className={s.time}>{formatTime(ride.time)}</strong>
      <div>
        <h3>{ride.from.name} to {ride.to.name}</h3>
        <p>{ride.date ? formatDay(ride.date) : ride.days.length === 7 ? 'Every day' : `Every ${ride.days.map((day) => DAYS[day]).join(', ')}`}, {ride.seats === 1 ? '1 seat' : `${ride.seats} seats`}</p>
      </div>
      <b>{ride.pricePerKm ? `₹${ride.pricePerKm}/km` : 'Free'}</b>
      <div className={s.wide}>
        {ride.coming.length === 0 ? <p className={s.hint}>Nobody has asked for a seat yet. People going your way see this ride when they search.</p> : (
          <ul className={s.coming} aria-label="Who’s coming">
            {Object.entries(days).map(([date, seats]) => (
              <li key={date}>
                <strong>{formatDay(date)}</strong>
                {seats.map((seat, i) => (
                  <span key={seat._id}>{i > 0 && ', '}<Face person={seat.rider ?? {}} size={28} /><Name person={seat.rider} /> <small>{STATUS[seat.status]}</small></span>
                ))}
                <small>{ride.seatsLeft[date] ?? ride.seats} of {ride.seats} free</small>
              </li>
            ))}
          </ul>
        )}
        {editing ? <EditRide ride={ride} onDone={() => setEditing(false)} /> : (
          <div className={s.actions}>
            <button type="button" className={s.plain} onClick={() => setEditing(true)}>Edit</button>
            <Action to={`/rides/${ride._id}`} method="DELETE" className={s.danger}
              confirm={ride.coming.length ? 'People have asked for seats. Stop offering this ride? Their seats stay booked.' : undefined}>Stop offering</Action>
          </div>
        )}
      </div>
    </li>
  )
}

function EditRide({ ride, onDone }) {
  const send = useSend()
  const [repeats, setRepeats] = useState(!ride.date)
  const [date, setDate] = useState(ride.date ?? today())
  const [price, setPrice] = useState(ride.pricePerKm)
  const save = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const change = { time: form.get('time'), seats: form.get('seats'), pricePerKm: price, ...(repeats ? { days: form.getAll('days').map(Number) } : { date }) }
    send.mutate([`/rides/${ride._id}`, change, 'PATCH'], { onSuccess: onDone })
  }
  return (
    <form className={s.form} onSubmit={save} aria-label="Change this ride">
      <fieldset className={s.choice}>
        <legend>How often</legend>
        <label><input type="radio" checked={!repeats} onChange={() => setRepeats(false)} />Once</label>
        <label><input type="radio" checked={repeats} onChange={() => setRepeats(true)} />Every week</label>
      </fieldset>
      {repeats ? (
        <fieldset className={s.choice}>
          <legend>Days</legend>
          {SHORT_DAYS.map((day, i) => <label key={day}><input type="checkbox" name="days" value={i} defaultChecked={ride.date ? i > 0 && i < 6 : ride.days.includes(i)} />{day}</label>)}
        </fieldset>
      ) : <label>Date<input type="date" min={today()} value={date} onChange={(event) => setDate(event.target.value)} required /></label>}
      <TimeField label="Leaving at" name="time" defaultValue={ride.time} date={repeats ? undefined : date} />
      <Seats value={ride.seats} />
      <label>Price: {price ? `₹${price} per km` : 'free'}
        <input type="range" min={0} max={3} step={0.5} value={price} onChange={(event) => setPrice(Number(event.target.value))} />
      </label>
      <p className={s.hint}>The route stays the same, because riders asked for a seat on it. To change it, stop offering this ride and offer a new one. People already coming keep the price they were given, and they’re told if the time changes.</p>
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      <div className={s.actions}>
        <Button busy={send.isPending}>Save changes</Button>
        <button type="button" className={s.plain} onClick={onDone}>Keep it as it is</button>
      </div>
    </form>
  )
}

function Trip({ trip, where }) {
  const other = (trip.isRider ? trip.driver : trip.rider) ?? { name: 'Deleted account' }
  const [pin, setPin] = useState('')
  const step = (action, label, props) => <Action key={action} to={`/bookings/${trip._id}/${action}`} {...props}>{label}</Action>
  const at = Object.keys(STEPS).indexOf(trip.status)
  const going = ['accepted', 'riding'].includes(trip.status)

  return (
    <li>
      <Face person={other} size={50} />
      <div>
        <h3>{trip.isRider ? <>Ride with <Name person={other} /></> : <><Name person={other} /> is riding with you</>} <Sample person={other} /></h3>
        <p>{formatDay(trip.date)} at {formatTime(trip.time)}, {trip.from.name} to {trip.to.name}</p>
        {trip.stops?.length > 0 && <p>Stops on the way: {trip.stops.map((stop) => stop.name).join('; ')}</p>}
        {other.role && <p>{formatWork(other)} <small>(not verified)</small></p>}
      </div>
      <b>{formatFare(trip.fare)}</b>
      <div className={s.wide}>
        {at < 0 ? <p>{trip.status === 'declined' ? 'Request declined' : 'Cancelled'}</p> : (
          <ol className={s.steps} style={{ '--done': at / 3 }}>
            {Object.entries(STEPS).map(([key, label], i) => <li key={key} aria-current={i === at ? 'step' : undefined} data-done={i <= at}>{label}</li>)}
          </ol>
        )}
        {isLive(trip) && <TripMap trip={trip} other={other} where={where} />}
        {trip.isRider && trip.status === 'accepted' && <p>Tell {other.name} this PIN when you get in: <strong className={s.plate}>{trip.pin}</strong></p>}
        <div className={s.actions}>
          {!trip.isRider && trip.status === 'requested' && [step('accept', 'Accept'), step('decline', 'Decline', { className: s.plain })]}
          {!trip.isRider && trip.status === 'accepted' && (
            <>
              <label className={s.pin}>Rider’s PIN<input inputMode="numeric" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value)} /></label>
              {step('start', 'Start trip', { body: { pin } })}
            </>
          )}
          {!trip.isRider && trip.status === 'riding' && step('complete', 'Finish trip')}
          {trip.active && other._id && <Link className={`${s.button} ${s.plain}`} to={`/chats/${other._id}`}>Chat</Link>}
          {trip.active && <CallButton person={other} />}
          {trip.riders >= 2 && ['accepted', 'riding'].includes(trip.status) && <Link className={`${s.button} ${s.plain}`} to={`/chats/group/ride.${trip.ride}.${trip.date}`}>Group chat</Link>}
          {going && <a className={`${s.button} ${s.sos}`} href="tel:112">Call 112 in an emergency</a>}
          {['requested', 'accepted'].includes(trip.status) && step('cancel', 'Cancel', { className: s.danger, confirm: 'Cancel this trip?' })}
        </div>
        {trip.fare > 0 && <Money trip={trip} other={other} step={step} />}
      </div>
    </li>
  )
}

// The shared part of the drive, from the rider's pickup to their drop.
// While a trip is running, sends where you are and collects where the others on it are.
// Positions only pass through the server. Nothing is kept once the page closes.
function useWhereabouts(riding) {
  const [mine, setMine] = useState(null)
  const [others, setOthers] = useState({})
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!riding) return
    let last, sentAt = 0
    const send = () => {
      sentAt = Date.now()
      socket.emit('where', last)
    }
    const heard = (spot) => setOthers((all) => ({ ...all, [spot.user]: spot }))
    socket.on('position', heard)
    // A phone standing still reports nothing, so the last place is sent again now and then.
    const again = setInterval(() => last && Date.now() - sentAt > 10000 && send(), 5000)
    const onSpot = ({ coords }) => {
      last = { lat: coords.latitude, lng: coords.longitude }
      setMine({ ...last, at: Date.now() })
      setProblem('')
      if (Date.now() - sentAt >= SEND_EVERY_MS) send()
    }
    const onProblem = (err) => setProblem(err.code === err.PERMISSION_DENIED
      ? 'Your browser is blocking your location, so it can’t be shown or shared. Allow it for this site.'
      : 'We can’t find your location right now. We’ll keep trying.')
    let watch
    const follow = () => {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch)
      watch = navigator.geolocation.watchPosition(onSpot, onProblem, { enableHighAccuracy: true, maximumAge: 5000 })
    }
    // Phones can stop location while the browser is in the background, so start again on return.
    const back = () => {
      if (document.hidden) return
      follow()
      if (last) send()
    }
    if (navigator.geolocation) {
      follow()
      document.addEventListener('visibilitychange', back)
    } else setProblem('This browser can’t share your location.')
    return () => {
      socket.off('position', heard)
      clearInterval(again)
      document.removeEventListener('visibilitychange', back)
      if (watch !== undefined) navigator.geolocation.clearWatch(watch)
    }
  }, [riding])
  return { mine, others, problem }
}

const ago = (ms) => ms < 15e3 ? 'just now' : ms < 60e3 ? `${Math.round(ms / 1e3)} seconds ago` : `${Math.round(ms / 60e3)} min ago`

function TripMap({ trip, other, where }) {
  const { data: me } = useMe()
  const points = [trip.from, ...(trip.stops ?? []), trip.to]
  const route = useGet(routeOf(points), { staleTime: 'static' })
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(tick)
  }, [])
  // Before pickup only the driver sees the rider. Once the trip starts, both see each other.
  const seesThem = trip.status === 'riding' || !trip.isRider
  const theirs = seesThem && where.others[other._id]
  const people = [
    where.mine && { id: 'me', name: me.name, ...where.mine, mine: true },
    theirs && { id: other._id, name: other.name, ...theirs, old: now - theirs.at > 60e3 },
  ].filter(Boolean)
  const hint = trip.status === 'riding' ? `${other.name} sees where you are until the trip ends. Keep this page open with the screen on.`
    : trip.isRider ? `${other.name} sees where you are so they can pick you up. Keep this page open with the screen on.`
    : `${other.name} can’t see where you are until you start the trip.`
  return (
    <>
      <Suspense fallback={<div className={s.map} />}>
        <RouteMap from={trip.from} stops={trip.stops} to={trip.to} route={route.data?.coordinates} people={people} />
      </Suspense>
      {seesThem && (
        <p className={s.live} role="status">
          {theirs ? <><i data-old={now - theirs.at > 60e3} />{other.name}’s location updated {ago(Math.max(0, now - theirs.at))}</>
            : other.isDemo ? `${other.name} is a sample person, so there’s no live location.`
            : `Waiting for ${other.name}’s location. They need this page open on their phone.`}
        </p>
      )}
      {where.problem ? <p className={s.error} role="alert">{where.problem}</p> : <p className={s.hint}>{hint}</p>}
    </>
  )
}

function Money({ trip, other, step }) {
  const { payment, refund, isRider, fare } = trip
  const going = ['accepted', 'riding', 'completed'].includes(trip.status)
  const plain = { className: s.plain }

  if (refund === 'asked') {
    return isRider ? <div className={s.money}><p>You asked {other.name} for a ₹{fare} refund.</p>{step('dispute', 'Ask an admin to check', plain)}</div>
      : <div className={s.money}><p>{other.name} asked for a ₹{fare} refund.</p><Pay to={other} amount={fare} />{step('sendRefund', 'I’ve sent it')}{step('dispute', 'Ask an admin to check', plain)}</div>
  }
  if (refund === 'sent') {
    return isRider ? <div className={s.money}><p>{other.name} says they sent your ₹{fare} refund.</p>{step('gotRefund', 'I got it')}{step('dispute', 'I didn’t get it', plain)}</div>
      : <p className={s.money}>Waiting for {other.name} to confirm the ₹{fare} refund.</p>
  }
  if (refund === 'disputed') return <p className={s.money}>An admin is checking this ₹{fare} refund.</p>
  if (refund === 'done') return <p className={s.money}>₹{fare} refunded</p>
  if (refund === 'settled') return <p className={s.money}>An admin settled this refund.</p>

  if (payment === 'due' && going) {
    return isRider ? <div className={s.money}><Pay to={other} amount={fare} />{step('paid', 'I’ve paid')}</div>
      : <p className={s.money}>{other.name} hasn’t paid the ₹{fare} yet.</p>
  }
  if (payment === 'marked' && !isRider) {
    return <div className={s.money}><p>{other.name} says they paid ₹{fare}. Check your UPI app.</p>{step('received', 'I got it')}{step('notReceived', 'I didn’t get it', plain)}</div>
  }
  if (payment === 'marked' || payment === 'confirmed') {
    return (
      <div className={s.money}>
        <p>{payment === 'marked' ? `Waiting for ${other.name} to confirm your ₹${fare}.` : isRider ? `You paid ₹${fare}.` : `You received ₹${fare}.`}</p>
        {isRider && step('askRefund', 'Ask for a refund', plain)}
      </div>
    )
  }
  return null
}
