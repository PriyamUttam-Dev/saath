import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatDay, formatWork } from '../format.js'
import { Bones, Button, Icon, Name, Safety, Sample } from '../parts.jsx'
import { CallButton } from '../Call.jsx'
import Face from '../Face.jsx'
import { CabSummary } from './Cabs.jsx'
import s from '../app.module.css'

export default function Chats() {
  const { id, group } = useParams()
  const chats = useGet('/chats')
  const open = id ? <Thread key={id} id={id} /> : group ? <GroupThread key={group} group={group} /> : <p className={s.empty}>Choose a chat to read it.</p>
  return (
    <div className={s.chats} data-open={Boolean(id || group)}>
      <section>
        <h1>Chats</h1>
        {chats.isPending && <Bones />}
        {chats.error && <p className={s.error} role="alert">{chats.error.message}</p>}
        {chats.data?.length === 0 && <div className={s.empty}><p>Connect with someone to start a chat.</p><div className={s.actions}><Link className={s.button} to="/people">Find people</Link></div></div>}
        <ul>
          {chats.data?.map(({ person, group: g, last, unread }) => g ? (
            <li key={g.id}>
              <Link to={`/chats/group/${g.id}`} aria-current={g.id === group ? 'page' : undefined}>
                <Faces people={g.members} />
                <strong>{g.title}</strong>
                {unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}
                <span>{last ?? `Everyone going together on ${formatDay(g.date)}`}</span>
              </Link>
            </li>
          ) : (
            <li key={person._id}>
              <Link to={`/chats/${person._id}`} aria-current={person._id === id ? 'page' : undefined}>
                <Face person={person} size={50} />
                <strong>{person.name} <Sample person={person} /></strong>
                {unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}
                <span>{last ?? 'Say hello'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {open}
    </div>
  )
}

function Thread({ id }) {
  const { data: me } = useMe()
  const chat = useGet(`/chats/${id}`)
  const send = useSend()
  const end = useRef(null)
  const messages = chat.data?.messages
  const newest = messages?.at(-1)?._id
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [newest])

  const submit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    send.mutate([`/chats/${id}`, { text: new FormData(form).get('text') }], { onSuccess: () => form.reset() })
  }

  if (chat.error) return <p className={s.error} role="alert">{chat.error.message} <Link to="/chats">Back to chats</Link></p>
  if (!chat.data) return <Bones />
  const { person } = chat.data
  return (
    <section className={s.thread}>
      <header>
        <div className={s.who}>
          <Link to="/chats" className={s.back} aria-label="All chats"><Icon name="back" /></Link>
          <Link to={`/people/${person._id}`} aria-label={`${person.name}’s profile`}><Face person={person} size={48} /></Link>
          <div>
            <h2><Name person={person} /> <Sample person={person} /></h2>
            <small>{formatWork(person)} (not verified)</small>
          </div>
          <CallButton person={person} />
        </div>
        <Safety person={person} />
      </header>
      <ol aria-live="polite">
        {messages.length === 0 && <li className={s.empty}>No messages yet. Say hello.</li>}
        {messages.map((message) => <li key={message._id} data-mine={message.from === me._id}>{message.text}</li>)}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form onSubmit={submit}>
        <input name="text" aria-label="Message" placeholder="Write a message" required maxLength={1000} autoComplete="off" />
        <Button busy={send.isPending}>Send</Button>
        {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      </form>
    </section>
  )
}

// Up to three faces overlapping, for a group.
const Faces = ({ people }) => (
  <i className={s.faces} aria-hidden="true">{people.slice(0, 3).map((person) => <Face key={person._id} person={person} size={34} />)}</i>
)

function GroupThread({ group }) {
  const { data: me } = useMe()
  const chat = useGet(`/chats/group/${group}`)
  const send = useSend()
  const end = useRef(null)
  const messages = chat.data?.messages
  const newest = messages?.at(-1)?._id
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [newest])

  const submit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    send.mutate([`/chats/group/${group}`, { text: new FormData(form).get('text') }], { onSuccess: () => form.reset() })
  }

  if (chat.error) return <p className={s.error} role="alert">{chat.error.message} <Link to="/chats">Back to chats</Link></p>
  if (!chat.data) return <Bones />
  const { title, date, cab, members } = chat.data
  const byId = new Map(members.map((person) => [person._id, person]))
  const others = members.filter((person) => person._id !== me._id)
  return (
    <section className={s.thread}>
      <header>
        <div className={s.who}>
          <Link to="/chats" className={s.back} aria-label="All chats"><Icon name="back" /></Link>
          <Faces people={others} />
          <div>
            <h2>{title}</h2>
            <small>{formatDay(date)}: {others.map((person, i) => <span key={person._id}>{i > 0 && ', '}<Name person={person} /></span>)} and you</small>
          </div>
        </div>
        {cab && <CabSummary id={cab} />}
      </header>
      <ol aria-live="polite">
        {messages.length === 0 && <li className={s.empty}>{cab ? 'No messages yet. Suggest a place to meet, or share what Uber or Rapido shows.' : 'No messages yet. Say where you’ll wait, or that you’re running late.'}</li>}
        {messages.map((message) => {
          const mine = message.from === me._id
          return (
            <li key={message._id} data-mine={mine}>
              {!mine && <small className={s.from}><Name person={byId.get(message.from) ?? { name: 'Someone who left' }} /></small>}
              {message.text}
            </li>
          )
        })}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form onSubmit={submit}>
        <input name="text" aria-label="Message" placeholder="Write to everyone" required maxLength={1000} autoComplete="off" />
        <Button busy={send.isPending}>Send</Button>
        {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      </form>
    </section>
  )
}
