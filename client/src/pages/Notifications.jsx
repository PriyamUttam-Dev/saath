import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { alertsOn, appAlertsReady, inAndroidApp, turnOffAlerts, turnOnAlerts } from '../alerts.js'
import { useGet, useSend } from '../api.js'
import { Bones, Button } from '../parts.jsx'
import s from '../app.module.css'

const when = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

export default function Notifications() {
  const list = useGet('/notifications')
  const { mutate } = useSend()
  const unread = list.data?.some((item) => !item.read)
  useEffect(() => { if (unread) mutate(['/notifications/read']) }, [unread, mutate])

  return (
    <div className={s.narrow}>
      <h1>Notifications</h1>
      <Alerts />
      {list.isPending && <Bones />}
      {list.error && <p className={s.error} role="alert">{list.error.message}</p>}
      {list.data?.length === 0 && <p className={s.empty}>Nothing yet. Requests, messages and trip changes will show up here.</p>}
      <ul className={s.list}>
        {list.data?.map((item) => (
          <li key={item._id}>
            <div className={s.wide}>
              <Link to={item.url}>{item.text}</Link>
              <p><small>{when(item.at)}</small></p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Alerts that arrive while Saath is closed.
function Alerts() {
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(true)
  useEffect(() => {
    alertsOn().then(setOn, () => setOn(false))
    if (inAndroidApp()) appAlertsReady().then(setReady)
  }, [])

  // shortcut: the iPhone app has no alerts while closed until Saath has an Apple Developer account.
  if (navigator.userAgent.includes('SaathApp') && (!inAndroidApp() || !ready)) {
    return <p className={s.money}>New alerts pop up while Saath is open, and stay here and on the bell.</p>
  }
  if (!inAndroidApp() && !('PushManager' in window)) {
    return <p className={s.money}>This browser can’t send alerts while Saath is closed. On an iPhone, add Saath to your home screen and open it from there.</p>
  }
  const change = async () => {
    setBusy(true)
    setError('')
    try {
      await (on ? turnOffAlerts() : turnOnAlerts())
      setOn(!on)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.money}>
      <p>{on ? 'Alerts are on for this device.' : 'Get alerts on this device, even when Saath is closed.'}</p>
      <Button type="button" className={on ? s.plain : undefined} busy={busy} disabled={on === null} onClick={change}>{on ? 'Turn off alerts' : 'Turn on alerts'}</Button>
      {error && <p className={s.error} role="alert">{error}</p>}
    </div>
  )
}
