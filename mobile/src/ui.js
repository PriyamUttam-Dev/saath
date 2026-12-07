import { router } from 'expo-router'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useSend } from './api.js'
import { color, font, shadow } from './theme.js'

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6h-6v6H4z',
  trips: 'M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M4 12h16',
  people: 'M9 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M2 20c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M19 15c2 1 3 3 3 5',
  chats: 'M4 4h16v13H10l-6 4z',
  you: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M4 21c0-4 3-6 8-6s8 2 8 6',
  bell: 'M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20.5a2.2 2.2 0 0 0 4 0',
  back: 'M20 12H4M11 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  arrow: 'M4 12h16M13 5l7 7-7 7',
  search: 'M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14M20 20l-4-4',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5',
  locate: 'M12 19a7 7 0 1 0 0-14a7 7 0 0 0 0 14M12 2v3M12 19v3M2 12h3M19 12h3M12 14a2 2 0 1 0 0-4a2 2 0 0 0 0 4',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  send: 'M4 12l16-8-6 16-2-6z',
  clock: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M12 7v5l3 2',
  car: 'M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M4 12h16',
  check: 'M5 12l5 5 9-10',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
}

export const Icon = ({ name, size = 24, stroke = color.ink, width = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICONS[name]} />
  </Svg>
)

// Body text in Anek Latin. Pass weight 'bold' etc. and size.
export function Txt({ style, weight = 'regular', size = 17, soft, children, ...props }) {
  return <Text style={[{ fontFamily: font[weight], fontSize: size, lineHeight: Math.round(size * 1.4), color: soft ? color.soft : color.ink }, style]} {...props}>{children}</Text>
}

// Headings are wide and heavy, like the website's.
export const Title = ({ size = 28, style, children, ...props }) => (
  <Text accessibilityRole="header" style={[{ fontFamily: font.wide, fontSize: size, lineHeight: Math.round(size * 1.15), color: color.ink }, style]} {...props}>{children}</Text>
)

const GROUNDS = ['#f6cfde', '#bcdccd', '#cfe0f0', '#f3dfae', '#dcd3ee']
export const initialsOf = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()

// Real people get their initials, so we never guess what someone looks like.
export function Initials({ person, size = 44, dark }) {
  const name = person?.name ?? ''
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? color.ink : GROUNDS[(name.charCodeAt(0) || 0) % GROUNDS.length] }}>
      <Text style={{ fontFamily: font.bold, fontSize: Math.round(size * 0.34), color: dark ? color.white : color.ink }}>{initialsOf(name)}</Text>
    </View>
  )
}

export function Button({ children, onPress, busy, disabled, kind = 'main', icon, style, small }) {
  const off = busy || disabled
  const look = KINDS[kind]
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.button, small && s.small, look.box, off && s.off, pressed && s.pressed, style]}>
      {busy ? <ActivityIndicator color={look.text.color} /> : (
        <>
          {icon && <Icon name={icon} size={small ? 18 : 20} stroke={look.text.color} />}
          <Text style={[s.buttonText, small && s.smallText, look.text]}>{children}</Text>
        </>
      )}
    </Pressable>
  )
}

const KINDS = {
  main: { box: { backgroundColor: color.pink }, text: { color: color.white } },
  plain: { box: { backgroundColor: color.tint }, text: { color: color.ink } },
  ink: { box: { backgroundColor: color.ink }, text: { color: color.white } },
  danger: { box: { backgroundColor: color.white, borderWidth: 1.5, borderColor: color.line }, text: { color: color.danger } },
  quiet: { box: { backgroundColor: 'transparent', paddingHorizontal: 4 }, text: { color: color.pink } },
}

// A button that sends one change, and says what went wrong if it fails.
export function Action({ to, body, method, confirm, onDone, children, ...props }) {
  const send = useSend()
  const run = () => send.mutate([to, body, method], { onSuccess: onDone })
  const press = () => (confirm ? Alert.alert(confirm, undefined, [{ text: 'No', style: 'cancel' }, { text: 'Yes', onPress: run }]) : run())
  return (
    <View style={{ gap: 6 }}>
      <Button busy={send.isPending} onPress={press} {...props}>{children}</Button>
      {send.error && <Problem>{send.error.message}</Problem>}
    </View>
  )
}

export const Problem = ({ children }) => <Txt accessibilityRole="alert" size={15} style={{ color: color.danger }}>{children}</Txt>

export const Chip = ({ label, on, onPress, icon }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
    style={[s.chip, on && { backgroundColor: color.ink, borderColor: color.ink }]}>
    {icon && <Icon name={icon} size={16} stroke={on ? color.white : color.ink} />}
    <Text style={[s.chipText, on && { color: color.white }]}>{label}</Text>
  </Pressable>
)

export const Tag = ({ children, pink }) => (
  <View style={[s.tag, pink && { backgroundColor: color.pinkTint }]}>
    <Text style={[s.tagText, pink && { color: color.pinkDeep }]}>{children}</Text>
  </View>
)

export const BackButton = ({ floating, onPress = () => router.back() }) => (
  <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} hitSlop={8}
    style={[s.back, floating && { backgroundColor: color.white, ...shadow }]}>
    <Icon name="back" size={22} width={2.2} />
  </Pressable>
)

export const Empty = ({ children }) => <Txt soft style={{ textAlign: 'center', paddingVertical: 28, paddingHorizontal: 12 }}>{children}</Txt>

export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>

export const Loading = () => <ActivityIndicator color={color.pink} style={{ padding: 28 }} accessibilityLabel="Loading" />

const s = StyleSheet.create({
  button: { minHeight: 56, borderRadius: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  small: { minHeight: 44, borderRadius: 12, paddingHorizontal: 16 },
  buttonText: { fontFamily: font.bold, fontSize: 17 },
  smallText: { fontSize: 15 },
  off: { opacity: 0.5 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.white },
  chipText: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  tag: { alignSelf: 'flex-start', height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: 'center', backgroundColor: color.tint },
  tagText: { fontFamily: font.semibold, fontSize: 13, color: color.ink },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: color.edge, backgroundColor: color.white, gap: 12 },
})
