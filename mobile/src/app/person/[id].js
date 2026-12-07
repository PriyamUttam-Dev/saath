import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGet, useMe, useSend } from '../../api.js'
import { formatWork, splitList } from '../../format.js'
import { INTENTS } from '../../ProfileForm.js'
import { color, font } from '../../theme.js'
import { Action, BackButton, Button, Icon, Initials, Loading, Problem, Tag, Title, Txt } from '../../ui.js'

const STATUS = { sent: 'Waiting for a reply', accepted: 'Accepted', declined: 'Declined', referred: 'Referred' }

// Everything someone shares, as stops down a route.
export default function Person() {
  const { id } = useLocalSearchParams()
  const { data: me } = useMe()
  const person = useGet(`/people/${id}`)
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={{ marginLeft: -10 }}><BackButton /></View>
        {person.isPending && <Loading />}
        {person.error && <Problem>{person.error.message}</Problem>}
        {person.data && <Profile me={me} person={person.data} />}
      </ScrollView>
    </SafeAreaView>
  )
}

function Profile({ me, person }) {
  const mine = splitList(`${me.skills ?? ''},${me.interests ?? ''}`).map((item) => item.toLowerCase())
  const shared = splitList(`${person.skills ?? ''},${person.interests ?? ''}`).filter((item) => mine.includes(item.toLowerCase()))
  const connect = `/people/${person._id}/connect`
  const links = (person.links ?? []).filter((link) => link?.url)
  const stops = [
    ['Here for', person.intents?.length > 0 && <Tags items={person.intents.map((intent) => INTENTS[intent]).filter(Boolean)} />],
    ['Ask me about', person.askMe && <Txt>{person.askMe}</Txt>],
    ['About', person.about && <Txt>{person.about}</Txt>],
    ['Looking for', person.targetRoles && <Txt>{person.targetRoles}</Txt>],
    ['Experience', person.experience > 0 && <Txt>{person.experience} {person.experience === 1 ? 'year' : 'years'}</Txt>],
    ['Skills', person.skills && <Tags items={splitList(person.skills)} shared={shared} />],
    ['What I like', person.interests && <Tags items={splitList(person.interests)} shared={shared} />],
    ['Find me on', links.length > 0 && (
      <View style={{ gap: 6 }}>
        {links.map(({ app, url }) => (
          <Pressable key={url} accessibilityRole="link" onPress={() => Linking.openURL(url)} style={s.link}>
            <Txt weight="bold" size={15}>{app}</Txt>
            <Txt soft size={14} numberOfLines={1} style={{ flex: 1 }}>{url.replace(/^https:\/\/(www\.)?/, '')}</Txt>
            <Icon name="next" size={18} stroke={color.soft} />
          </Pressable>
        ))}
      </View>
    )],
  ].filter(([, content]) => content)

  return (
    <>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Initials person={person} size={96} />
        <Title size={26} style={{ textAlign: 'center' }}>{person.name}</Title>
        <Txt soft style={{ textAlign: 'center' }}>{formatWork(person)} (not verified)</Txt>
        {person.hub ? <Txt soft size={14}>{person.hub}</Txt> : null}
        {person.connection === 'received' && <Tag pink>{person.name.split(' ')[0]} wants to connect with you</Tag>}
        {shared.length > 0 && <Tag pink>You have {shared.join(' and ')} in common</Tag>}
      </View>
      <View style={{ gap: 10 }}>
        {(person.canChat ?? person.connection === 'connected') && <Button icon="chats" onPress={() => router.push(`/chats/${person._id}`)}>Message</Button>}
        {person.connection === 'sent' && <Txt soft style={{ textAlign: 'center' }}>Request sent</Txt>}
        {person.connection === 'none' && <Action to={connect}>Connect</Action>}
        {person.connection === 'received' && <Action to={connect} onDone={() => router.push(`/chats/${person._id}`)}>Accept request</Action>}
        {person.workStatus === 'working' && <AskReferral person={person} />}
      </View>
      {stops.length ? (
        <View>
          {stops.map(([title, content], i) => (
            <View key={title} style={{ flexDirection: 'row', gap: 14 }}>
              <View style={{ alignItems: 'center', width: 14 }}>
                <View style={s.stop} />
                {i < stops.length - 1 && <View style={s.track} />}
              </View>
              <View style={{ flex: 1, gap: 6, paddingBottom: 20 }}>
                <Txt weight="bold" size={15} soft>{title}</Txt>
                {content}
              </View>
            </View>
          ))}
        </View>
      ) : <Txt soft>{person.name} hasn’t added more about themselves yet.</Txt>}
      <Safety person={person} />
    </>
  )
}

const Tags = ({ items, shared = [] }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
    {items.map((item) => <Tag key={item} pink={shared.includes(item)}>{item}</Tag>)}
  </View>
)

function AskReferral({ person }) {
  const send = useSend()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState('')
  const [note, setNote] = useState('')
  const asked = person.asked
  if (asked && ['sent', 'accepted', 'referred'].includes(asked.status)) {
    return <Txt soft style={{ textAlign: 'center' }}>You asked for a referral for {asked.role}. {STATUS[asked.status]}.</Txt>
  }
  if (send.isSuccess) return <Txt weight="bold" style={{ textAlign: 'center' }}>Sent. See it under Network, Referrals.</Txt>
  if (!open) return <Button kind="plain" onPress={() => setOpen(true)}>Ask for a referral</Button>
  return (
    <View style={s.form}>
      <TextInput value={role} onChangeText={setRole} placeholder="Job you want" placeholderTextColor={color.soft} maxLength={100} autoFocus accessibilityLabel="Job you want" style={s.input} />
      <TextInput value={note} onChangeText={setNote} placeholder="Note (optional)" placeholderTextColor={color.soft} maxLength={500} multiline accessibilityLabel="Note"
        style={[s.input, { height: 96, paddingTop: 14, textAlignVertical: 'top' }]} />
      <Txt soft size={14}>{person.name} will be able to open your resume, if you added one on the website.</Txt>
      {send.error && <Problem>{send.error.message}</Problem>}
      <Button busy={send.isPending} disabled={role.trim().length < 2} onPress={() => send.mutate(['/referrals', { to: person._id, role, note }])}>Send request</Button>
      <Button kind="plain" onPress={() => setOpen(false)}>Cancel</Button>
    </View>
  )
}

function Safety({ person }) {
  const send = useSend()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  if (!open) return <Button kind="quiet" small onPress={() => setOpen(true)}>Report or block</Button>
  return (
    <View style={s.form}>
      {send.isSuccess ? <Txt weight="bold">Thanks. An admin will look at it.</Txt> : (
        <>
          <TextInput value={reason} onChangeText={setReason} placeholder="What happened?" placeholderTextColor={color.soft} maxLength={500} multiline
            accessibilityLabel="What happened?" style={[s.input, { height: 96, paddingTop: 14, textAlignVertical: 'top' }]} />
          {send.error && <Problem>{send.error.message}</Problem>}
          <Button kind="ink" busy={send.isPending} disabled={reason.trim().length < 5} onPress={() => send.mutate([`/people/${person._id}/report`, { reason }])}>Send report</Button>
        </>
      )}
      <Action kind="danger" to={`/people/${person._id}/block`} onDone={() => router.back()}
        confirm={`Block ${person.name}? You won’t see each other or be able to chat.`}>Block {person.name.split(' ')[0]}</Action>
    </View>
  )
}

const s = StyleSheet.create({
  page: { padding: 20, gap: 22, paddingBottom: 40 },
  stop: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: color.pink, backgroundColor: color.white, marginTop: 4 },
  track: { flex: 1, width: 3, backgroundColor: color.pink, opacity: 0.35 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  form: { gap: 10, padding: 16, borderRadius: 18, backgroundColor: color.tint },
  input: { height: 52, paddingHorizontal: 14, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, fontFamily: font.medium, fontSize: 16, color: color.ink, backgroundColor: color.white },
})
