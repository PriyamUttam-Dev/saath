import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api.js'
import Face from '../Face.jsx'
import { Button, Icon, Road, Tags } from '../parts.jsx'
import app from '../app.module.css'
import s from './Home.module.css'

// Drawn people for the pictures on this page.
const drawn = (name) => ({ name, isDemo: true })
const RIDERS = ['Kabir', 'Farah', 'Meher', 'Dev'].map(drawn)
// The Android app opens this site, so it doesn't need to offer itself.
const IN_APP = navigator.userAgent.includes('SaathApp')

export default function Home() {
  const [mode, setMode] = useState(null)
  if (mode) return <Login mode={mode} setMode={setMode} />
  return (
    <div className={s.page}>
      <div className={s.hero}>
        <header className={s.header}>
          <span className={s.brand} lang="hi">साथ</span>
          <button type="button" className={s.quiet} onClick={() => setMode('login')}>Log in</button>
          <button type="button" className={s.white} onClick={() => setMode('signup')}>Sign up</button>
        </header>
        <main className={s.intro}>
          <h1>Good company, on the way to yours</h1>
          <p>Share the ride to work. Meet the people going your way.</p>
          <p className={s.fact}>A cab can cost ₹200. A seat for the same 12 km costs up to ₹36.</p>
          <button type="button" onClick={() => setMode('signup')}>Find people on my route</button>
          {!IN_APP && <a className={s.applink} href="#apps">Get the app for Android or iPhone</a>}
        </main>
        <div className={s.route} aria-hidden="true">
          <Road people={RIDERS} />
        </div>
      </div>

      <section className={s.how} aria-labelledby="how">
        <h2 id="how">How it works</h2>
        <ol>
          <li>
            <div>
              <h3>Tell us your commute once</h3>
              <p>Where you start, where you’re going and when you leave. Every working day we find the best seat with someone driving past.</p>
            </div>
            <div className={s.leg}>
              <p><strong>Tomorrow</strong><b>9:00 am</b></p>
              <Road people={[drawn('Farah')]} />
              <p>Farah drives past you. 4 min walk, ₹82.</p>
            </div>
          </li>
          <li>
            <div>
              <h3>Meet people nearby or at work</h3>
              <p>See one person at a time: what they do, their skills, what they like and where to find them. Connect, then chat.</p>
            </div>
            <div className={s.card}>
              <Face person={drawn('Meher')} size={64} />
              <div>
                <p><strong>Meher</strong></p>
                <p>Data analyst at a retail company</p>
                <Tags items={['SQL', 'Python', 'Badminton']} shared={['Badminton']} />
              </div>
            </div>
          </li>
          <li>
            <div>
              <h3>Ask for a referral</h3>
              <p>Send your resume to someone at the company you want to join. Only people you ask can open it.</p>
            </div>
            <ol className={`${app.steps} ${s.steps}`} style={{ '--done': 2 / 3 }} aria-label="A referral, step by step">
              <li data-done="true">Asked</li><li data-done="true">Accepted</li><li data-done="true" aria-current="step">Referred</li><li>Hired</li>
            </ol>
          </li>
        </ol>
        {!IN_APP && <GetApp />}
        <footer>
          <button type="button" onClick={() => setMode('signup')}>Sign up with your email</button>
          <Link to="/privacy">Privacy</Link>
        </footer>
      </section>
    </div>
  )
}

// Android gets the app file. iPhones add the site to the home screen until Saath is on the App Store.
function GetApp() {
  return (
    <section className={s.apps} aria-labelledby="apps">
      <h2 id="apps">Take Saath with you</h2>
      <div>
        <h3>Android</h3>
        <p>The Saath app: maps of every trip, live location near pickup, and alerts for requests, messages and rides even when it’s closed.</p>
        <a className={s.download} href="/downloads/saath.apk" download><Icon name="download" />Download for Android</a>
        <small>APK, 32.6 MB. Android 7 or newer. Your phone will ask you to allow the install.</small>
      </div>
      <div>
        <h3>iPhone</h3>
        <p>Open this page in Safari, tap Share, then Add to Home Screen. Saath opens like an app.</p>
      </div>
    </section>
  )
}

function Login({ mode, setMode }) {
  const client = useQueryClient()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  // Seconds until a new code can be sent. Uses the clock, so it stays right while the person is in their email.
  const [wait, setWait] = useState(0)
  useEffect(() => {
    if (!sent) return
    const end = Date.now() + sent.wait * 1000
    const tick = () => setWait(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [sent])

  async function run(work) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(err.message)
      // The code still works, so they can carry on without getting a new one.
      if (err.status === 409) setMode('login')
      if (err.status === 404) setMode('signup')
    } finally {
      setBusy(false)
    }
  }

  const getCode = async () => setSent(await api('/login/code', { email }))
  const submit = (event) => {
    event.preventDefault()
    const code = new FormData(event.currentTarget).get('code')
    run(async () => {
      if (!sent) return getCode()
      await api('/login', { email, code, signup: mode === 'signup' })
      setDone(true)
      client.invalidateQueries()
    })
  }
  const back = () => {
    setError('')
    if (sent) setSent(null)
    else setMode(null)
  }

  if (done) return <Splash />
  return (
    <div className={`${app.app} ${s.login}`}>
      <form onSubmit={submit}>
        <button type="button" className={app.icon} aria-label={sent ? 'Use another email' : 'Back'} onClick={back}><Icon name="back" /></button>
        <p className={s.step}>{mode === 'signup' ? 'Step 1 of 3' : 'Log in'}</p>
        <h1>{sent ? 'Check your email' : mode === 'signup' ? 'Your email' : 'Welcome back'}</h1>
        {sent ? (
          <>
            <p className={app.lead}>{sent.testCode ? `Test mode: no email was sent. Your code is ${sent.testCode}.` : `We sent a 6-digit code to ${email}. It can take a minute, so check your spam folder too.`}</p>
            <label key="code">Code
              <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
            </label>
          </>
        ) : (
          <>
            <p className={app.lead}>We’ll send a 6-digit code. There’s no password to remember.</p>
            <label key="email">Email
              <input type="email" autoComplete="email" maxLength={254} required autoFocus value={email}
                placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} />
            </label>
          </>
        )}
        {error && <p className={app.error} role="alert">{error}</p>}
        <Button busy={busy}>{!sent ? 'Send code' : mode === 'login' ? 'Log in' : 'Continue'}</Button>
        {sent && <button type="button" className={app.plain} disabled={busy || wait > 0} onClick={() => run(getCode)}>
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>}
        <p className={s.switch}>
          {mode === 'signup' ? 'Already joined? ' : 'New to Saath? '}
          <button type="button" onClick={() => { setError(''); setMode(mode === 'signup' ? 'login' : 'signup') }}>
            {mode === 'signup' ? 'Log in' : 'Sign up'}
          </button>
        </p>
      </form>
    </div>
  )
}

// Shown while Saath works out who you are. The top line of साथ becomes the route.
export function Splash() {
  return (
    <div className={s.splash} role="status" aria-label="Loading Saath">
      <span lang="hi" aria-hidden="true">साथ</span>
      <i aria-hidden="true" />
    </div>
  )
}
