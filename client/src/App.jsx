import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { io } from 'socket.io-client'
import { api, useGet, useMe } from './api.js'
import Admin from './pages/Admin.jsx'
import Chats from './pages/Chats.jsx'
import Home from './pages/Home.jsx'
import Journey from './pages/Journey.jsx'
import People from './pages/People.jsx'
import Privacy from './pages/Privacy.jsx'
import Profile from './pages/Profile.jsx'
import Referrals from './pages/Referrals.jsx'
import Rides from './pages/Rides.jsx'
import Trips from './pages/Trips.jsx'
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
  if (me.isPending) return null
  if (me.error && !me.data) return <p className={s.notice} role="alert">{me.error.message}</p>
  if (!me.data) return pathname === '/' ? <Home /> : <Navigate to="/" replace />
  if (!me.data.name) return <div className={s.app}><Header /><main className={s.narrow}><Profile /></main></div>
  return <LoggedIn me={me.data} />
}

const Header = ({ children }) => (
  <header className={s.header}>
    <span className={s.brand} lang="hi">साथ</span>
    {children}
  </header>
)

function LoggedIn({ me }) {
  useLiveUpdates()
  const { pathname } = useLocation()
  const chats = useGet('/chats')
  const unread = chats.data?.reduce((total, chat) => total + chat.unread, 0)
  return (
    <div className={s.app}>
      <Header>
        {pathname !== '/' && <nav>
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/rides">Rides</NavLink>
          <NavLink to="/trips">Trips</NavLink>
          <NavLink to="/people">People</NavLink>
          <NavLink to="/chats">Chats{unread > 0 && <b aria-label={`${unread} unread`}>{unread}</b>}</NavLink>
          <NavLink to="/referrals">Referrals</NavLink>
        </nav>}
        <NavLink to="/profile">Profile</NavLink>
      </Header>
      <main>
        <Routes>
          <Route path="/" element={<Journey />} />
          <Route path="/rides" element={<Rides />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/people" element={<People />} />
          <Route path="/chats/:id?" element={<Chats />} />
          <Route path="/referrals" element={<Referrals />} />
          <Route path="/profile" element={<Profile />} />
          {me.isAdmin && <Route path="/admin" element={<Admin />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function useLiveUpdates() {
  const client = useQueryClient()
  useEffect(() => {
    const socket = io({ path: '/api/live' })
    let retry
    socket.on('change', () => client.invalidateQueries())
    socket.on('connect_error', () => {
      if (socket.active) return
      // The server refused an expired login. Any request renews it.
      retry = setTimeout(() => api('/me').then(() => socket.connect(), () => {}), 3000)
    })
    return () => {
      clearTimeout(retry)
      socket.disconnect()
    }
  }, [client])
}
