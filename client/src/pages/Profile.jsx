import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMe, useSend } from '../api.js'
import { Action } from '../parts.jsx'
import PlaceField from '../PlaceField.jsx'
import s from '../app.module.css'

export default function Profile() {
  const { data: me } = useMe()
  const send = useSend()
  const navigate = useNavigate()
  const [status, setStatus] = useState(me.workStatus)
  const [hub, setHub] = useState(me.location && { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] })
  const isNew = !me.name
  const field = (name, label, props) => (
    <label>{label}<input name={name} defaultValue={me[name]} {...props} /></label>
  )
  const save = (event) => {
    event.preventDefault()
    send.mutate(['/me', { ...Object.fromEntries(new FormData(event.currentTarget)), hub }, 'PUT'], { onSuccess: () => isNew && navigate('/') })
  }

  return (
    <div className={s.narrow}>
      <h1>{isNew ? 'Set up your profile' : 'Your profile'}</h1>
      <p>{isNew ? 'Last step. People see this before they share a ride with you.' : `Logged in with ${me.email}. Only you and admins can see your email and mobile number.`}</p>
      <form className={s.form} onSubmit={save}>
        {field('name', 'Your name', { required: true, minLength: 2, maxLength: 60, autoComplete: 'name' })}
        <label>Mobile number
          <input name="phone" type="tel" defaultValue={me.phone} required pattern="[6-9][0-9]{9}" maxLength={10}
            title="10 digits, without +91" autoComplete="tel-national" />
          <small>Other people can’t see this. Only admins can.</small>
        </label>
        <fieldset className={s.choice}>
          <legend>Right now, you’re</legend>
          <label><input type="radio" name="workStatus" value="working" required checked={status === 'working'} onChange={() => setStatus('working')} />Working</label>
          <label><input type="radio" name="workStatus" value="looking" checked={status === 'looking'} onChange={() => setStatus('looking')} />Looking for work</label>
        </fieldset>
        <PlaceField label={status === 'looking' ? 'Where you want to work' : 'Where you work'} place={hub} onPick={setHub} />
        {status === 'working' && field('company', 'Company (optional)', { maxLength: 80, autoComplete: 'organization' })}
        {status === 'working' && field('role', 'Job title (optional)', { maxLength: 80, autoComplete: 'organization-title' })}
        {!isNew && (
          <>
            {field('targetRoles', 'Jobs you want (optional)', { maxLength: 120 })}
            {field('skills', 'Skills (optional)', { maxLength: 200 })}
            {field('experience', 'Years of experience (optional)', { type: 'number', min: 0, max: 50, step: 0.5 })}
            <label>About you (optional)<textarea name="about" defaultValue={me.about} maxLength={300} rows={3} /></label>
            <label>UPI ID (optional)
              <input name="upiId" defaultValue={me.upiId} placeholder="name@bank" autoCapitalize="none" spellCheck={false} />
              <small>You need this to charge for rides or get a refund.</small>
            </label>
          </>
        )}
        {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
        <button disabled={send.isPending}>{isNew ? 'Start using Saath' : 'Save changes'}</button>
        {send.isSuccess && <p role="status">Saved</p>}
      </form>
      <div className={s.actions}>
        {me.isAdmin && !isNew && <Link to="/admin">Admin dashboard</Link>}
        <Link to="/privacy">Privacy</Link>
        <Action to="/logout" className={s.plain} onDone={() => window.location.assign('/')}>Log out</Action>
        {!isNew && <Action to="/me" method="DELETE" className={s.danger} onDone={() => window.location.assign('/')}
          confirm="Delete your account? This removes your profile, messages, resume and rides, and can’t be undone.">Delete account</Action>}
      </div>
    </div>
  )
}
