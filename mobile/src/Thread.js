import { useRef, useState } from 'react'
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useMe, useSend } from './api.js'
import { color, font } from './theme.js'
import { BackButton, Icon, Loading, Problem, Txt } from './ui.js'

// A conversation: newest at the bottom, the box to write in below it.
// New messages arrive through the live connection, which refreshes the chat.
export default function Thread({ chat, sendTo, header, names }) {
  const { data: me } = useMe()
  const send = useSend()
  const [text, setText] = useState('')
  const list = useRef(null)
  const submit = () => text.trim() && send.mutate([sendTo, { text: text.trim() }], { onSuccess: () => setText('') })
  const messages = chat.data?.messages ?? []

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={s.head}>
          <BackButton />
          {chat.data && header(chat.data)}
        </View>
        {chat.isPending && <Loading />}
        {chat.error && <View style={{ padding: 20 }}><Problem>{chat.error.message}</Problem></View>}
        {chat.data && (
          <FlatList ref={list} data={messages} keyExtractor={(m) => m._id} contentContainerStyle={s.list}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={<Txt soft style={{ textAlign: 'center', padding: 24 }}>No messages yet. Say hello.</Txt>}
            renderItem={({ item, index }) => {
              const mine = item.from === me._id
              const showName = names && !mine && messages[index - 1]?.from !== item.from
              return (
                <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                  {showName && <Txt weight="bold" size={13} style={{ color: color.pink }}>{names(item.from)}</Txt>}
                  <Txt size={16} style={mine && { color: color.white }}>{item.text}</Txt>
                </View>
              )
            }} />
        )}
        {send.error && <View style={{ paddingHorizontal: 16 }}><Problem>{send.error.message}</Problem></View>}
        <View style={s.write}>
          <TextInput value={text} onChangeText={setText} placeholder="Write a message" placeholderTextColor={color.soft} accessibilityLabel="Message"
            maxLength={1000} multiline style={s.input} />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!text.trim() || send.isPending} onPress={submit}
            style={[s.send, (!text.trim() || send.isPending) && { opacity: 0.5 }]}>
            <Icon name="send" size={22} stroke={color.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: color.edge },
  list: { padding: 16, gap: 6, flexGrow: 1, justifyContent: 'flex-end' },
  bubble: { maxWidth: '80%', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: color.ink, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: color.tint, borderBottomLeftRadius: 6 },
  write: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: color.edge },
  input: { flex: 1, minHeight: 48, maxHeight: 120, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 13, borderRadius: 24, backgroundColor: color.tint, fontFamily: font.regular, fontSize: 16, color: color.ink },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
})
