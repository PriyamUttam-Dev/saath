import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatWork } from '../format.js'
import { Safety, Sample } from '../parts.jsx'
import s from '../app.module.css'

export default function Chats() {
  const { id } = useParams()
  const chats = useGet('/chats')
  return (
    <div className={s.chats} data-open={Boolean(id)}>
      <section>
        <h1>Chats</h1>
        {chats.error && <p className={s.error} role="alert">{chats.error.message}</p>}
        {chats.data?.length === 0 && <p className={s.empty}>Connect with someone to start a chat. <Link to="/people">Find people</Link></p>}
        <ul>
          {chats.data?.map(({ person, last, unread }) => (
            <li key={person._id}>
              <Link to={`/chats/${person._id}`} aria-current={person._id === id ? 'page' : undefined}>
                <strong>{person.name}</strong>
                {unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}
                <span>{last ?? 'Say hello'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {id ? <Thread key={id} id={id} /> : <p className={s.empty}>Choose a chat to read it.</p>}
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
  if (!chat.data) return <p className={s.empty}>Loading…</p>
  const { person } = chat.data
  return (
    <section className={s.thread}>
      <header>
        <Link to="/chats" className={s.back}>All chats</Link>
        <h2>{person.name} <Sample person={person} /></h2>
        <p>{formatWork(person)} <small>(not verified)</small></p>
        <Safety person={person} />
      </header>
      <ol aria-live="polite">
        {messages.length === 0 && <li className={s.empty}>No messages yet. Say hello.</li>}
        {messages.map((message) => <li key={message._id} data-mine={message.from === me._id}>{message.text}</li>)}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form onSubmit={submit}>
        <input name="text" aria-label="Message" placeholder="Write a message" required maxLength={1000} autoComplete="off" />
        <button disabled={send.isPending}>Send</button>
        {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
      </form>
    </section>
  )
}
