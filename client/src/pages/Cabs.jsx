import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatDay, formatTime, today } from '../format.js'
import { Action, Bones, Button, Pay, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import s from '../app.module.css'

const vehicle = (seats) => (seats < 4 ? 'Auto' : seats === 4 ? 'Cab' : 'XL cab')

// Opens Uber with the stops filled in. Uber takes a pickup and 5 more stops, so a 6th pickup is left out.
function uberTrip({ members, to }) {
  const spot = ({ name, lat, lng }) => JSON.stringify({ latitude: lat, longitude: lng, addressLine1: name })
  const pickups = [...new Set(members.map((member) => spot(member.from)))].slice(0, 5)
  const stops = [...pickups.slice(1), spot(to)].map((stop, i) => [`drop[${i}]`, stop])
  const query = new URLSearchParams([['pickup', pickups[0]], ...stops]).toString().replaceAll('+', '%20')
  return { link: `https://m.uber.com/looking?${query}`, leftOut: members.find((member) => !pickups.includes(spot(member.from))) }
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
    send.mutate(['/cabs', { ...search, ...Object.fromEntries(new FormData(event.currentTarget)) }], { onSuccess: () => navigate('/trips') })
  }

  return (
    <>
      <div className={s.form}>
        <p className={s.lead}>No car? Share an auto or cab with people going to the same place. One of you books it on Uber or Rapido, and everyone splits the fare.</p>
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
                    <h3>{cab.host.name} <Sample person={cab.host} /></h3>
                    <p>{vehicle(cab.seats)} to {cab.to.name}</p>
                    <p>{cab.joined} of {cab.seats} people so far</p>
                  </div>
                  <div className={s.actions}>
                    <Action to={`/cabs/${cab._id}/join`} body={search} onDone={() => navigate('/trips')}>Join</Action>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <form className={s.form} onSubmit={start}>
            <h2>Start a new one</h2>
            <div className={s.pair}>
              <label>Leaving at<input type="time" name="time" required /></label>
              <label>People, with you
                <select name="seats" defaultValue={3}>
                  {[2, 3, 4, 5, 6].map((seats) => <option key={seats} value={seats}>{seats} ({vehicle(seats)})</option>)}
                </select>
              </label>
            </div>
            {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
            <Button busy={send.isPending}>Find people to share with</Button>
          </form>
        </>
      )}
    </>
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
  return (
    <li>
      <strong className={s.time}>{formatTime(cab.time)}</strong>
      <div>
        <h3>{vehicle(seats)} to {cab.to.name}</h3>
        <p>{formatDay(cab.date)}, {members.length} of {seats} people</p>
      </div>
      {booked && <b>₹{cab.share} each</b>}
      <div className={s.wide}>
        {cancelled && <p>Cancelled</p>}
        <ol className={s.stops}>
          {members.map(({ user, from }) => (
            <li key={user._id}>
              <strong className={s.who}><Face person={user} size={32} />{user._id === me._id ? 'You' : user.name} <Sample person={user} /></strong>
              <span>{from.name}</span>
              {user._id !== me._id && !cancelled && (
                <span className={s.actions}>
                  <Link to={`/chats/${user._id}`}>Chat</Link>
                  {isHost && open && <Action to={`/cabs/${cab._id}/leave`} body={{ user: user._id }} className={s.plain} confirm={`Remove ${user.name}?`}>Remove</Action>}
                </span>
              )}
            </li>
          ))}
          <li><strong>{cab.to.name}</strong></li>
        </ol>
        {!cancelled && (isHost ? <Book key={booked} cab={cab} /> : booked
          ? <div className={s.money}><p>{host.name} booked <strong className={s.plate}>{cab.plate}</strong>. Check the number before you get in.</p><Pay to={host} amount={cab.share} /></div>
          : <p className={s.money}>{host.name} will book when everyone’s ready.</p>)}
        {!cancelled && (
          <div className={s.actions}>
            <a className={`${s.button} ${s.sos}`} href="tel:112">Call 112 in an emergency</a>
            {isHost ? <Action to={`/cabs/${cab._id}/cancel`} className={s.danger} confirm="Cancel this cab for everyone?">Cancel</Action>
              : open && <Action to={`/cabs/${cab._id}/leave`} className={s.danger} confirm="Leave this cab?">Leave</Action>}
          </div>
        )}
      </div>
    </li>
  )
}

function Book({ cab }) {
  const send = useSend()
  const { link, leftOut } = uberTrip(cab)
  const save = (event) => {
    event.preventDefault()
    send.mutate([`/cabs/${cab._id}/booked`, Object.fromEntries(new FormData(event.currentTarget))])
  }
  return (
    <div className={s.money}>
      {!cab.booked && (
        <>
          <p>Uber opens with the stops filled in. Rapido doesn’t allow that, so add them yourself.</p>
          {leftOut && <p>Uber allows 5 pickups. Ask {leftOut.user.name} to meet you at another stop.</p>}
          <a className={s.button} href={link} target="_blank" rel="noreferrer">Book on Uber</a>
          <a className={`${s.button} ${s.plain}`} href="https://www.rapido.bike/" target="_blank" rel="noreferrer">Open Rapido</a>
        </>
      )}
      <details className={s.more}>
        <summary>{cab.booked ? 'Change the fare or vehicle' : 'I’ve booked it'}</summary>
        <form onSubmit={save}>
          <label>Total fare (₹)<input name="fare" type="number" min={1} max={10000} defaultValue={cab.fare} required /></label>
          <label>Vehicle number<input name="plate" defaultValue={cab.plate} minLength={4} maxLength={15} placeholder="DL 01 AB 1234" required /></label>
          {!cab.booked && <p>This splits the fare and stops new people joining.</p>}
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <Button busy={send.isPending}>Save</Button>
        </form>
      </details>
    </div>
  )
}
