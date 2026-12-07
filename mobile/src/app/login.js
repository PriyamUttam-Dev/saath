import * as WebBrowser from 'expo-web-browser'
import { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, logIn, SITE } from '../api.js'
import { color, font } from '../theme.js'
import { BackButton, Button, Problem, Title, Txt } from '../ui.js'

// Sign in with a 6-digit code sent by email. A new email gets an account with the same code.
export default function Login() {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState(null)
  const [code, setCode] = useState('')
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const box = useRef(null)

  useEffect(() => {
    if (wait <= 0) return
    const tick = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(tick)
  }, [wait])

  const run = (work) => async () => {
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch (err) {
      setProblem(err.message)
    } finally {
      setBusy(false)
    }
  }
  const send = run(async () => {
    const address = email.trim().toLowerCase()
    const sent = await api('/login/code', { email: address })
    setSentTo(address)
    setCode(sent.testCode ?? '')
    setWait(sent.wait ?? 30)
  })
  const verify = run(() => logIn(sentTo, code))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.top}>
          <BackButton onPress={sentTo ? () => { setSentTo(null); setProblem('') } : undefined} />
          <Text style={s.brand} accessibilityLanguage="hi">साथ</Text>
        </View>
        {!sentTo ? (
          <View style={s.body}>
            <View style={{ gap: 8 }}>
              <Title size={32}>Sign in to Saath</Title>
              <Txt soft>We’ll email you a 6-digit code. There’s no password to remember.</Txt>
            </View>
            <View style={{ gap: 6 }}>
              <Txt weight="bold" size={15} nativeID="email">Work or personal email</Txt>
              <TextInput accessibilityLabelledBy="email" value={email} onChangeText={setEmail} placeholder="you@company.com" placeholderTextColor={color.soft}
                autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="send"
                onSubmitEditing={send} style={s.input} />
            </View>
            {problem ? <Problem>{problem}</Problem> : null}
            <Button busy={busy} disabled={!email.includes('@')} onPress={send}>Send code</Button>
            <View style={{ flex: 1 }} />
            <Txt soft size={13} style={{ textAlign: 'center' }}>
              By continuing you agree to Saath’s <Text style={s.link} onPress={() => WebBrowser.openBrowserAsync(`${SITE}/privacy`)}>Terms and Privacy policy</Text>.
            </Txt>
          </View>
        ) : (
          <View style={s.body}>
            <View style={{ gap: 8 }}>
              <Title size={32}>Check your email</Title>
              <Txt soft>Enter the code we sent to {sentTo}. Check spam if it isn’t there in a minute.</Txt>
            </View>
            {/* One real field behind six boxes, so paste and the phone's code autofill both work. */}
            <Pressable onPress={() => box.current?.focus()} accessible={false}>
              <View style={s.cells}>
                {Array.from({ length: 6 }, (_, i) => (
                  <View key={i} style={[s.cell, i === Math.min(code.length, 5) && s.cellOn]}>
                    <Text style={s.digit}>{code[i] ?? ''}</Text>
                  </View>
                ))}
              </View>
              <TextInput ref={box} value={code} onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                accessibilityLabel="6-digit code" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                autoFocus maxLength={6} style={s.hidden} onSubmitEditing={verify} caretHidden />
            </Pressable>
            {wait > 0 ? (
              <Txt soft size={15}>Send a new code in <Text style={{ fontFamily: font.bold, color: color.ink }}>0:{String(wait).padStart(2, '0')}</Text></Txt>
            ) : (
              <Button kind="quiet" small style={{ alignSelf: 'flex-start' }} onPress={send}>Send a new code</Button>
            )}
            {problem ? <Problem>{problem}</Problem> : null}
            <Button busy={busy} disabled={code.length < 6} onPress={verify}>Verify and continue</Button>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 24, paddingBottom: 20, gap: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: -10, paddingTop: 8 },
  brand: { fontFamily: font.hindi, fontSize: 30, lineHeight: 42, color: color.pink },
  body: { flex: 1, gap: 20 },
  input: { height: 56, paddingHorizontal: 16, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, fontFamily: font.medium, fontSize: 17, color: color.ink },
  link: { fontFamily: font.bold, color: color.ink, textDecorationLine: 'underline' },
  cells: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, height: 60, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cellOn: { borderColor: color.ink },
  digit: { fontFamily: font.heavy, fontSize: 26, color: color.ink },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
})
