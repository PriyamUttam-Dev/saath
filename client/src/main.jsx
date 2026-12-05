import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/anek-latin/wdth.css'
import '@fontsource-variable/anek-devanagari/wght.css'
import './base.css'
import { api } from './api.js'
import App from './App.jsx'

// A tab opened before an update asks for files the new version replaced, such as the map.
// Reload to get the new version, but not again within a minute, so a real outage can't loop.
window.addEventListener('vite:preloadError', (event) => {
  if (Date.now() - Number(sessionStorage.getItem('reloadedAt')) < 60e3) return
  sessionStorage.setItem('reloadedAt', Date.now())
  event.preventDefault()
  location.reload()
})

const client = new QueryClient({
  defaultOptions: {
    queries: { queryFn: ({ queryKey: [path, body] }) => api(path, body), retry: (n, err) => !err.status && n < 2 },
  },
})

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={client}>
    <BrowserRouter><App /></BrowserRouter>
  </QueryClientProvider>,
)
