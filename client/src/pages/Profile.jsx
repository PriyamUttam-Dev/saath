import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { turnOffAlerts } from '../alerts.js'
import { useMe, useSend } from '../api.js'
import { Action, Button, Icon } from '../parts.jsx'
import Face from '../Face.jsx'
import { formatWork } from '../format.js'
import PlaceField from '../PlaceField.jsx'
import s from '../app.module.css'

// The next person to use this browser shouldn't get this person's alerts.
const leave = () => turnOffAlerts().catch(() => {}).finally(() => window.location.assign('/'))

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
    const form = new FormData(event.currentTarget)
    const links = form.getAll('links').filter((link) => link.trim())
    send.mutate(['/me', { ...Object.fromEntries(form), links, hub }, 'PUT'], { onSuccess: () => isNew && navigate('/', { state: { joined: true } }) })
  }

  return (
    <div className={isNew ? s.narrow : s.you}>
      {isNew ? (
        <div>
          <p className={s.step}>Step 2 of 3</p>
          <h1>Set up your profile</h1>
          <p className={s.lead}>People see this before they share a ride with you.</p>
        </div>
      ) : (
        <div className={s.who}>
          <Face person={me} size={84} />
          <div>
            <h1>{me.name}</h1>
            <p className={s.lead}>{formatWork(me)}, {me.hub}</p>
          </div>
        </div>
      )}
      <form className={s.form} onSubmit={save}>
        {!isNew && <h2>What people see</h2>}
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
            {field('skills', 'Skills (optional)', { maxLength: 200, placeholder: 'React, SQL, Testing' })}
            {field('interests', 'What you like (optional)', { maxLength: 200, placeholder: 'Badminton, Podcasts' })}
            {field('askMe', 'Ask me about (optional)', { maxLength: 120 })}
            {['LinkedIn', 'GitHub', 'Portfolio'].map((site, i) => (
              <label key={site}>{site} or another link (optional)<input name="links" defaultValue={me.links?.[i]} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} /></label>
            ))}
            {field('experience', 'Years of experience (optional)', { type: 'number', min: 0, max: 50, step: 0.5 })}
            <label>About you (optional)<textarea name="about" defaultValue={me.about} maxLength={300} rows={3} /></label>
            <label>UPI ID (optional)
              <input name="upiId" defaultValue={me.upiId} placeholder="name@bank" autoCapitalize="none" spellCheck={false} />
              <small>You need this to charge for rides or get a refund.</small>
            </label>
          </>
        )}
        {send.error && <p className={s.error} role="alert">{send.error.message}</p>}
        <Button busy={send.isPending}>{isNew ? 'Continue' : 'Save profile'}</Button>
        {send.isSuccess && <p className={s.said} role="status">Saved</p>}
      </form>
      <div className={s.account}>
        {!isNew && (
          <>
            <h2>Your account</h2>
            <p className={s.lead}>Logged in with {me.email}. Only you and admins can see your email and mobile number.</p>
            <ul>
              <li><Link to="/">Your commute<Icon name="next" /></Link></li>
              <li><Link to="/referrals">Referrals and your resume<Icon name="next" /></Link></li>
              <li><Link to="/notifications">Notifications and alerts<Icon name="next" /></Link></li>
              {me.isAdmin && <li><Link to="/admin">Admin dashboard<Icon name="next" /></Link></li>}
              <li><Link to="/privacy">Privacy<Icon name="next" /></Link></li>
            </ul>
          </>
        )}
        <div className={s.actions}>
        <Action to="/logout" className={s.plain} onDone={leave}>Log out</Action>
        {!isNew && <Action to="/me" method="DELETE" className={s.danger} onDone={leave}
          confirm="Delete your account? This removes your profile, messages, resume and rides, and can’t be undone.">Delete account</Action>}
        </div>
      </div>
    </div>
  )
}
