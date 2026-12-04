import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api.js'
import s from './Home.module.css'

export default function Home() {
  return (
    <div className={s.page}>
      <div className={s.border} aria-hidden="true" />
      <header className={s.header}>
        <a href="#how">How it works</a>
        <span className={s.brand} lang="hi">साथ</span>
        <Link to="/privacy">Privacy</Link>
      </header>
      <main>
        <section className={s.hero}>
          <h1><span>Seat</span> <span>OK</span> <span>Please</span></h1>
          <p>Share the drive to work with Saath. A cab can cost ₹200. A seat for the same 12 km costs up to ₹36.</p>
          <Login />
        </section>

        <div className={s.border} aria-hidden="true" />
        <section className={s.people} id="how">
          <h2>Good company, on the way to yours</h2>
          <p>Sign up with your email, then set up your profile so people know who they’re riding with.</p>
          <ul>
            <li><strong>Ride</strong><span>Pick your stops on the map and ask for a seat with someone already driving that way.</span></li>
            <li><strong>Meet</strong><span>Find people who work near you, and chat once you’re connected.</span></li>
            <li><strong>Get referred</strong><span>Send your resume to someone at the company you want to join.</span></li>
          </ul>
        </section>
      </main>
    </div>
  )
}

function Login() {
  const client = useQueryClient()
  const [mode, setMode] = useState(null)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Seconds until a new code can be sent. Uses the clock, so it stays right while the person is in their messages app.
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
      setOpen(true)
      // Let the tailgate drop before the next page replaces it.
      setTimeout(() => client.invalidateQueries(), 800)
    })
  }

  if (!mode) {
    return (
      <div className={s.bed}>
        <div className={s.gate}>
          <i className={s.lamp} aria-hidden="true" />
          <div className={s.plates}>
            <button type="button" onClick={() => setMode('signup')}>Sign up</button>
            <button type="button" className={s.second} onClick={() => setMode('login')}>Log in</button>
          </div>
          <i className={s.lamp} aria-hidden="true" />
        </div>
      </div>
    )
  }

  return (
    <div className={s.bed} data-open={open}>
      <div className={s.results} aria-live="polite">{open && <h2>You’re in. Hop on.</h2>}</div>
      <form className={s.gate} onSubmit={submit} inert={open}>
        <i className={s.lamp} aria-hidden="true" />
        <div className={s.plates}>
          <h2>{mode === 'login' ? 'Log in' : `Sign up, step ${sent ? 2 : 1} of 3`}</h2>
          {sent ? (
            <label key="code">{sent.testCode ? 'Code for' : 'Code sent to'} {email}
              <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
            </label>
          ) : (
            <label key="email">Email
              <input type="email" autoComplete="email" maxLength={254} required autoFocus value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </label>
          )}
          <button disabled={busy}>{!sent ? 'Get code' : mode === 'login' ? 'Log in' : 'Continue'}</button>
          {error && <p className={s.error} role="alert">{error}</p>}
          {sent && <p>{sent.testCode ? `No email was sent. Your test code is ${sent.testCode}.` : 'It can take a minute. Check your spam folder too.'}</p>}
          {sent && <button type="button" className={s.other} disabled={busy || wait > 0} onClick={() => run(getCode)}>
            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </button>}
          <button type="button" className={s.other} onClick={() => { setError(''); if (sent) setSent(null); else setMode(null) }}>
            {sent ? 'Use another email' : 'Back'}
          </button>
        </div>
        <i className={s.lamp} aria-hidden="true" />
      </form>
    </div>
  )
}
