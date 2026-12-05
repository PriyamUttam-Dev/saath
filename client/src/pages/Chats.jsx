import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatWork } from '../format.js'
import { Bones, Button, Icon, Safety, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import s from '../app.module.css'

export default function Chats() {
  const { id } = useParams()
  const chats = useGet('/chats')
  return (
    <div className={s.chats} data-open={Boolean(id)}>
      <section>
        <h1>Chats</h1>
        {chats.isPending && <Bones />}
        {chats.error && <p className={s.error} role="alert">{chats.error.message}</p>}
        {chats.data?.length === 0 && <div className={s.empty}><p>Connect with someone to start a chat.</p><div className={s.actions}><Link className={s.button} to="/people">Find people</Link></div></div>}
        <ul>
          {chats.data?.map(({ person, last, unread }) => (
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
  if (!chat.data) return <Bones />
  const { person } = chat.data
  return (
    <section className={s.thread}>
      <header>
        <div className={s.who}>
          <Link to="/chats" className={s.back} aria-label="All chats"><Icon name="back" /></Link>
          <Face person={person} size={48} />
          <div>
            <h2>{person.name} <Sample person={person} /></h2>
            <small>{formatWork(person)} (not verified)</small>
          </div>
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
