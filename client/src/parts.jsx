import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useSend } from './api.js'
import s from './app.module.css'

// A button that sends one change and shows what went wrong if it fails.
export function Action({ to, body, method, confirm, onDone, children, ...props }) {
  const send = useSend()
  const run = () => (!confirm || window.confirm(confirm)) && send.mutate([to, body, method], { onSuccess: onDone })
  return (
    <>
      <button type="button" disabled={send.isPending} onClick={run} {...props}>{children}</button>
      {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
    </>
  )
}

export const Sample = ({ person }) => person?.isDemo && <span className={s.tag}>Sample</span>

export function Safety({ person }) {
  const send = useSend()
  const report = (event) => {
    event.preventDefault()
    send.mutate([`/people/${person._id}/report`, { reason: new FormData(event.currentTarget).get('reason') }])
  }
  return (
    <details className={s.more}>
      <summary>Report or block</summary>
      {send.isSuccess ? <p role="status">Thanks. An admin will look at it.</p> : (
        <form onSubmit={report}>
          <label>What happened?<textarea name="reason" required minLength={5} maxLength={500} rows={3} /></label>
          {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
          <button disabled={send.isPending}>Send report</button>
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
        <a href={link}>Open UPI app</a>
      </div>
    </div>
  )
}
