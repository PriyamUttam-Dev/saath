import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api, useGet, useMe, useSend } from '../api.js'
import { formatFare, formatTime, formatWork, today } from '../format.js'
import { Action, Bones, Button, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import PlaceField from '../PlaceField.jsx'
import { ShareCab } from './Cabs.jsx'
import s from '../app.module.css'

const RouteMap = lazy(() => import('../RouteMap.jsx'))
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const MODES = {
  find: ['I need a seat', 'Find a ride', Find],
  offer: ['I’m driving', 'Offer a ride', Offer],
  cab: ['Share a cab', 'Share a cab', ShareCab],
}

export default function Rides() {
  // The Commute page can open this with the stops and date filled in.
  const { state } = useLocation()
  const [mode, setMode] = useState(MODES[state?.mode] ? state.mode : 'find')
  const [, title, Form] = MODES[mode]
  const [from, setFrom] = useState(state?.from ?? null)
  const [to, setTo] = useState(state?.to ?? null)
  const [active, setActive] = useState('from')
  const [error, setError] = useState('')
  const route = useGet(
    from && to && `/places/route?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}`,
    { enabled: Boolean(from && to), staleTime: 'static' },
  )

  const choose = (which, place) => {
    setError('')
    if (which === 'from') setFrom(place)
    else setTo(place)
    setActive(which === 'from' ? 'to' : 'from')
  }
  const chooseAt = async (which, { lat, lng }) => {
    try {
      choose(which, await api(`/places/at?lat=${lat}&lng=${lng}`))
    } catch (err) {
      setError(err.message)
    }
  }
  const useMyLocation = () => navigator.geolocation.getCurrentPosition(
    ({ coords }) => chooseAt('from', { lat: coords.latitude, lng: coords.longitude }),
    () => setError('We couldn’t get your location. Search for it or tap the map.'),
  )

  return (
    <div className={s.split}>
      <section className={s.side}>
        <h1>{title}</h1>
        <div className={s.tabs}>
          {Object.entries(MODES).map(([key, [label]]) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
          ))}
        </div>
        <div className={s.form}>
          <div className={s.ends}>
            <PlaceField label="From" place={from} onFocus={() => setActive('from')} onPick={(place) => choose('from', place)} />
            <PlaceField label="To" place={to} onFocus={() => setActive('to')} onPick={(place) => choose('to', place)} />
          </div>
          <button type="button" className={s.plain} onClick={useMyLocation}>Use my location as the pickup</button>
          {(error || route.error) && <p className={s.error} role="alert">{error || route.error.message}</p>}
          {route.data && <p className={s.lead}>{route.data.km} km, about {route.data.minutes} minutes without traffic</p>}
        </div>
        <Form from={from} to={to} km={route.data?.km} date={state?.date} />
      </section>
      <div className={s.mapBox}>
        <p>Tap the map to set your {active === 'from' ? 'pickup' : 'drop'}</p>
        <Suspense fallback={<div className={s.map} />}>
          <RouteMap from={from} to={to} route={route.data?.coordinates} onPick={(spot) => chooseAt(active, spot)} />
        </Suspense>
      </div>
    </div>
  )
}

const SORTS = {
  time: ['Earliest', (a, b) => a.time.localeCompare(b.time)],
  fare: ['Cheapest', (a, b) => a.match.fare - b.match.fare],
  walk: ['Less walking', (a, b) => a.match.walk - b.match.walk],
}

function Find({ from, to, date: wanted }) {
  const [date, setDate] = useState(wanted ?? today())
  const [sort, setSort] = useState('time')
  const [open, setOpen] = useState(null)
  const search = { from, to, date }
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
                  <span><strong>{ride.driver.name}’s car</strong><span>{ride.match.walk} m walk, {ride.seats === 1 ? '1 seat' : `${ride.seats} seats`} left</span></span>
                  <b>{formatFare(ride.match.fare)}</b>
                </button>
                {ride._id === chosen && (
                  <div className={s.open}>
                    <div className={s.who}>
                      <Face person={ride.driver} size={48} />
                      <div><strong>{ride.driver.name}</strong> <Sample person={ride.driver} /><br /><small>{formatWork(ride.driver)} (not verified)</small></div>
                    </div>
                    {asked(ride) ? <Link to="/trips">Asked. See your trip</Link>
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

function Offer({ from, to, km }) {
  const { data: me } = useMe()
  const send = useSend()
  const navigate = useNavigate()
  const [repeats, setRepeats] = useState(false)
  const [price, setPrice] = useState(0)

  const submit = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const ride = {
      from, to, time: form.get('time'), seats: form.get('seats'), pricePerKm: price,
      ...(repeats ? { days: form.getAll('days').map(Number) } : { date: form.get('date') }),
    }
    send.mutate(['/rides', ride], { onSuccess: () => navigate('/trips') })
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
      ) : <label>Date<input type="date" name="date" min={today()} defaultValue={today()} required /></label>}
      <div className={s.pair}>
        <label>Leaving at<input type="time" name="time" required /></label>
        <label>Free seats<input type="number" name="seats" min={1} max={6} defaultValue={1} required /></label>
      </div>
      <label>Price: {price ? `₹${price} per km` : 'free'}{km && price > 0 ? `, up to ₹${Math.round(km * price)} a seat` : ''}
        <input type="range" min={0} max={3} step={0.5} value={price} onChange={(event) => setPrice(Number(event.target.value))} />
      </label>
      {price > 0 && !me.upiId && <p>Add your UPI ID to <Link to="/profile">your profile</Link> so riders can pay you.</p>}
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      <Button busy={send.isPending} disabled={!from || !to}>{from && to ? 'Offer this ride' : 'Choose both places first'}</Button>
    </form>
  )
}
