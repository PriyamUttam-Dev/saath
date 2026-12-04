import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatWork } from '../format.js'
import { Action, Safety, Sample } from '../parts.jsx'
import s from '../app.module.css'

export default function People() {
  const { data: me } = useMe()
  const [tab, setTab] = useState('nearby')
  const [text, setText] = useState('')
  const q = useDeferredValue(text.trim())
  const [job, setJob] = useState((me.workStatus === 'looking' ? me.targetRoles : me.role) ?? '')
  const role = useDeferredValue(job.trim())
  const people = useGet(`/people?${new URLSearchParams({ tab, q, role })}`)

  return (
    <div className={s.narrow}>
      <h1>People</h1>
      <div className={s.tabs}>
        <button type="button" aria-pressed={tab === 'nearby'} onClick={() => setTab('nearby')}>Nearby workplaces</button>
        <button type="button" aria-pressed={tab === 'other'} onClick={() => setTab('other')}>Other workplaces</button>
      </div>
      <div className={s.form}>
        <p>{tab === 'nearby' ? 'Within 5 km of' : 'More than 5 km from'} {me.hub}. <Link to="/profile">Change</Link></p>
        <label>Search<input type="search" value={text} maxLength={60} placeholder="Name, company, job or place" onChange={(event) => setText(event.target.value)} /></label>
        <label>Job role to show first
          <input type="search" value={job} maxLength={120} placeholder="Such as designer or recruiter" onChange={(event) => setJob(event.target.value)} />
        </label>
      </div>
      {people.error && <p className={s.error} role="alert">{people.error.message}</p>}
      {people.data?.length === 0 && <p className={s.empty}>No one here yet. Try the other tab.</p>}
      <ul className={s.list}>{people.data?.map((person) => <Person key={person._id} person={person} />)}</ul>
    </div>
  )
}

function Person({ person }) {
  return (
    <li>
      <div className={s.wide}>
        <h2>{person.name} <Sample person={person} /></h2>
        <p>{formatWork(person)} <small>(not verified)</small>, {person.hub}</p>
        {person.about && <p>{person.about}</p>}
        <div className={s.actions}>
          {person.connection === 'connected' && <Link to={`/chats/${person._id}`}>Chat</Link>}
          {person.connection === 'sent' && <span>Request sent</span>}
          {person.connection === 'none' && <Action to={`/people/${person._id}/connect`}>Connect</Action>}
          {person.connection === 'received' && <Action to={`/people/${person._id}/connect`}>Accept request</Action>}
        </div>
        {person.workStatus === 'working' && <AskReferral person={person} />}
        <Safety person={person} />
      </div>
    </li>
  )
}

function AskReferral({ person }) {
  const send = useSend()
  const submit = (event) => {
    event.preventDefault()
    send.mutate(['/referrals', { to: person._id, ...Object.fromEntries(new FormData(event.currentTarget)) }])
  }
  return (
    <details className={s.more}>
      <summary>Ask for a referral</summary>
      {send.isSuccess ? <p role="status">Sent. <Link to="/referrals">See your requests</Link></p> : (
        <form onSubmit={submit}>
          <label>Job you want<input name="role" required minLength={2} maxLength={100} /></label>
          <label>Note (optional)<textarea name="note" maxLength={500} rows={3} /></label>
          <p>{person.name} will be able to open your resume.</p>
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <button disabled={send.isPending}>Send request</button>
        </form>
      )}
    </details>
  )
}
