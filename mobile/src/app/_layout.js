import { AnekDevanagari_800ExtraBold } from '@expo-google-fonts/anek-devanagari'
import {
  AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold, AnekLatin_700Bold, AnekLatin_800ExtraBold, useFonts,
} from '@expo-google-fonts/anek-latin'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SplashScreen, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { useAlerts } from '../alerts.js'
import { api, loadTokens, onLogin, useMe } from '../api.js'
import { useLive } from '../live.js'
import Opening from '../Opening.js'
import Popup from '../Popup.js'
import { color } from '../theme.js'
import { Button, Title, Txt } from '../ui.js'

SplashScreen.preventAutoHideAsync()

const client = new QueryClient({
  // A key of [path] reads; [path, body] posts a search, like /rides/search.
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, queryFn: ({ queryKey: [path, body] }) => api(path, body) } },
})

export default function Root() {
  const [fonts] = useFonts({
    AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold, AnekLatin_700Bold, AnekLatin_800ExtraBold, AnekDevanagari_800ExtraBold,
  })
  const [loggedIn, setLoggedIn] = useState(null)
  useEffect(() => {
    loadTokens().then(setLoggedIn, () => setLoggedIn(false))
    return onLogin((now) => {
      setLoggedIn(now)
      if (now) client.invalidateQueries()
      else client.clear()
    })
  }, [])
  useEffect(() => { if (fonts && loggedIn !== null) SplashScreen.hideAsync() }, [fonts, loggedIn])
  if (!fonts || loggedIn === null) return null

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={client}>
          <StatusBar style="dark" />
          <Screens loggedIn={loggedIn} />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

function Screens({ loggedIn }) {
  const me = useMe()
  const [opened, setOpened] = useState(false)
  const ready = !loggedIn || !me.isPending
  const named = Boolean(me.data?.name)
  // Logged in on this phone, but the server no longer knows the login.
  const signedIn = loggedIn && me.data !== null
  if (loggedIn && me.error && me.data === undefined) return <Offline error={me.error} retry={me.refetch} />

  return (
    <>
      {/* Signed-in screens read your profile, so none open until it has loaded. */}
      {ready && <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.white }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !named}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && named}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="where" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="choose" />
          <Stack.Screen name="offer" />
          <Stack.Screen name="trip/[id]" />
          <Stack.Screen name="cab/[id]" />
          <Stack.Screen name="chats/index" />
          <Stack.Screen name="chats/[id]" />
          <Stack.Screen name="chats/group/[group]" />
          <Stack.Screen name="person/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="edit" />
        </Stack.Protected>
      </Stack>}
      {signedIn && named && <LoggedIn />}
      {!opened && <Opening ready={ready} onDone={() => setOpened(true)} />}
    </>
  )
}

function LoggedIn() {
  useLive()
  useAlerts()
  return <Popup />
}

const Offline = ({ error, retry }) => (
  <SafeAreaView style={{ flex: 1, justifyContent: 'center', gap: 16, padding: 24 }}>
    <Title>Can’t reach Saath</Title>
    <Txt soft>{error.message}</Txt>
    <Button onPress={() => retry()}>Try again</Button>
  </SafeAreaView>
)
