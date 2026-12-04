import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/hind/400.css'
import '@fontsource/hind/600.css'
import '@fontsource/hind/700.css'
import '@fontsource/yatra-one/400.css'
import './base.css'
import { api } from './api.js'
import App from './App.jsx'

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
