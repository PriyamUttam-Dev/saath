import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useGet, useMe } from '../../../api.js'
import { formatDay } from '../../../format.js'
import Thread from '../../../Thread.js'
import { Txt } from '../../../ui.js'

// Everyone going together in one car or cab, on one day.
export default function Group() {
  const { group } = useLocalSearchParams()
  const { data: me } = useMe()
  const chat = useGet(`/chats/group/${group}`)
  const members = chat.data?.members ?? []
  const name = (id) => members.find((person) => person._id === id)?.name.split(' ')[0] ?? 'Someone who left'
  return (
    <Thread chat={chat} sendTo={`/chats/group/${group}`} names={name} header={({ title, date, cab }) => (
      <Pressable accessibilityRole="button" disabled={!cab} onPress={() => router.push(`/cab/${cab}`)} style={{ flex: 1 }}>
        <View>
          <Txt weight="bold" size={16} numberOfLines={1}>{title}</Txt>
          <Txt soft size={13} numberOfLines={1}>
            {formatDay(date)}: {members.filter((person) => person._id !== me._id).map((person) => person.name.split(' ')[0]).join(', ')} and you
          </Txt>
        </View>
      </Pressable>
    )} />
  )
}
