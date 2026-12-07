import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useGet } from '../../api.js'
import { formatWork } from '../../format.js'
import Thread from '../../Thread.js'
import { Initials, Txt } from '../../ui.js'

export default function Chat() {
  const { id } = useLocalSearchParams()
  const chat = useGet(`/chats/${id}`)
  return (
    <Thread chat={chat} sendTo={`/chats/${id}`} header={({ person }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`${person.name}’s profile`} onPress={() => router.push(`/person/${person._id}`)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Initials person={person} size={40} />
        <View style={{ flex: 1 }}>
          <Txt weight="bold" size={16} numberOfLines={1}>{person.name}</Txt>
          <Txt soft size={13} numberOfLines={1}>{formatWork(person)} (not verified)</Txt>
        </View>
      </Pressable>
    )} />
  )
}
