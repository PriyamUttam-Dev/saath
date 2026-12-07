import { router } from 'expo-router'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet } from '../../api.js'
import { formatDay } from '../../format.js'
import { color, font } from '../../theme.js'
import { BackButton, Button, Initials, Loading, Problem, Title, Txt } from '../../ui.js'

export default function Chats() {
  const chats = useGet('/chats')
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <View style={s.top}><BackButton /><Title size={24}>Chats</Title></View>
      {chats.isPending && <Loading />}
      {chats.error && <View style={{ padding: 20 }}><Problem>{chats.error.message}</Problem></View>}
      <FlatList data={chats.data} keyExtractor={(chat) => chat.group?.id ?? chat.person._id} contentContainerStyle={{ paddingBottom: 24 }}
        onRefresh={chats.refetch} refreshing={chats.isRefetching}
        ListEmptyComponent={chats.data && (
          <View style={{ padding: 20, gap: 12 }}>
            <Txt soft>Connect with someone to start a chat.</Txt>
            <Button onPress={() => router.navigate('/network')}>Find people</Button>
          </View>
        )}
        renderItem={({ item: { person, group, last, unread } }) => (
          <Pressable accessibilityRole="button" style={({ pressed }) => [s.row, pressed && { backgroundColor: color.tint }]}
            onPress={() => router.push(group ? `/chats/group/${group.id}` : `/chats/${person._id}`)}>
            {group ? (
              <View style={s.faces}>{group.members.slice(0, 2).map((one, i) => <View key={one._id} style={{ marginLeft: i ? -18 : 0 }}><Initials person={one} size={36} /></View>)}</View>
            ) : <Initials person={person} size={50} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight="bold" size={16} numberOfLines={1}>{group ? group.title : person.name}</Txt>
              <Txt soft={!unread} weight={unread ? 'semibold' : 'regular'} size={14} numberOfLines={1}>
                {last ?? (group ? `Everyone going together on ${formatDay(group.date)}` : 'Say hello')}
              </Txt>
            </View>
            {unread > 0 && <View style={s.unread} accessibilityLabel={`${unread} unread`}><Text style={s.unreadText}>{unread}</Text></View>}
          </Pressable>
        )} />
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  faces: { width: 50, flexDirection: 'row', alignItems: 'center' },
  unread: { minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontFamily: font.bold, fontSize: 12, color: color.white },
})
