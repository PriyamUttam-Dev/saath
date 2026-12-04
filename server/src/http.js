import { ZodError } from 'zod'

export function fail(status, message) {
  throw Object.assign(new Error(message), { status, expose: true })
}

export function onError(err, req, res, next) {
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues[0].message })
  if (err.name === 'CastError') return res.status(404).json({ error: 'Not found' })
  if (err.code === 11000) return res.status(409).json({ error: 'You’ve already done that' })
  if (err.expose) return res.status(err.status).json({ error: err.message })
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
}
