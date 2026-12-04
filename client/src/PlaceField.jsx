import { useEffect, useState } from 'react'
import { useGet } from './api.js'
import s from './app.module.css'

export default function PlaceField({ label, place, onPick, onFocus }) {
  const [typed, setTyped] = useState(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const wait = setTimeout(() => setQuery(typed?.trim() ?? ''), 350)
    return () => clearTimeout(wait)
  }, [typed])
  useEffect(() => setTyped(null), [place])
  const found = useGet(`/places/search?q=${encodeURIComponent(query)}`, { enabled: query.length > 2, staleTime: 'static' })

  const pick = (option) => { setTyped(null); onPick(option) }
  const onKeyDown = (event) => {
    if (event.key === 'Escape') setTyped(null)
    if (event.key === 'Enter' && typed && event.target.tagName === 'INPUT') {
      event.preventDefault()
      if (found.data?.[0]) pick(found.data[0])
    }
  }
  // Text that wasn't chosen from the list is cleared, so the box always shows the real place.
  const onBlur = (event) => !event.currentTarget.contains(event.relatedTarget) && setTyped(null)

  return (
    <div className={s.place} onKeyDown={onKeyDown} onBlur={onBlur}>
      <label>{label}
        <input value={typed ?? place?.name ?? ''} placeholder="Search for a place" autoComplete="off"
          onFocus={onFocus} onChange={(event) => setTyped(event.target.value)} />
      </label>
      {typed && query.length > 2 && (
        <ul aria-label={`Places for ${label}`} onMouseDown={(event) => event.preventDefault()}>
          {found.data?.map((option, i) => (
            <li key={i}>
              <button type="button" onClick={() => pick(option)}>{option.name}</button>
            </li>
          ))}
          {found.data?.length === 0 && <li>No places found. Try a landmark nearby.</li>}
          {found.error && <li role="alert">{found.error.message}</li>}
        </ul>
      )}
    </div>
  )
}
