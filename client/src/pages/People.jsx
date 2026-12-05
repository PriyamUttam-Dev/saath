import { useDeferredValue, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { CallButton } from '../Call.jsx'
import Face from '../Face.jsx'
import { formatWork, splitList } from '../format.js'
import { Action, asLink, Bones, Button, Icon, INTENTS, Name, Safety, Sample, Tags } from '../parts.jsx'
import s from '../app.module.css'
import p from './People.module.css'

const TABS = { nearby: 'Nearby', work: 'Same workplace', referrals: 'Referrals' }
const LEADS = {
  nearby: 'People working within 5 km of you.',
  work: 'People at your workplace or office campus.',
  referrals: 'People who are open to giving referrals, closest first. Ask up to 5 a week.',
  other: 'People working further away.',
}

// Network: people around your workplace, and referrals.
export default function People() {
  const { data: me } = useMe()
  const [link, setLink] = useSearchParams()
  const tab = ['work', 'referrals', 'other'].includes(link.get('tab')) ? link.get('tab') : 'nearby'
  const [text, setText] = useState(link.get('q') ?? '')
  const q = useDeferredValue(text.trim())
  const [job, setJob] = useState((me.workStatus === 'looking' ? me.targetRoles : me.role) ?? '')
  const role = useDeferredValue(job.trim())
  const people = useGet(`/people?${new URLSearchParams({ tab, q, role })}`)
  const show = (next) => setLink(next === 'nearby' ? {} : { tab: next }, { replace: true })

  return (
    <div className={p.page}>
      <h1>Network</h1>
      <p className={s.lead}>{LEADS[tab]}</p>
      <div className={s.tabs} style={{ marginTop: 16 }}>
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key || (key === 'nearby' && tab === 'other')} onClick={() => show(key)}>{label}</button>
        ))}
      </div>
      {!me.intents?.length && (
        <Link to="/profile#here-for" className={p.nudge}>
          <span><strong>What are you here for?</strong> Tell people, so the right ones find you.</span><Icon name="next" />
        </Link>
      )}
      {tab === 'referrals' && <Requests />}
      <details className={s.more} open={Boolean(link.get('q')) || undefined}>
        <summary>Search and filter</summary>
        <div className={s.form}>
          <label>Search<input type="search" value={text} maxLength={60} placeholder="Name, company, job or skill" onChange={(event) => setText(event.target.value)} /></label>
          <label>Job role to show first<input type="search" value={job} maxLength={120} placeholder="Such as designer or recruiter" onChange={(event) => setJob(event.target.value)} /></label>
          {tab !== 'referrals' && (
            <button type="button" className={s.plain} onClick={() => show(tab === 'other' ? 'nearby' : 'other')}>
              {tab === 'other' ? 'Back to people nearby' : 'See people further than 5 km away'}
            </button>
          )}
        </div>
      </details>
      {tab === 'referrals' && <h2 className={p.heading}>Open to giving referrals</h2>}
      {people.error && <p className={s.error} role="alert">{people.error.message}</p>}
      {people.isPending && <Bones />}
      {people.data?.length === 0 && (
        <div className={s.empty}>
          <p>{q ? `No one matches “${q}” here.` : tab === 'referrals' ? 'No one has said they’re open to referrals yet.' : 'No one here yet.'}</p>
          {tab === 'nearby' && <div className={s.actions}><button type="button" className={s.plain} onClick={() => show('other')}>See people further away</button></div>}
        </div>
      )}
      <ul className={p.cards}>
        {people.data?.map((person, i) => <Card key={person._id} person={person} i={i} />)}
      </ul>
    </div>
  )
}

function Card({ person, i }) {
  const navigate = useNavigate()
  const connect = `/people/${person._id}/connect`
  return (
    <li className={p.card} style={{ '--i': Math.min(i, 8) }}>
      <Link to={`/people/${person._id}`} className={p.who}>
        <Face person={person} size={56} />
        <span>
          <strong>{person.name} <Sample person={person} /></strong>
          <span>{formatWork(person)}</span>
          <small>{person.hub}</small>
        </span>
      </Link>
      {person.intents?.length > 0 && <p className={p.here}>{person.intents.map((intent) => INTENTS[intent]).filter(Boolean).join(' · ')}</p>}
      {person.skills && <Tags items={splitList(person.skills).slice(0, 4)} />}
      <div className={p.act}>
        <Link className={`${s.button} ${s.plain}`} to={`/people/${person._id}`}>View profile</Link>
        {person.connection === 'connected' && <Link className={s.button} to={`/chats/${person._id}`}>Chat</Link>}
        {person.connection === 'none' && <Action to={connect}>Connect</Action>}
        {person.connection === 'sent' && <span className={p.sent}>Request sent</span>}
        {person.connection === 'received' && <Action to={connect} onDone={() => navigate(`/chats/${person._id}`)}>Accept</Action>}
      </div>
    </li>
  )
}

const STATUS = { sent: 'Waiting for a reply', accepted: 'Accepted', declined: 'Declined', referred: 'Referred' }

// Referral requests you sent, and ones people sent you.
function Requests() {
  const referrals = useGet('/referrals')
  const received = referrals.data?.filter((item) => item.received) ?? []
  const sent = referrals.data?.filter((item) => !item.received) ?? []
  if (referrals.error) return <p className={s.error} role="alert">{referrals.error.message}</p>
  if (!referrals.data) return <Bones />
  return (
    <>
      {received.length > 0 && (
        <section className={p.requests}>
          <h2>People asking you</h2>
          <ul className={s.list}>
            {received.map(({ _id, from, role, note, status }) => (
              <li key={_id}>
                <Face person={from} size={50} />
                <div className={s.span}>
                  <h3><Name person={from} /> wants a referral for {role} <Sample person={from} /></h3>
                  <p>{[formatWork(from), from.experience > 0 && `${from.experience} years of experience`, from.skills].filter(Boolean).join(', ')}</p>
                  {note && <p>{note}</p>}
                  <p className={s.status} data-status={status}>{STATUS[status]}</p>
                  <div className={s.actions}>
                    {from.resume && status !== 'declined' && <a className={`${s.button} ${s.plain}`} href={`/api/resumes/${from._id}`}>Open resume</a>}
                    {status === 'sent' && <Action to={`/referrals/${_id}/accepted`}>Accept</Action>}
                    {status === 'accepted' && <Action to={`/referrals/${_id}/referred`}>I’ve referred them</Action>}
                    {['sent', 'accepted'].includes(status) && <Action to={`/referrals/${_id}/declined`} className={s.plain}>Decline</Action>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={p.requests}>
        <h2>You asked</h2>
        {sent.length === 0 ? <p className={s.empty}>You haven’t asked anyone yet. Open someone’s profile and choose Ask for a referral. They can open your resume, which you add in <Link to="/profile#resume">Profile</Link>.</p> : (
          <ul className={s.list}>
            {sent.map(({ _id, to, role, status }) => (
              <li key={_id}>
                <Face person={to} size={50} />
                <div>
                  <h3>{role} <Sample person={to} /></h3>
                  <p><Name person={to} />, {formatWork(to)}</p>
                  <p className={s.status} data-status={status}>{STATUS[status]}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

// Everything someone shares, opened by tapping their name anywhere in Saath.
export function PersonPage() {
  const { id } = useParams()
  const { data: me } = useMe()
  const navigate = useNavigate()
  const person = useGet(`/people/${id}`)
  if (person.error) return <div className={s.narrow}><p className={s.error} role="alert">{person.error.message}</p><Link to="/people">Find people</Link></div>
  if (!person.data) return <div className={p.page}><Bones /></div>
  return (
    <div className={p.page}>
      <button type="button" className={s.icon} aria-label="Back" onClick={() => navigate(-1)}><Icon name="back" /></button>
      <Profile me={me} person={person.data} />
    </div>
  )
}

function Profile({ me, person }) {
  const navigate = useNavigate()
  const mine = splitList(`${me.skills ?? ''},${me.interests ?? ''}`).map((item) => item.toLowerCase())
  const shared = splitList(`${person.skills ?? ''},${person.interests ?? ''}`).filter((item) => mine.includes(item.toLowerCase()))
  const connect = `/people/${person._id}/connect`
  const links = (person.links ?? []).map(asLink).filter(Boolean)
  const stops = [
    ['Here for', person.intents?.length > 0 && <Tags items={person.intents.map((intent) => INTENTS[intent]).filter(Boolean)} />],
    ['Ask me about', person.askMe && <p className={p.ask}>{person.askMe}</p>],
    ['About', person.about && <p>{person.about}</p>],
    ['Looking for', person.targetRoles && <p>{person.targetRoles}</p>],
    ['Experience', person.experience > 0 && <p>{person.experience} {person.experience === 1 ? 'year' : 'years'}</p>],
    ['Skills', person.skills && <Tags items={splitList(person.skills)} shared={shared} />],
    ['What I like', person.interests && <Tags items={splitList(person.interests)} shared={shared} />],
    ['Find me on', links.length > 0 && (
      <ul className={p.links}>{links.map(({ app, url }) => (
        <li key={url}><a href={url} target="_blank" rel="noopener noreferrer"><strong>{app}</strong><span>{url.replace(/^https:\/\/(www\.)?/, '')}</span><Icon name="out" /></a></li>
      ))}</ul>
    )],
    ['Resume', person.resume && <a className={`${s.button} ${s.plain}`} href={`/api/resumes/${person._id}`}>Open resume</a>],
  ].filter(([, content]) => content)

  return (
    <article className={p.person}>
      <div className={p.top}>
        <Face person={person} size="100%" className={p.photo} />
        <h2>{person.name} <Sample person={person} /></h2>
        <p>{formatWork(person)} <small>(not verified)</small></p>
        <p><small>{person.hub}</small></p>
        {person.connection === 'received' && <p className={p.both}>{person.name} wants to connect with you</p>}
        {shared.length > 0 && <p className={p.both}>You have {shared.join(' and ')} in common</p>}
        <div className={p.choose}>
          {(person.canChat ?? person.connection === 'connected') && <Link className={s.button} to={`/chats/${person._id}`}>Chat</Link>}
          {person.canChat && <CallButton person={person} />}
          {person.connection === 'sent' && <p>Request sent</p>}
          {person.connection === 'none' && <Action to={connect}>Connect</Action>}
          {person.connection === 'received' && <Action to={connect} onDone={() => navigate(`/chats/${person._id}`)}>Accept request</Action>}
        </div>
        {person.workStatus === 'working' && <AskReferral person={person} />}
      </div>
      <div>
        {stops.length ? <ol className={p.stops}>{stops.map(([title, content], i) => <li key={title} style={{ '--i': i }}><h3>{title}</h3>{content}</li>)}</ol>
          : <p className={s.empty}>{person.name} hasn’t added more about themselves yet.</p>}
        <Safety person={person} />
      </div>
    </article>
  )
}

function AskReferral({ person }) {
  const send = useSend()
  const [open, setOpen] = useState(false)
  const asked = person.asked
  if (asked && ['sent', 'accepted', 'referred'].includes(asked.status)) {
    return <p className={p.asked}>You asked for a referral for {asked.role}. {STATUS[asked.status]}. <Link to="/people?tab=referrals">See your requests</Link></p>
  }
  const submit = (event) => {
    event.preventDefault()
    send.mutate(['/referrals', { to: person._id, ...Object.fromEntries(new FormData(event.currentTarget)) }])
  }
  if (!open) return <button type="button" className={`${s.plain} ${p.refer}`} onClick={() => setOpen(true)}>Ask for a referral</button>
  return send.isSuccess ? <p className={s.said} role="status">Sent. <Link to="/people?tab=referrals">See your requests</Link></p> : (
    <form className={`${s.form} ${p.referral}`} onSubmit={submit}>
      <label>Job you want<input name="role" required minLength={2} maxLength={100} autoFocus /></label>
      <label>Note (optional)<textarea name="note" maxLength={500} rows={3} /></label>
      <p className={s.hint}>{person.name} will be able to open your resume.</p>
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      <div className={s.actions}>
        <Button busy={send.isPending}>Send request</Button>
        <button type="button" className={s.plain} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  )
}
