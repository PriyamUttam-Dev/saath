import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { turnOffAlerts } from '../alerts.js'
import { useMe, useSend } from '../api.js'
import { Action, asLink, Button, Icon, INTENTS } from '../parts.jsx'
import Face from '../Face.jsx'
import { formatWork } from '../format.js'
import PlaceField from '../PlaceField.jsx'
import s from '../app.module.css'

const MAX_LINKS = 8
const APPS = ['LinkedIn', 'GitHub', 'X', 'Reddit', 'LeetCode', 'Instagram', 'Portfolio', 'Medium', 'Codeforces', 'Kaggle', 'Dribbble', 'Behance', 'YouTube']
// Fills in the app's name from a link to a site people often add.
const SITES = { 'linkedin.com': 'LinkedIn', 'github.com': 'GitHub', 'x.com': 'X', 'twitter.com': 'X', 'reddit.com': 'Reddit', 'leetcode.com': 'LeetCode', 'instagram.com': 'Instagram', 'medium.com': 'Medium', 'codeforces.com': 'Codeforces', 'kaggle.com': 'Kaggle', 'dribbble.com': 'Dribbble', 'behance.net': 'Behance', 'youtube.com': 'YouTube' }
const guessApp = (url) => Object.entries(SITES).find(([site]) => url.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').startsWith(site))?.[1] ?? ''

// The next person to use this browser shouldn't get this person's alerts.
const leave = () => turnOffAlerts().catch(() => {}).finally(() => window.location.assign('/'))

export default function Profile() {
  const { data: me } = useMe()
  const send = useSend()
  const navigate = useNavigate()
  const [status, setStatus] = useState(me.workStatus)
  const [hub, setHub] = useState(me.location && { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] })
  const [links, setLinks] = useState(() => (me.links ?? []).map(asLink).filter(Boolean))
  const isNew = !me.name
  const field = (name, label, props) => (
    <label>{label}<input name={name} defaultValue={me[name]} {...props} /></label>
  )
  const save = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = { ...Object.fromEntries(form), hub, intents: form.getAll('intents'), resumePublic: form.has('resumePublic'),
      links: links.filter((link) => link.url.trim()) }
    send.mutate(['/me', body, 'PUT'], { onSuccess: () => isNew && navigate('/', { state: { joined: true } }) })
  }
  const done = [me.intents?.length, me.about, me.skills, me.askMe, me.links?.length, me.resume, me.commute].filter(Boolean).length

  return (
    <div className={isNew ? s.narrow : s.you}>
      {isNew ? (
        <div>
          <p className={s.step}>Step 2 of 3</p>
          <h1>A little about you</h1>
          <p className={s.lead}>Just the basics. You can add more later.</p>
        </div>
      ) : (
        <div className={s.who}>
          <Face person={me} size={84} />
          <div>
            <h1>{me.name}</h1>
            <p className={s.lead}>{formatWork(me)}, {me.hub}</p>
            {done < 7 && (
              <div className={s.complete}>
                <span>Profile {done} of 7 done</span>
                <i style={{ '--done': done / 7 }} />
              </div>
            )}
          </div>
        </div>
      )}
      <form className={s.form} onSubmit={save}>
        {!isNew && <h2>About you</h2>}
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
        <PlaceField label={status === 'looking' ? 'Where you want to work' : 'Your office'} place={hub} onPick={setHub} />
        {status === 'working' && field('company', 'Company (optional)', { maxLength: 80, autoComplete: 'organization' })}
        {status === 'working' && field('role', 'Job title (optional)', { maxLength: 80, autoComplete: 'organization-title' })}
        {!isNew && (
          <>
            {field('targetRoles', 'Jobs you want (optional)', { maxLength: 120 })}
            {field('experience', 'Years of experience (optional)', { type: 'number', min: 0, max: 50, step: 0.5 })}

            <h2 id="here-for" className={s.part}>What you’re here for</h2>
            <fieldset className={s.choice}>
              <legend className={s.hint}>Choose any. People see these on your profile.</legend>
              {Object.entries(INTENTS).map(([key, label]) => (
                <label key={key}><input type="checkbox" name="intents" value={key} defaultChecked={me.intents?.includes(key)} />{label}</label>
              ))}
            </fieldset>

            <h2 className={s.part}>More about you</h2>
            {field('askMe', 'Ask me about (optional)', { maxLength: 120 })}
            {field('skills', 'Skills (optional)', { maxLength: 200, placeholder: 'React, SQL, Testing' })}
            {field('interests', 'What you like (optional)', { maxLength: 200, placeholder: 'Badminton, Podcasts' })}
            <label>About you (optional)<textarea name="about" defaultValue={me.about} maxLength={300} rows={3} /></label>

            <h2 className={s.part}>Your links</h2>
            <Links links={links} setLinks={setLinks} />

            <h2 id="resume" className={s.part}>Resume</h2>
            <Resume me={me} />

            <h2 className={s.part}>Payments</h2>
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
              <li><Link to="/people?tab=referrals">Referral requests<Icon name="next" /></Link></li>
              <li><Link to="/notifications">Notifications and alerts<Icon name="next" /></Link></li>
              {me.isAdmin && <li><Link to="/admin">Admin dashboard<Icon name="next" /></Link></li>}
              {!navigator.userAgent.includes('SaathApp') && <li><a href="/downloads/saath.apk" download>Get the Android app<Icon name="download" /></a></li>}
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

// Up to 8 links, each with the app it's for, like LeetCode or Reddit.
function Links({ links, setLinks }) {
  const id = useId()
  const change = (i, changes) => setLinks(links.map((link, at) => (at === i ? { ...link, ...changes } : link)))
  return (
    <div className={s.links}>
      <p className={s.hint}>Add up to {MAX_LINKS}: LinkedIn, X, Reddit, LeetCode or anything else. Everyone on Saath can see them.</p>
      <datalist id={id}>{APPS.map((app) => <option key={app} value={app} />)}</datalist>
      {links.map((link, i) => (
        <div key={i} className={s.link}>
          <label>App<input value={link.app} list={id} maxLength={30} placeholder="LeetCode" onChange={(event) => change(i, { app: event.target.value })} /></label>
          <label>Link<input value={link.url} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="leetcode.com/u/your-name"
            onChange={(event) => change(i, { url: event.target.value, ...(!link.app && { app: guessApp(event.target.value) }) })} /></label>
          <button type="button" className={s.icon} aria-label={`Remove ${link.app || 'this link'}`} onClick={() => setLinks(links.filter((_, at) => at !== i))}><Icon name="close" /></button>
        </div>
      ))}
      {links.length < MAX_LINKS && (
        <button type="button" className={s.add} onClick={() => setLinks([...links, { app: '', url: '' }])}><Icon name="plus" />Add a link</button>
      )}
    </div>
  )
}

function Resume({ me }) {
  const upload = useSend()
  return (
    <div className={s.resume}>
      <p className={s.hint}>People you ask for a referral can always open it.</p>
      <div className={s.actions}>
        {me.resume && <a className={`${s.button} ${s.plain}`} href={`/api/resumes/${me._id}`}>Open your resume</a>}
        <label className={me.resume ? s.file : `${s.file} ${s.button}`}>{upload.isPending ? 'Uploading…' : me.resume ? 'Replace it' : 'Upload a PDF, up to 2 MB'}
          <input type="file" accept="application/pdf" disabled={upload.isPending}
            onChange={(event) => event.target.files[0] && upload.mutate(['/resumes', event.target.files[0], 'PUT'])} />
        </label>
      </div>
      {upload.error && <p className={s.error} role="alert">{upload.error.message}</p>}
      {me.resume && (
        <label className={s.check}><input type="checkbox" name="resumePublic" defaultChecked={me.resumePublic} />Show my resume on my profile, so anyone on Saath can open it</label>
      )}
    </div>
  )
}
