import { Link } from 'react-router'
import { useGet, useMe, useSend } from '../api.js'
import { formatWork } from '../format.js'
import { Action, Bones, Name, Sample } from '../parts.jsx'
import Face from '../Face.jsx'
import s from '../app.module.css'

const STATUS = { sent: 'Waiting for a reply', accepted: 'Accepted', declined: 'Declined', referred: 'Referred' }

export default function Referrals() {
  const { data: me } = useMe()
  const upload = useSend()
  const referrals = useGet('/referrals')
  const received = referrals.data?.filter((item) => item.received) ?? []
  const sent = referrals.data?.filter((item) => !item.received) ?? []

  return (
    <div className={s.narrow}>
      <h1>Referrals</h1>
      <p className={s.lead}>Ask someone at the company you want to join. You can ask up to 5 people a week.</p>
      {referrals.isPending && <Bones />}
      {referrals.error && <p className={s.error} role="alert">{referrals.error.message}</p>}
      <section>
        <h2>Your resume</h2>
        <p className={s.lead}>Only people you ask for a referral can open it.</p>
        <div className={s.actions}>
          {me.resume && <a className={`${s.button} ${s.plain}`} href={`/api/resumes/${me._id}`}>Open your resume</a>}
          <label className={me.resume ? s.file : `${s.file} ${s.button}`}>{upload.isPending ? 'Uploading…' : me.resume ? 'Replace it' : 'Upload a PDF, up to 2 MB'}
            <input type="file" accept="application/pdf" disabled={upload.isPending}
              onChange={(event) => event.target.files[0] && upload.mutate(['/resumes', event.target.files[0], 'PUT'])} />
          </label>
        </div>
        {upload.error && <p className={s.error} role="alert">{upload.error.message}</p>}
      </section>

      <section>
        <h2>You asked</h2>
        {sent.length === 0 && <div className={s.empty}><p>You haven’t asked anyone yet.</p><div className={s.actions}><Link className={s.button} to="/people">Find someone to ask</Link></div></div>}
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
      </section>

      <section>
        <h2>People asking you</h2>
        {received.length === 0 && <p className={s.empty}>No requests yet.</p>}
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
    </div>
  )
}
