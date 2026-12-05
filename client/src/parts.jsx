import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { Link } from 'react-router'
import { useSend } from './api.js'
import Face from './Face.jsx'
import s from './app.module.css'

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6h-6v6H4z',
  commute: 'M3 19a2 2 0 1 0 0-.1M17 5a2 2 0 1 0 0-.1M7 19h9a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h9',
  trips: 'M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M4 12h16',
  people: 'M9 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M2 20c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M19 15c2 1 3 3 3 5',
  chats: 'M4 4h16v13H10l-6 4z',
  you: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M4 21c0-4 3-6 8-6s8 2 8 6',
  bell: 'M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20.5a2.2 2.2 0 0 0 4 0',
  back: 'M20 12H4M11 5l-7 7 7 7',
  undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3',
  filter: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4v6M8 14v6',
  next: 'M9 5l7 7-7 7',
  out: 'M8 16L17 7M9 7h8v8',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5',
  locate: 'M12 19a7 7 0 1 0 0-14a7 7 0 0 0 0 14M12 2v3M12 19v3M2 12h3M19 12h3M12 14a2 2 0 1 0 0-4a2 2 0 0 0 0 4',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
}
export const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

// Shown while something is sending or loading.
export const Button = ({ busy, disabled, children, ...props }) => (
  <button disabled={busy || disabled} aria-busy={busy || undefined} {...props}>
    {busy ? <span className={s.busy} role="status" aria-label="Sending" /> : children}
  </button>
)
export const Bones = () => <div className={s.bones} role="status" aria-label="Loading"><i /><i /><i /></div>

// People as stops on a route.
export const Road = ({ people }) => (
  <div className={s.road} aria-hidden="true">{people.map((person, i) => <Face key={i} person={person} size={44} />)}<i /></div>
)

export const Tags = ({ items, shared = [] }) => (
  <ul className={s.tags}>{items.map((item) => <li key={item} data-shared={shared.includes(item)}>{item}</li>)}</ul>
)

// A button that sends one change and shows what went wrong if it fails.
export function Action({ to, body, method, confirm, onDone, children, ...props }) {
  const send = useSend()
  const run = () => (!confirm || window.confirm(confirm)) && send.mutate([to, body, method], { onSuccess: onDone })
  return (
    <>
      <Button type="button" busy={send.isPending} onClick={run} {...props}>{children}</Button>
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
    </>
  )
}

export const Sample = ({ person }) => person?.isDemo && <span className={s.tag}>Sample</span>

// A person's name that opens their profile. Deleted accounts have no id, so they stay plain text.
export const Name = ({ person }) => person?._id ? <Link className={s.name} to={`/people/${person._id}`}>{person.name}</Link> : person?.name ?? 'Deleted account'

export function Safety({ person }) {
  const send = useSend()
  const report = (event) => {
    event.preventDefault()
    send.mutate([`/people/${person._id}/report`, { reason: new FormData(event.currentTarget).get('reason') }])
  }
  return (
    <details className={s.more}>
      <summary>Report or block</summary>
      {send.isSuccess ? <p className={s.said} role="status">Thanks. An admin will look at it.</p> : (
        <form onSubmit={report}>
          <label>What happened?<textarea name="reason" required minLength={5} maxLength={500} rows={3} /></label>
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <Button busy={send.isPending}>Send report</Button>
        </form>
      )}
      <Action to={`/people/${person._id}/block`} className={s.danger}
        confirm={`Block ${person.name}? You won’t see each other or be able to chat.`}>Block {person.name}</Action>
    </details>
  )
}

export function Pay({ to, amount }) {
  const link = `upi://pay?${new URLSearchParams({ pa: to.upiId ?? '', pn: to.name, am: amount, cu: 'INR', tn: 'Saath ride' }).toString().replaceAll('+', '%20')}`
  const code = useQuery({ queryKey: ['qr', link], queryFn: () => QRCode.toDataURL(link, { margin: 1 }), enabled: Boolean(to.upiId), staleTime: 'static' })
  if (to.isDemo) return <p>This is a sample person, so don’t send money. Carry on as if you had.</p>
  if (!to.upiId) return <p>{to.name} hasn’t added a UPI ID. Ask them in chat.</p>
  return (
    <div className={s.pay}>
      {code.data && <img src={code.data} alt={`UPI code to pay ${to.name} ₹${amount}`} width="132" height="132" />}
      <div>
        <p>Send ₹{amount} to <strong>{to.upiId}</strong></p>
        <a className={s.button} href={link}>Open UPI app</a>
      </div>
    </div>
  )
}

// What someone is here for. The server keeps the same keys.
export const INTENTS = {
  job: 'Looking for a job',
  refer: 'Open to giving referrals',
  mentor: 'Happy to mentor',
  cofounder: 'Looking for co-founders',
  industry: 'Meeting people in my industry',
  connect: 'Making professional connections',
}

// Links are { app, url }. Older profiles saved bare links, named here after their website.
export function asLink(link) {
  if (typeof link !== 'string') return link
  try {
    return { app: new URL(link).hostname.replace('www.', ''), url: link }
  } catch {
    return null
  }
}
