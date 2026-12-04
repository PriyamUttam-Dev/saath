import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const isFile = body instanceof Blob
  const res = await fetch(`/api${path}`, {
    method,
    headers: body && !isFile ? { 'Content-Type': 'application/json' } : undefined,
    body: isFile ? body : body && JSON.stringify(body),
  }).catch(() => { throw new Error('You seem to be offline. Check your connection.') })
  const data = await res.json().catch(() => ({}))
  if (res.ok) return data
  const message = res.status === 413 ? 'Choose a file under 2 MB' : data.error ?? 'Something went wrong. Try again.'
  throw Object.assign(new Error(message), { status: res.status })
}

export const useGet = (path, options) => useQuery({ queryKey: [path], ...options })

// Null means logged out.
export const useMe = () => useGet('/me', {
  queryFn: () => api('/me').catch((err) => {
    if (err.status === 401) return null
    throw err
  }),
})

// Sends a change, then refreshes whatever is on the page.
export function useSend() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ([path, body = {}, method]) => api(path, body, method),
    onSuccess: () => { client.invalidateQueries() },
  })
}
