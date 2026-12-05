import { useDeferredValue, useState } from 'react'
import { useGet } from '../api.js'
import { Action, Sample } from '../parts.jsx'
import s from '../app.module.css'

const STEPS = {
  accept: 'Driver accepted', start: 'Trip started', complete: 'Trip finished', cancel: 'Trip cancelled',
  paid: 'Rider said they paid', received: 'Driver confirmed payment', notReceived: 'Driver said they weren’t paid',
  askRefund: 'Rider asked for a refund', sendRefund: 'Driver said they sent the refund', dispute: 'Sent to admin',
}
const percent = (value) => (value === null ? 'No data yet' : `${value}%`)

export default function Admin() {
  const metrics = useGet('/admin/metrics')
  const issues = useGet('/admin/issues')
  const [text, setText] = useState('')
  const q = useDeferredValue(text.trim())
  const users = useGet(`/admin/users?${new URLSearchParams({ q })}`, { placeholderData: (previous) => previous })
  const m = metrics.data
  const groups = m && {
    People: [['Active today', m.dau], ['Active in 7 days', m.wau], ['Active in 30 days', m.mau], ['New in 7 days', m.newUsers], ['Came back after 1 day', percent(m.day1)], ['Came back after 7 days', percent(m.day7)]],
    Rides: [['Offered now', m.ridesOffered], ['Seats asked for', m.requested], ['Seats confirmed', m.accepted], ['Trips finished', m.completed]],
    Money: [['Payments confirmed', `₹${m.paid}`], ['Refunds asked for', m.refunds]],
    Referrals: [['Asked for', m.asked], ['Referred', m.referred]],
  }
  const error = metrics.error ?? issues.error ?? users.error

  return (
    <div className={s.narrow}>
      <h1>Admin</h1>
      {error && <p className={s.error} role="alert">{error.message}</p>}
      <p className={s.lead}>Sample and admin accounts aren’t counted as active or new people.</p>
      <div className={s.metrics}>
        {groups && Object.entries(groups).map(([title, rows]) => (
          <table key={title}>
            <caption>{title}</caption>
            <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
          </table>
        ))}
      </div>

      <section>
        <h2>Refund disputes</h2>
        {issues.data?.disputes.length === 0 && <p className={s.empty}>None right now.</p>}
        <ul className={s.list}>
          {issues.data?.disputes.map((trip) => (
            <li key={trip._id}>
              <div className={s.wide}>
                <h3>₹{trip.fare} on {trip.date}</h3>
                <p>Rider: {trip.rider?.name ?? 'Deleted account'}, {trip.rider?.phone}, {trip.rider?.email}. Driver: {trip.driver?.name ?? 'Deleted account'}, {trip.driver?.phone}, {trip.driver?.email}.</p>
                <ol>{trip.history.map((step) => <li key={step.at}>{new Date(step.at).toLocaleString('en-IN')}: {STEPS[step.action] ?? step.action}</li>)}</ol>
                <Action to={`/admin/disputes/${trip._id}/settle`}>Mark as settled</Action>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Reports</h2>
        {issues.data?.reports.length === 0 && <p className={s.empty}>None right now.</p>}
        <ul className={s.list}>
          {issues.data?.reports.map((report) => (
            <li key={report._id}>
              <div className={s.wide}>
                <h3>About {report.about?.name ?? 'a deleted account'}</h3>
                <p>{report.reason}</p>
                <p>Sent by {report.from?.name ?? 'a deleted account'}</p>
                <div className={s.actions}>
                  {report.about?.resume && <a href={`/api/resumes/${report.about._id}`}>Download resume</a>}
                  {report.about && !report.about.suspended && <Action to={`/admin/users/${report.about._id}/suspend`} className={s.danger}>Suspend {report.about.name}</Action>}
                  <Action to={`/admin/reports/${report._id}/close`}>Close report</Action>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Accounts</h2>
        <label>Search<input type="search" value={text} maxLength={60} placeholder="Name, email or mobile number" onChange={(event) => setText(event.target.value)} /></label>
        <ul className={s.list}>
          {users.data?.map((user) => (
            <li key={user._id}>
              <div>
                <h3>{user.name ?? 'No profile yet'} <Sample person={user} /></h3>
                <p>{[user.email, user.phone].filter(Boolean).join(', ')}{user.suspended && ', suspended'}</p>
              </div>
              <div className={s.actions}>
                {user.suspended ? <Action to={`/admin/users/${user._id}/restore`}>Restore</Action>
                  : <Action to={`/admin/users/${user._id}/suspend`} className={s.danger} confirm={`Suspend ${user.name ?? user.email}?`}>Suspend</Action>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
