import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatFare, formatTime, formatWalk, formatWork, today } from '../format.js'
import { Action, Bones, Button, Icon, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import PlaceField from '../PlaceField.jsx'
import TimeField from '../TimeField.jsx'
import { ShareCab } from './Cabs.jsx'
import Trips from './Trips.jsx'
import s from '../app.module.css'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MAX_STOPS = 3

const MODES = { find: Find, cab: ShareCab, offer: Offer }

export const routeOf = (points) => `/places/route?points=${points.map(({ lng, lat }) => `${lng},${lat}`).join(';')}`

// Rides: find one (a seat in a car or a shared cab), offer your car, or see your trips.
export default function Rides({ tab }) {
  // Home can open this with the places and date filled in.
  const { state } = useLocation()
  const navigate = useNavigate()
  const [mode, setMode] = useState(MODES[state?.mode] ? state.mode : 'find')
  const Form = MODES[mode]
  const open = (next) => (tab === 'trips' ? navigate('/rides', { state: { mode: next } }) : setMode(next))
  const tabs = [['find', 'Find a ride', mode !== 'offer'], ['offer', 'Offer a seat', mode === 'offer'], ['trips', 'Your trips']]
  const [from, setFrom] = useState(state?.from ?? null)
  const [to, setTo] = useState(state?.to ?? null)
  // Each stop keeps its own id, so removing one in the middle doesn't mix up the others.
  const [stops, setStops] = useState([])
  const canStop = mode !== 'cab'
  const chosen = canStop ? stops.map((stop) => stop.place).filter(Boolean) : []
  const points = from && to && [from, ...chosen, to]
  const route = useGet(points && routeOf(points), { enabled: Boolean(points), staleTime: 'static' })
  const setStop = (id, place) => setStops(stops.map((stop) => (stop.id === id ? { ...stop, place } : stop)))

  return (
    <div className={s.narrow}>
      <h1>Rides</h1>
      <div className={s.tabs} style={{ marginTop: 16 }}>
        {tabs.map(([key, label, on]) => (
          <button key={key} type="button" aria-pressed={key === 'trips' ? tab === 'trips' : tab !== 'trips' && on}
            onClick={() => (key === 'trips' ? navigate('/rides/trips') : open(key))}>{label}</button>
        ))}
      </div>
      {tab === 'trips' ? <Trips /> : <>
      {mode !== 'offer' && (
        <div className={`${s.choice} ${s.kind}`} role="group" aria-label="How you want to go">
          <button type="button" aria-pressed={mode === 'find'} onClick={() => setMode('find')}>A seat in someone’s car</button>
          <button type="button" aria-pressed={mode === 'cab'} onClick={() => setMode('cab')}>Share a cab</button>
        </div>
      )}
      <div className={s.form}>
        <ol className={s.ends}>
          <li><PlaceField label="Pickup" place={from} onPick={setFrom} autoFocus={!from} /></li>
          {canStop && stops.map((stop, i) => (
            <li key={stop.id} data-stop className={s.stop}>
              <PlaceField label={`Stop ${i + 1}`} place={stop.place} onPick={(place) => setStop(stop.id, place)} autoFocus={!stop.place} />
              <button type="button" className={s.icon} aria-label={`Remove stop ${i + 1}`} onClick={() => setStops(stops.filter((one) => one.id !== stop.id))}><Icon name="close" /></button>
            </li>
          ))}
          <li><PlaceField label="Drop" place={to} onPick={setTo} /></li>
        </ol>
        {canStop && stops.length < MAX_STOPS && (
          <button type="button" className={s.add} onClick={() => setStops([...stops, { id: crypto.randomUUID(), place: null }])}>
            <Icon name="plus" />Add a stop
          </button>
        )}
        {route.error && <p className={s.error} role="alert">{route.error.message}</p>}
        {route.data && <p className={s.route}>{route.data.km} km, about {route.data.minutes} minutes without traffic</p>}
      </div>
      <Form from={from} stops={chosen} to={to} km={route.data?.km} date={state?.date} />
      </>}
    </div>
  )
}

const SORTS = {
  time: ['Earliest', (a, b) => a.time.localeCompare(b.time)],
  fare: ['Cheapest', (a, b) => a.match.fare - b.match.fare],
  walk: ['Less walking', (a, b) => a.match.walk - b.match.walk],
}

function Find({ from, stops, to, date: wanted }) {
  const [date, setDate] = useState(wanted ?? today())
  const [sort, setSort] = useState('time')
  const [open, setOpen] = useState(null)
  const search = { from, stops, to, date }
  const rides = useQuery({ queryKey: ['/rides/search', search], enabled: Boolean(from && to && date) })
  const trips = useGet('/bookings')
  const asked = (ride) => trips.data?.some((trip) => trip.isRider && trip.active && trip.ride === ride._id && trip.date === date)
  const list = rides.data?.toSorted(SORTS[sort][1])
  const chosen = open ?? list?.[0]?._id

  return (
    <>
      <div className={s.form}>
        <label>Date<input type="date" min={today()} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      </div>
      {!from || !to ? <p className={s.empty}>Choose where you’re going to see rides.</p> : (
        <div aria-live="polite">
          {rides.isLoading && <Bones />}
          {rides.error && <p className={s.error}>{rides.error.message}</p>}
          {rides.data?.length === 0 && <p className={s.empty}>No one is driving this way on that date. Try another day, a nearby stop, or share a cab.</p>}
          {list?.length > 1 && (
            <div className={s.tabs} style={{ marginTop: 18 }}>
              {Object.entries(SORTS).map(([key, [label]]) => (
                <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}>{label}</button>
              ))}
            </div>
          )}
          <ul className={s.ways}>
            {list?.map((ride, i) => (
              <li key={ride._id} style={{ '--i': i }}>
                <button type="button" aria-expanded={ride._id === chosen} onClick={() => setOpen(ride._id)}>
                  <strong>{formatTime(ride.time)}</strong>
                  <span><strong>{ride.driver.name}’s car</strong><span>{formatWalk(ride.match.walk)}, {ride.seats === 1 ? '1 seat' : `${ride.seats} seats`} left</span></span>
                  <b>{formatFare(ride.match.fare)}</b>
                </button>
                {ride._id === chosen && (
                  <div className={s.open}>
                    <div className={s.who}>
                      <Face person={ride.driver} size={48} />
                      <div><strong>{ride.driver.name}</strong> <Sample person={ride.driver} /><br /><small>{formatWork(ride.driver)} (not verified)</small></div>
                    </div>
                    {asked(ride) ? <Link to="/rides/trips">Asked. See your trip</Link>
                      : <Action to="/bookings" body={{ ...search, rideId: ride._id }}>Ask {ride.driver.name} for a seat</Action>}
                    <small>You pay after the ride, by UPI.</small>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

// Free seats in one tap.
export const Seats = ({ value = 1, min = 1, max = 6 }) => (
  <fieldset className={s.choice}>
    <legend>Free seats</legend>
    {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
      <label key={n}><input type="radio" name="seats" value={n} defaultChecked={n === value} required />{n}</label>
    ))}
  </fieldset>
)

function Offer({ from, stops, to, km }) {
  const { data: me } = useMe()
  const send = useSend()
  const navigate = useNavigate()
  const [repeats, setRepeats] = useState(false)
  const [date, setDate] = useState(today())
  const [price, setPrice] = useState(0)

  const submit = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const ride = {
      from, stops, to, time: form.get('time'), seats: form.get('seats'), pricePerKm: price,
      ...(repeats ? { days: form.getAll('days').map(Number) } : { date }),
    }
    send.mutate(['/rides', ride], { onSuccess: () => navigate('/rides/trips') })
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <fieldset className={s.choice}>
        <legend>How often</legend>
        <label><input type="radio" name="repeats" checked={!repeats} onChange={() => setRepeats(false)} />Once</label>
        <label><input type="radio" name="repeats" checked={repeats} onChange={() => setRepeats(true)} />Every week</label>
      </fieldset>
      {repeats ? (
        <fieldset className={s.choice}>
          <legend>Days</legend>
          {DAYS.map((day, i) => <label key={day}><input type="checkbox" name="days" value={i} defaultChecked={i > 0 && i < 6} />{day}</label>)}
        </fieldset>
      ) : <label>Date<input type="date" min={today()} value={date} onChange={(event) => setDate(event.target.value)} required /></label>}
      <TimeField label="Leaving at" name="time" date={repeats ? undefined : date} />
      <Seats />
      <label>Price: {price ? `₹${price} per km` : 'free'}{km && price > 0 ? `, up to ₹${Math.round(km * price)} a seat` : ''}
        <input type="range" min={0} max={3} step={0.5} value={price} onChange={(event) => setPrice(Number(event.target.value))} />
      </label>
      {price > 0 && !me.upiId && <p>Add your UPI ID to <Link to="/profile">your profile</Link> so riders can pay you.</p>}
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      <Button busy={send.isPending} disabled={!from || !to}>{from && to ? 'Offer this ride' : 'Choose both places first'}</Button>
    </form>
  )
}
