import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatDay, formatTime, today } from '../format.js'
import { Action, Bones, Button, Pay, Name, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import PlaceField from '../PlaceField.jsx'
import TimeField from '../TimeField.jsx'
import s from '../app.module.css'

const vehicle = (seats) => (seats < 4 ? 'Auto' : seats === 4 ? 'Cab' : 'XL cab')

// Opens Uber with the stops filled in. With a meeting point, that's the one pickup.
// Uber takes a pickup and 5 more stops, so a 6th pickup is left out.
function uberTrip({ members, to, meet }) {
  const spot = ({ name, lat, lng }) => JSON.stringify({ latitude: lat, longitude: lng, addressLine1: name })
  const pickups = meet ? [spot(meet)] : [...new Set(members.map((member) => spot(member.from)))].slice(0, 5)
  const drops = [...new Set([...members.filter((member) => member.to).map((member) => spot(member.to)), spot(to)])]
  const stops = [...pickups.slice(1), ...drops].slice(0, 5).map((stop, i) => [`drop[${i}]`, stop])
  const query = new URLSearchParams([['pickup', pickups[0]], ...stops]).toString().replaceAll('+', '%20')
  return { link: `https://m.uber.com/looking?${query}`, leftOut: !meet && members.find((member) => !pickups.includes(spot(member.from))) }
}

// On the Rides page: find people going to the same place, or start a new group.
export function ShareCab({ from, to, date: wanted }) {
  const [date, setDate] = useState(wanted ?? today())
  const navigate = useNavigate()
  const send = useSend()
  const search = { from, to, date }
  const cabs = useQuery({ queryKey: ['/cabs/search', search], enabled: Boolean(from && to && date) })
  const start = (event) => {
    event.preventDefault()
    send.mutate(['/cabs', { ...search, ...Object.fromEntries(new FormData(event.currentTarget)) }], { onSuccess: () => navigate('/rides/trips') })
  }

  return (
    <>
      <div className={s.form}>
        <p className={s.lead}>No car? Share an auto or cab with people going your way, even if you get off before them. Once it fills up, you agree on a pickup, compare Uber, Rapido and Ola, and split the fare.</p>
        <label>Date<input type="date" min={today()} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      </div>
      {!from || !to ? <p className={s.empty}>Choose where you’re going to see who you can share with.</p> : (
        <>
          <div aria-live="polite">
            {cabs.isLoading && <Bones />}
            {cabs.error && <p className={s.error}>{cabs.error.message}</p>}
            {cabs.data?.length === 0 && <p className={s.empty}>No one is sharing a cab this way yet. Start one below.</p>}
            <ul className={s.list}>
              {cabs.data?.map((cab) => (
                <li key={cab._id}>
                  <strong className={s.time}>{formatTime(cab.time)}</strong>
                  <div>
                    <h3><Name person={cab.host} /> <Sample person={cab.host} /></h3>
                    <p>{vehicle(cab.seats)} to {cab.to.name}</p>
                    <p>{cab.meet ? `Meets at ${cab.meet.name.split(',')[0]}` : `Starts at ${cab.from.name.split(',')[0]}`}, {cab.seats - cab.joined === 1 ? '1 seat' : `${cab.seats - cab.joined} seats`} free</p>
                  </div>
                  <div className={s.actions}>
                    <Action to={`/cabs/${cab._id}/join`} body={search} onDone={() => navigate('/rides/trips')}>Join</Action>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <form className={s.form} onSubmit={start}>
            <h2>Start a new one</h2>
            <TimeField label="Leaving at" name="time" date={date} />
            <People />
            {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
            <Button busy={send.isPending}>Find people to share with</Button>
          </form>
        </>
      )}
    </>
  )
}

// How many people share it, counting you. The size decides auto, cab or XL.
const People = ({ value = 3, min = 2 }) => (
  <fieldset className={s.choice}>
    <legend>People, with you</legend>
    {[2, 3, 4, 5, 6].filter((n) => n >= min).map((n) => (
      <label key={n}><input type="radio" name="seats" value={n} defaultChecked={n === Math.max(value, min)} required />{n} <small>&nbsp;{vehicle(n)}</small></label>
    ))}
  </fieldset>
)

// In a cab's group chat: where things stand, and a way to the full plan.
export function CabSummary({ id }) {
  const cab = useGet('/cabs').data?.find((one) => one._id === id)
  if (!cab || cab.cancelled) return null
  const best = cab.quotes?.toSorted((a, b) => a.fare - b.fare)[0]
  const free = cab.seats - cab.members.length
  return (
    <Link to="/rides/trips" className={s.summary}>
      <span>{cab.booked ? `Booked, ${cab.plate}. ₹${cab.share} each.` : free > 0 ? `${free === 1 ? '1 seat' : `${free} seats`} free.` : 'Full.'}</span>
      {!cab.booked && <span>{cab.meet ? `Pickup: ${cab.meet.name.split(',')[0]}.` : 'No pickup chosen yet.'}</span>}
      {!cab.booked && best && <span>Cheapest: {best.app} ₹{best.fare}, ₹{Math.ceil(best.fare / cab.members.length)} each.</span>}
      <strong>Plan and book</strong>
    </Link>
  )
}

// On the Trips page.
export function MyCabs() {
  const cabs = useGet('/cabs')
  if (cabs.error) return <p className={s.error} role="alert">{cabs.error.message}</p>
  return cabs.data?.length > 0 && (
    <section>
      <h2>Shared cabs</h2>
      <ul className={s.list}>{cabs.data.map((cab) => <SharedCab key={cab._id} cab={cab} />)}</ul>
    </section>
  )
}

function SharedCab({ cab }) {
  const { data: me } = useMe()
  const { host, isHost, members, seats, booked, cancelled } = cab
  const open = !booked && !cancelled
  const full = members.length >= seats
  const [editing, setEditing] = useState(false)
  const best = cab.quotes?.toSorted((a, b) => a.fare - b.fare)[0]
  // Each step is a stop on the route: the pink fills in as the group gets ready.
  const done = [full || booked, Boolean(cab.meet) || booked, Boolean(best) || booked, booked]
  return (
    <li id={`cab-${cab._id}`}>
      <strong className={s.time}>{formatTime(cab.time)}</strong>
      <div>
        <h3>{vehicle(seats)} to {cab.to.name}</h3>
        <p>{formatDay(cab.date)}, {members.length} of {seats} people</p>
      </div>
      {booked && <b>₹{cab.share} each</b>}
      <div className={s.wide}>
        {cancelled && <p>Cancelled</p>}
        <ol className={s.stops}>
          {members.map(({ user, from, to }) => (
            <li key={user._id}>
              <strong className={s.who}><Face person={user} size={32} />{user._id === me._id ? 'You' : <Name person={user} />} <Sample person={user} /></strong>
              <span>{cab.meet ? `Meets at ${cab.meet.name.split(',')[0]}` : `From ${from.name.split(',')[0]}`}{to && to.name !== cab.to.name ? `, gets off at ${to.name.split(',')[0]}` : ''}</span>
              {isHost && open && user._id !== me._id && (
                <span className={s.actions}>
                  <Action to={`/cabs/${cab._id}/leave`} body={{ user: user._id }} className={s.plain} confirm={`Remove ${user.name}?`}>Remove</Action>
                </span>
              )}
            </li>
          ))}
          <li><strong>{cab.to.name}</strong></li>
        </ol>
        {!cancelled && (
          <ol className={s.plan}>
            <li data-done={done[0]}>
              <h4>Fill the seats</h4>
              {booked ? <p>Closed to new people.</p> : full ? <p>Full. Everyone’s in.</p>
                : <p>{seats - members.length === 1 ? '1 seat' : `${seats - members.length} seats`} free. Anyone whose way passes yours can find and join it.</p>}
              {isHost && open && (editing ? <EditCab cab={cab} onDone={() => setEditing(false)} />
                : <button type="button" className={s.plain} onClick={() => setEditing(true)}>Change time or size</button>)}
            </li>
            <li data-done={done[1]}>
              <h4>Agree on a pickup</h4>
              <Meet cab={cab} open={open} />
            </li>
            <li data-done={done[2]}>
              <h4>Compare prices</h4>
              <Prices cab={cab} open={open} />
            </li>
            <li data-done={done[3]}>
              <h4>Book and split</h4>
              {isHost ? <Book key={booked} cab={cab} /> : booked
                ? <div className={s.money}><p>{host.name} booked <strong className={s.plate}>{cab.plate}</strong>. Check the number before you get in.</p><Pay to={host} amount={cab.share} /></div>
                : <p>{host.name} books it in the app with the best price, then everyone pays them their share by UPI.</p>}
            </li>
          </ol>
        )}
        {!cancelled && (
          <div className={s.actions}>
            {members.length >= 2 && <Link className={`${s.button} ${s.plain}`} to={`/chats/group/cab.${cab._id}`}>Group chat</Link>}
            <a className={`${s.button} ${s.sos}`} href="tel:112">Call 112 in an emergency</a>
            {isHost ? <Action to={`/cabs/${cab._id}/cancel`} className={s.danger} confirm="Cancel this cab for everyone?">Cancel</Action>
              : open && <Action to={`/cabs/${cab._id}/leave`} className={s.danger} confirm="Leave this cab?">Leave</Action>}
          </div>
        )}
      </div>
    </li>
  )
}

function EditCab({ cab, onDone }) {
  const send = useSend()
  const save = (event) => {
    event.preventDefault()
    send.mutate([`/cabs/${cab._id}`, Object.fromEntries(new FormData(event.currentTarget)), 'PATCH'], { onSuccess: onDone })
  }
  return (
    <form className={s.form} onSubmit={save} aria-label="Change this cab">
      <TimeField label="Leaving at" name="time" defaultValue={cab.time} date={cab.date} />
      <People value={cab.seats} min={cab.members.length} />
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      <div className={s.actions}>
        <Button busy={send.isPending}>Save changes</Button>
        <button type="button" className={s.plain} onClick={onDone}>Keep it as it is</button>
      </div>
    </form>
  )
}

// One place everyone walks to, so the cab stops once. Anyone in the cab can set it.
function Meet({ cab, open }) {
  const send = useSend()
  const [changing, setChanging] = useState(false)
  const pick = (meet) => meet && send.mutate([`/cabs/${cab._id}/meet`, { meet }], { onSuccess: () => setChanging(false) })
  if (cab.meet && !changing) {
    return (
      <>
        <p>Everyone meets at <strong>{cab.meet.name}</strong>.</p>
        {open && <button type="button" className={s.plain} onClick={() => setChanging(true)}>Change the pickup</button>}
      </>
    )
  }
  if (!open) return <p>Each person is picked up on the way.</p>
  return (
    <>
      <p>{cab.members.length < 2 ? 'Once someone joins, choose one place to meet.' : 'Choose one place everyone can walk to, so the cab stops once. Talk it over in the group chat.'}</p>
      {cab.members.length >= 2 && <PlaceField label="Meet at" place={null} onPick={pick} />}
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
    </>
  )
}

const APPS = {
  Uber: (cab) => uberTrip(cab).link,
  Rapido: () => 'https://www.rapido.bike/',
  Ola: () => 'https://book.olacabs.com/',
}

// Each person checks an app and shares the fare it shows. The cheapest goes first, with each person's share.
function Prices({ cab, open }) {
  const { data: me } = useMe()
  const send = useSend()
  const [app, setApp] = useState('Uber')
  const quotes = (cab.quotes ?? []).toSorted((a, b) => a.fare - b.fare)
  const people = cab.members.length
  const who = (id) => (id === me._id ? 'you' : cab.members.find((member) => member.user._id === id)?.user.name ?? 'someone who left')
  const share = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    send.mutate([`/cabs/${cab._id}/quote`, { app, fare: new FormData(form).get('fare') }], { onSuccess: () => form.reset() })
  }
  return (
    <>
      {quotes.length > 0 ? (
        <ul className={s.quotes}>
          {quotes.map((quote, i) => (
            <li key={`${quote.by}${quote.app}`} data-best={i === 0}>
              <strong>{quote.app}</strong>
              <span>₹{quote.fare}</span>
              <b>₹{Math.ceil(quote.fare / people)} each</b>
              <small>found by {who(quote.by)}</small>
            </li>
          ))}
        </ul>
      ) : <p>Open an app, check the fare for this trip, and share it here. Everyone sees what they’d each pay.</p>}
      {open && (
        <form className={s.quote} onSubmit={share}>
          <div className={s.choice} role="group" aria-label="App">
            {Object.keys(APPS).map((name) => <button key={name} type="button" aria-pressed={app === name} onClick={() => setApp(name)}>{name}</button>)}
          </div>
          <a className={`${s.button} ${s.plain}`} href={APPS[app](cab)} target="_blank" rel="noreferrer">Open {app}</a>
          <label>Fare it shows (₹)<input name="fare" type="number" inputMode="numeric" min={1} max={10000} required /></label>
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <Button busy={send.isPending}>Share the price</Button>
        </form>
      )}
    </>
  )
}

function Book({ cab }) {
  const send = useSend()
  const { leftOut } = uberTrip(cab)
  const save = (event) => {
    event.preventDefault()
    send.mutate([`/cabs/${cab._id}/booked`, Object.fromEntries(new FormData(event.currentTarget))])
  }
  return (
    <div className={s.money}>
      {!cab.booked && (
        <>
          <p>Book in the app with the best price. Uber opens with the stops filled in; Rapido and Ola need them typed.</p>
          {leftOut && <p>Uber allows 5 pickups. Set one place to meet, or ask {leftOut.user.name} to meet you at another stop.</p>}
        </>
      )}
      <details className={s.more}>
        <summary>{cab.booked ? 'Change the fare or vehicle' : 'I’ve booked it'}</summary>
        <form onSubmit={save}>
          <label>Total fare (₹)<input name="fare" type="number" inputMode="numeric" min={1} max={10000} defaultValue={cab.fare} required /></label>
          <label>Vehicle number<input name="plate" defaultValue={cab.plate} minLength={4} maxLength={15} placeholder="DL 01 AB 1234" required /></label>
          {!cab.booked && <p>This splits the fare and stops new people joining.</p>}
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <Button busy={send.isPending}>Save</Button>
        </form>
      </details>
    </div>
  )
}
