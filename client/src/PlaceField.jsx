import { useEffect, useState } from 'react'
import { api, useGet } from './api.js'
import { Icon } from './parts.jsx'
import s from './app.module.css'

// Type a place and pick it from the list below. Pickups can also use where you are now.
export default function PlaceField({ label, place, onPick, canLocate, autoFocus }) {
  const [typed, setTyped] = useState(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const wait = setTimeout(() => setQuery(typed?.trim() ?? ''), 300)
    return () => clearTimeout(wait)
  }, [typed])
  useEffect(() => setTyped(null), [place])
  const found = useGet(`/places/search?q=${encodeURIComponent(query)}`, { enabled: query.length > 2, staleTime: 'static' })
  const searching = typed?.trim().length > 2

  const pick = (option) => {
    setTyped(null)
    setOpen(false)
    setError('')
    onPick({ name: option.name, lat: option.lat, lng: option.lng })
  }
  const locate = () => {
    setLocating(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => api(`/places/at?lat=${coords.latitude}&lng=${coords.longitude}`).then(pick, (err) => setError(err.message)).finally(() => setLocating(false)),
      () => {
        setLocating(false)
        setError('Your browser didn’t share your location. Search for it instead.')
      },
      { timeout: 10000 },
    )
  }
  const onKeyDown = (event) => {
    if (event.key === 'Escape') { setTyped(null); setOpen(false) }
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
      event.preventDefault()
      if (searching && found.data?.[0]) pick(found.data[0])
    }
  }
  // Text that wasn't chosen from the list is cleared, so the box always shows the real place.
  const onBlur = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setTyped(null)
    setOpen(false)
  }

  return (
    <div className={s.place} onKeyDown={onKeyDown} onBlur={onBlur}>
      <label>{label}
        <input value={typed ?? place?.name ?? ''} placeholder="Search for a place" autoComplete="off" autoFocus={autoFocus}
          onFocus={(event) => { setOpen(true); event.target.select() }} onChange={(event) => setTyped(event.target.value)} />
      </label>
      {open && (searching || canLocate) && (
        <ul aria-label={`Places for ${label}`} onMouseDown={(event) => event.preventDefault()}>
          {canLocate && !searching && (
            <li><button type="button" onClick={locate} disabled={locating}>
              <Icon name="locate" /><span><strong>{locating ? 'Finding you…' : 'Use where I am now'}</strong></span>
            </button></li>
          )}
          {searching && found.isLoading && <li className={s.bones} role="status" aria-label="Searching"><i /></li>}
          {searching && found.data?.map((option, i) => (
            <li key={i}><button type="button" onClick={() => pick(option)}>
              <Icon name="pin" /><span><strong>{option.title}</strong>{option.area && <small>{option.area}</small>}</span>
            </button></li>
          ))}
          {searching && found.data?.length === 0 && <li>No places found. Try a landmark nearby.</li>}
          {found.error && <li role="alert">{found.error.message}</li>}
        </ul>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
    </div>
  )
}
