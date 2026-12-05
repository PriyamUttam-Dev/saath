import { useDeferredValue, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { CallButton } from '../Call.jsx'
import Face from '../Face.jsx'
import { formatWork, splitList } from '../format.js'
import { Action, Bones, Button, Icon, Road, Safety, Sample, Tags } from '../parts.jsx'
import s from '../app.module.css'
import p from './People.module.css'

const TABS = { nearby: 'Nearby', work: 'At work' }

export default function People() {
  const { data: me } = useMe()
  // Notifications link straight to someone.
  const [link] = useSearchParams()
  const [tab, setTab] = useState(['work', 'other'].includes(link.get('tab')) ? link.get('tab') : 'nearby')
  const [text, setText] = useState(link.get('q') ?? '')
  const q = useDeferredValue(text.trim())
  const [job, setJob] = useState((me.workStatus === 'looking' ? me.targetRoles : me.role) ?? '')
  const role = useDeferredValue(job.trim())
  const [skipped, setSkipped] = useState([])
  const [met, setMet] = useState(null)
  const [asked, setAsked] = useState('')
  const people = useGet(`/people?${new URLSearchParams({ tab, q, role })}`)

  // People who asked first come first. A search also shows people you’ve already asked.
  const left = people.data?.filter((person) => !skipped.includes(person._id) && (q || ['none', 'received'].includes(person.connection)))
  const person = left?.find((one) => one.connection === 'received') ?? left?.[0]

  if (met) {
    return (
      <div className={p.met}>
        <div className={p.pair} aria-hidden="true"><Face person={me} size={104} /><i /><Face person={met} size={104} /></div>
        <h1>You and {met.name} are connected</h1>
        <Link className={s.button} to={`/chats/${met._id}`}>Say hello</Link>
        <button type="button" className={s.plain} onClick={() => setMet(null)}>Keep looking</button>
      </div>
    )
  }
  return (
    <div className={p.page}>
      <div className={s.top}>
        <h1>People</h1>
        <button type="button" className={s.icon} aria-label="Bring back the last person" disabled={!skipped.length} onClick={() => setSkipped(skipped.slice(0, -1))}><Icon name="undo" /></button>
      </div>
      <div className={s.tabs}>
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <details className={s.more} open={Boolean(link.get('q')) || undefined}>
        <summary>Search and filter</summary>
        <div className={s.form}>
          <label>Search<input type="search" value={text} maxLength={60} placeholder="Name, company, job or skill" onChange={(event) => setText(event.target.value)} /></label>
          <label>Job role to show first<input type="search" value={job} maxLength={120} placeholder="Such as designer or recruiter" onChange={(event) => setJob(event.target.value)} /></label>
          <button type="button" className={s.plain} aria-pressed={tab === 'other'} onClick={() => setTab(tab === 'other' ? 'nearby' : 'other')}>
            {tab === 'other' ? 'Back to people nearby' : 'See people further than 5 km away'}
          </button>
        </div>
      </details>
      {asked && <p key={asked} className={s.said} role="status">Request sent to {asked}. You can chat once they accept.</p>}
      {people.error && <p className={s.error} role="alert">{people.error.message}</p>}
      {people.isPending && <Bones />}
      {left && !person && (
        <div className={s.empty}>
          <h2>{skipped.length ? 'You’ve seen everyone here' : 'No one new here yet'}</h2>
          <p className={s.lead}>{tab === 'work' ? `People who work at ${me.hub} show up here.` : 'Try the other option, or search further away.'}</p>
          {skipped.length > 0 && <div className={s.actions}><button type="button" onClick={() => setSkipped([])}>See them again</button></div>}
        </div>
      )}
      {person && <Person key={person._id} me={me} person={person} onMet={setMet} onAsked={(name) => { setAsked(name); window.scrollTo({ top: 0 }) }} onSkip={() => { setSkipped([...skipped, person._id]); window.scrollTo({ top: 0 }) }} />}
    </div>
  )
}

// Opened by tapping someone's name anywhere in Saath.
export function PersonPage() {
  const { id } = useParams()
  const { data: me } = useMe()
  const navigate = useNavigate()
  const person = useGet(`/people/${id}`)
  if (person.error) return <div className={s.narrow}><p className={s.error} role="alert">{person.error.message}</p><Link to="/people">Find people</Link></div>
  if (!person.data) return <Bones />
  return (
    <div className={p.page}>
      <button type="button" className={s.icon} aria-label="Back" onClick={() => navigate(-1)}><Icon name="back" /></button>
      <Person me={me} person={person.data} onMet={(who) => navigate(`/chats/${who._id}`)} onAsked={() => {}} />
    </div>
  )
}

function Person({ me, person, onMet, onAsked, onSkip }) {
  const mine = splitList(`${me.skills ?? ''},${me.interests ?? ''}`).map((item) => item.toLowerCase())
  const shared = splitList(`${person.skills ?? ''},${person.interests ?? ''}`).filter((item) => mine.includes(item.toLowerCase()))
  const connect = `/people/${person._id}/connect`
  const stops = [
    ['Ask me about', person.askMe && <p className={p.ask}>{person.askMe}</p>],
    ['What I do', person.about && <p>{person.about}</p>],
    ['Skills', person.skills && <Tags items={splitList(person.skills)} shared={shared} />],
    ['What I like', person.interests && <Tags items={splitList(person.interests)} shared={shared} />],
    ['Find me on', person.links?.length > 0 && (
      <ul className={p.links}>{person.links.map((url) => (
        <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{new URL(url).hostname.replace('www.', '')}<Icon name="out" /></a></li>
      ))}</ul>
    )],
  ].filter(([, content]) => content)

  return (
    <article className={p.person}>
      <div className={p.card}>
        <Face person={person} size="100%" className={p.photo} />
        <h2>{person.name} <Sample person={person} /></h2>
        <p>{formatWork(person)} <small>(not verified)</small></p>
        <p><small>{person.hub}</small></p>
        {person.connection === 'received' && <p className={p.both}>{person.name} wants to connect with you</p>}
        {shared.length > 0 && <p className={p.both}>You have {shared.join(' and ')} in common</p>}
        <div className={p.choose}>
          {onSkip && <button type="button" className={s.plain} onClick={onSkip}>Skip</button>}
          {(person.canChat ?? person.connection === 'connected') && <Link className={s.button} to={`/chats/${person._id}`}>Chat</Link>}
          {person.canChat && <CallButton person={person} />}
          {person.connection === 'sent' && <p>Request sent</p>}
          {person.connection === 'none' && <Action to={connect} onDone={() => onAsked(person.name)}>Connect</Action>}
          {person.connection === 'received' && <Action to={connect} onDone={() => onMet(person)}>Accept request</Action>}
        </div>
      </div>
      <div>
        {stops.length ? <ol className={p.stops}>{stops.map(([title, content], i) => <li key={title} style={{ '--i': i }}><h3>{title}</h3>{content}</li>)}</ol>
          : <p className={s.empty}>{person.name} hasn’t added skills, interests or links yet.</p>}
        {person.workStatus === 'working' && <AskReferral person={person} />}
        <Safety person={person} />
      </div>
    </article>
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
      {send.isSuccess ? <p className={s.said} role="status">Sent. <Link to="/referrals">See your requests</Link></p> : (
        <form onSubmit={submit}>
          <label>Job you want<input name="role" required minLength={2} maxLength={100} /></label>
          <label>Note (optional)<textarea name="note" maxLength={500} rows={3} /></label>
          <p>{person.name} will be able to open your resume.</p>
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <Button busy={send.isPending}>Send request</Button>
        </form>
      )}
    </details>
  )
}
