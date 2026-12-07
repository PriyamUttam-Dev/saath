import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as SecureStore from 'expo-secure-store'

export const SITE = 'https://saath.sbs'

// The app keeps its login in the phone's secure storage instead of cookies.
// The access token lasts 15 minutes; the refresh token is traded for a new pair when it runs out.
let access = null
let refresh = null
let renewing = null
const listeners = new Set()

export async function loadTokens() {
  access = await SecureStore.getItemAsync('access')
  refresh = await SecureStore.getItemAsync('refresh')
  return Boolean(refresh)
}

async function saveTokens(next) {
  access = next?.access ?? null
  refresh = next?.refresh ?? null
  if (next) {
    await SecureStore.setItemAsync('access', access)
    await SecureStore.setItemAsync('refresh', refresh)
  } else {
    await SecureStore.deleteItemAsync('access')
    await SecureStore.deleteItemAsync('refresh')
  }
  listeners.forEach((listener) => listener(Boolean(next)))
}

export const onLogin = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const accessToken = () => access

async function call(path, { body, method }) {
  const res = await fetch(`${SITE}/api${path}`, {
    method,
    headers: {
      'X-Saath-Client': 'app',
      ...(body && { 'Content-Type': 'application/json' }),
      ...(access && { Authorization: `Bearer ${access}` }),
    },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error('You seem to be offline. Check your connection.') })
  return { res, data: await res.json().catch(() => ({})) }
}

// Only one renewal at a time: the server treats a refresh token used twice as stolen.
export function renew() {
  renewing ??= (async () => {
    if (!refresh) return false
    const { res, data } = await call('/login/refresh', { body: { refresh }, method: 'POST' })
    if (res.ok) await saveTokens(data)
    else if (res.status === 401) await saveTokens(null)
    return res.ok
  })().finally(() => { renewing = null })
  return renewing
}

export async function api(path, body, method = body ? 'POST' : 'GET') {
  let { res, data } = await call(path, { body, method })
  if (res.status === 401 && refresh && (await renew())) ({ res, data } = await call(path, { body, method }))
  if (res.ok) return data
  throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again.'), { status: res.status })
}

export async function logIn(email, code) {
  const tryOnce = (signup) => call('/login', { body: { email, code, signup }, method: 'POST' })
  let { res, data } = await tryOnce(false)
  // A new email gets an account with the same code.
  if (res.status === 404) ({ res, data } = await tryOnce(true))
  if (!res.ok) throw new Error(data.error ?? 'That code didn’t work. Try again.')
  await saveTokens(data)
}

export async function logOut() {
  if (refresh) await call('/logout', { body: { refresh }, method: 'POST' }).catch(() => {})
  await saveTokens(null)
}

export const useGet = (path, options) => useQuery({ queryKey: [path], queryFn: () => api(path), ...options })

// Null means logged out.
export const useMe = () => useQuery({
  queryKey: ['/me'],
  queryFn: () => api('/me').catch((err) => {
    if (err.status === 401) return null
    throw err
  }),
})

// Sends a change, then refreshes whatever is on screen.
export function useSend() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ([path, body = {}, method]) => api(path, body, method),
    onSuccess: () => { client.invalidateQueries() },
  })
}
