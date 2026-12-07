import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import Animated, { SlideInUp, SlideOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { openUrl } from './alerts.js'
import { socket } from './live.js'
import { color, font, shadow } from './theme.js'
import { Icon } from './ui.js'

// An alert pops up inside the open app, so nobody has to watch the bell. It leaves by itself after a few seconds.
export default function Popup() {
  const [alert, setAlert] = useState(null)
  const { top } = useSafeAreaInsets()
  useEffect(() => {
    const show = (message) => setAlert({ ...message, key: Date.now() })
    socket.on('alert', show)
    return () => { socket.off('alert', show) }
  }, [])
  useEffect(() => {
    if (!alert) return
    const gone = setTimeout(() => setAlert(null), 6000)
    return () => clearTimeout(gone)
  }, [alert])
  if (!alert) return null
  return (
    <Animated.View key={alert.key} entering={SlideInUp.duration(250)} exiting={SlideOutUp.duration(200)} style={[s.box, { top: top + 8 }]} accessibilityLiveRegion="polite">
      <Pressable style={s.open} accessibilityRole="button" onPress={() => { setAlert(null); openUrl(alert.url) }}>
        <Icon name="bell" size={22} stroke={color.white} />
        <Text style={s.text} numberOfLines={3}>{alert.text}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => setAlert(null)} style={s.close}>
        <Icon name="close" size={20} stroke={color.white} />
      </Pressable>
    </Animated.View>
  )
}

const s = StyleSheet.create({
  box: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: color.ink, ...shadow },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  text: { flex: 1, fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: color.white },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
})
