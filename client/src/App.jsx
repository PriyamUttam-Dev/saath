import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { api, useGet, useMe } from './api.js'
import Face from './Face.jsx'
import { Calls } from './Call.jsx'
import { startAppAlerts } from './alerts.js'
import { socket } from './live.js'
import { Icon } from './parts.jsx'
import Admin from './pages/Admin.jsx'
import Chats from './pages/Chats.jsx'
import Commute from './pages/Commute.jsx'
import Home, { Splash } from './pages/Home.jsx'
import Notifications from './pages/Notifications.jsx'
import People, { PersonPage } from './pages/People.jsx'
import Privacy from './pages/Privacy.jsx'
import Profile from './pages/Profile.jsx'
import Rides from './pages/Rides.jsx'
import s from './app.module.css'

export default function App() {
  return (
    <Routes>
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Main />} />
    </Routes>
  )
}

function Main() {
  const me = useMe()
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname, me.data?._id])
  if (me.isPending) return <Splash />
  if (me.error && !me.data) return <p className={s.notice} role="alert">{me.error.message}</p>
  if (!me.data) return pathname === '/' ? <Home /> : <Navigate to="/" replace />
  if (!me.data.name) return <div className={s.app}><Header /><main className={s.narrow}><Profile /></main></div>
  return <LoggedIn me={me.data} />
}

const Header = ({ children }) => (
  <header className={s.header}>
    <Link to="/" className={s.brand} lang="hi" aria-label="Saath, home">साथ</Link>
    {children}
  </header>
)

function LoggedIn({ me }) {
  useLiveUpdates()
  const navigate = useNavigate()
  useEffect(() => { startAppAlerts(navigate) }, [navigate])
  const chats = useGet('/chats')
  const news = useGet('/notifications').data?.filter((item) => !item.read).length
  const unread = chats.data?.reduce((total, chat) => total + chat.unread, 0)
  return (
    <div className={s.app}>
      <Calls>
        <Header>
          {/* Four places to go. Chats and alerts sit beside them as icons. */}
          <nav aria-label="Main">
            <NavLink to="/" end><Icon name="home" />Home</NavLink>
            <NavLink to="/rides"><Icon name="trips" />Rides</NavLink>
            <NavLink to="/people"><Icon name="people" />Network</NavLink>
            <NavLink to="/profile"><Icon name="you" />Profile</NavLink>
          </nav>
          <NavLink to="/chats" className={s.bell} aria-label={`Chats${unread ? `, ${unread} unread` : ''}`}>
            <Icon name="chats" />
            {unread > 0 && <b>{unread}</b>}
          </NavLink>
          <NavLink to="/notifications" className={s.bell} aria-label={`Notifications${news ? `, ${news} new` : ''}`}>
            <Icon name="bell" />
            {news > 0 && <b>{news}</b>}
          </NavLink>
          <NavLink to="/profile" className={s.account} aria-label="Your profile"><Face person={me} size={44} /></NavLink>
        </Header>
        <main>
          <Routes>
            <Route path="/" element={<Commute />} />
            <Route path="/rides" element={<Rides />} />
            <Route path="/rides/trips" element={<Rides tab="trips" />} />
            <Route path="/trips" element={<Navigate to="/rides/trips" replace />} />
            <Route path="/people" element={<People />} />
            <Route path="/people/:id" element={<PersonPage />} />
            <Route path="/chats/:id?" element={<Chats />} />
            <Route path="/chats/group/:group" element={<Chats />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/referrals" element={<Navigate to="/people?tab=referrals" replace />} />
            <Route path="/profile" element={<Profile />} />
            {me.isAdmin && <Route path="/admin" element={<Admin />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Popup />
      </Calls>
    </div>
  )
}

function useLiveUpdates() {
  const client = useQueryClient()
  useEffect(() => {
    let retry
    const change = () => client.invalidateQueries()
    const refused = () => {
      if (socket.active) return
      // The server refused an expired login. Any request renews it.
      retry = setTimeout(() => api('/me').then(() => socket.connect(), () => {}), 3000)
    }
    socket.on('change', change).on('connect_error', refused).connect()
    return () => {
      clearTimeout(retry)
      socket.off('change', change).off('connect_error', refused).disconnect()
    }
  }, [client])
}

// A notification pops up on open pages, so nobody has to watch the bell. It leaves by itself after a few seconds.
function Popup() {
  const [alert, setAlert] = useState(null)
  const navigate = useNavigate()
  useEffect(() => {
    const show = (message) => setAlert({ ...message, key: Date.now() })
    socket.on('alert', show)
    return () => socket.off('alert', show)
  }, [])
  useEffect(() => {
    if (!alert) return
    const gone = setTimeout(() => setAlert(null), 6000)
    return () => clearTimeout(gone)
  }, [alert])
  if (!alert) return null
  return (
    <div key={alert.key} className={s.popup} role="status">
      <button type="button" onClick={() => { setAlert(null); navigate(alert.url) }}>
        <Icon name="bell" /><span>{alert.text}</span>
      </button>
      <button type="button" className={s.icon} aria-label="Close" onClick={() => setAlert(null)}><Icon name="close" /></button>
    </div>
  )
}
