import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useMe, useSend } from './api.js'
import PlaceSearch from './PlaceSearch.js'
import { color, font } from './theme.js'
import { BackButton, Button, Chip, Problem, Title, Txt } from './ui.js'

export const INTENTS = {
  job: 'Looking for a job',
  refer: 'Open to giving referrals',
  mentor: 'Happy to mentor',
  cofounder: 'Looking for co-founders',
  industry: 'Meeting people in my industry',
  connect: 'Making professional connections',
}

// The profile, for someone new (only the first part) or someone changing it.
export default function ProfileForm({ isNew }) {
  const { data: me } = useMe()
  const send = useSend()
  const [form, setForm] = useState(() => ({
    name: me.name ?? '', phone: me.phone ?? '', workStatus: me.workStatus ?? 'working', company: me.company ?? '', role: me.role ?? '',
    targetRoles: me.targetRoles ?? '', experience: String(me.experience ?? 0), about: me.about ?? '', skills: me.skills ?? '',
    askMe: me.askMe ?? '', upiId: me.upiId ?? '', intents: me.intents ?? [],
  }))
  const [hub, setHub] = useState(me.location && { name: me.hub, lng: me.location.coordinates[0], lat: me.location.coordinates[1] })
  const [picking, setPicking] = useState(false)
  const set = (key) => (value) => setForm({ ...form, [key]: value })
  const toggle = (intent) => set('intents')(form.intents.includes(intent) ? form.intents.filter((one) => one !== intent) : [...form.intents, intent])
  const working = form.workStatus === 'working'

  const save = () => send.mutate(['/me', {
    ...form, experience: Number(form.experience) || 0, hub,
    // Kept as they are: the website edits these.
    interests: me.interests ?? '', links: me.links ?? [], resumePublic: me.resumePublic ?? false,
  }, 'PUT'], { onSuccess: () => !isNew && router.back() })

  const field = (key, label, props) => (
    <View style={{ gap: 6 }}>
      <Txt weight="bold" size={15}>{label}</Txt>
      <TextInput value={form[key]} onChangeText={set(key)} accessibilityLabel={label} placeholderTextColor={color.soft}
        style={[s.input, props?.multiline && { height: 96, paddingTop: 14, textAlignVertical: 'top' }]} {...props} />
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          {!isNew && <View style={{ marginLeft: -10 }}><BackButton /></View>}
          <View style={{ gap: 8 }}>
            <Title size={30}>{isNew ? 'Tell people who you are' : 'Edit your profile'}</Title>
            {isNew && <Txt soft>People going your way see your name, work and workplace. Your number and email stay private.</Txt>}
          </View>
          {field('name', 'Your name', { autoComplete: 'name', maxLength: 60 })}
          {field('phone', 'Mobile number', { keyboardType: 'phone-pad', autoComplete: 'tel', maxLength: 10, placeholder: '98xxxxxxxx' })}
          <View style={{ gap: 8 }}>
            <Txt weight="bold" size={15}>Right now, you’re</Txt>
            <View style={s.chips}>
              <Chip label="Working" on={working} onPress={() => set('workStatus')('working')} />
              <Chip label="Looking for work" on={!working} onPress={() => set('workStatus')('looking')} />
            </View>
          </View>
          {working ? (
            <>
              {field('company', 'Company (optional)', { autoComplete: 'organization', maxLength: 80 })}
              {field('role', 'Job title (optional)', { maxLength: 80 })}
            </>
          ) : (
            <>
              {field('targetRoles', 'Jobs you want (optional)', { maxLength: 120 })}
              {field('experience', 'Years of experience (optional)', { keyboardType: 'decimal-pad', maxLength: 4 })}
            </>
          )}
          <View style={{ gap: 6 }}>
            <Txt weight="bold" size={15}>{working ? 'Where you work' : 'Where you’d like to work'}</Txt>
            {hub && !picking ? (
              <Chip icon="pin" label={hub.name.split(',')[0]} onPress={() => setPicking(true)} />
            ) : (
              <PlaceSearch label="Search for an office or tech park" value={hub} onPick={(place) => { setHub(place); setPicking(false) }} />
            )}
          </View>
          {!isNew && (
            <>
              <View style={{ gap: 8 }}>
                <Txt weight="bold" size={15}>Here for</Txt>
                <View style={s.chips}>
                  {Object.entries(INTENTS).map(([key, label]) => <Chip key={key} label={label} on={form.intents.includes(key)} onPress={() => toggle(key)} />)}
                </View>
              </View>
              {field('askMe', 'Ask me about (optional)', { maxLength: 120 })}
              {field('skills', 'Skills (optional)', { maxLength: 200, placeholder: 'React, SQL, Testing' })}
              {field('about', 'About you (optional)', { maxLength: 300, multiline: true })}
              {field('upiId', 'UPI ID, to be paid for seats (optional)', { autoCapitalize: 'none', maxLength: 60, placeholder: 'name@bank' })}
            </>
          )}
          {send.error && <Problem>{send.error.message}</Problem>}
          <Button busy={send.isPending} disabled={form.name.trim().length < 2 || !hub} onPress={save}>{isNew ? 'Continue' : 'Save'}</Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  page: { padding: 24, gap: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { height: 52, paddingHorizontal: 14, borderWidth: 1.5, borderColor: color.line, borderRadius: 14, fontFamily: font.medium, fontSize: 16, color: color.ink },
})
