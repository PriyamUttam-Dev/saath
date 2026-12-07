import { useEffect, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { color, font } from './theme.js'

const AnimatedPath = Animated.createAnimatedComponent(Path)
const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const LENGTH = 220
const ease = Easing.bezier(0.16, 1, 0.3, 1)

// The opening screen: the route line draws itself and picks up three stops, the way Saath joins people.
// It stays until the app knows who you are, then fades into the first screen.
export default function Opening({ ready, onDone }) {
  const still = useReducedMotion()
  const drawn = useSharedValue(still ? 1 : 0)
  const shown = useSharedValue(1)
  const [played, setPlayed] = useState(still)

  useEffect(() => {
    if (still) return
    drawn.value = withDelay(200, withTiming(1, { duration: 1200, easing: ease }, () => scheduleOnRN(setPlayed, true)))
  }, [still, drawn])
  useEffect(() => {
    if (ready && played) shown.value = withTiming(0, { duration: still ? 0 : 300 }, () => scheduleOnRN(onDone))
  }, [ready, played, still, shown, onDone])

  const line = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - drawn.value) }))
  // Each stop appears as the line reaches it.
  const grow = (at) => {
    'worklet'
    return { r: 8 * Math.min(1, Math.max(0, (drawn.value - at) * 6)) }
  }
  const stops = [useAnimatedProps(() => grow(0)), useAnimatedProps(() => grow(0.45)), useAnimatedProps(() => grow(0.83))]
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }))

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.screen, fade]} accessibilityLabel="Saath is opening" pointerEvents={ready && played ? 'none' : 'auto'}>
      <Text style={s.word} accessibilityLanguage="hi">साथ</Text>
      <Svg width={220} height={40} viewBox="0 0 220 40">
        <AnimatedPath d="M14 28 C 60 28, 70 12, 110 12 S 170 28, 206 28" stroke={color.route} strokeWidth={6} fill="none" strokeLinecap="round"
          strokeDasharray={LENGTH} animatedProps={line} />
        {[[14, 28], [110, 12], [206, 28]].map(([cx, cy], i) => (
          <AnimatedCircle key={cx} cx={cx} cy={cy} fill={color.ink} stroke={color.route} strokeWidth={4} animatedProps={stops[i]} />
        ))}
      </Svg>
      <Text style={s.line}>Good company, on the way to work</Text>
    </Animated.View>
  )
}

const s = StyleSheet.create({
  screen: { backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 40 },
  word: { fontFamily: font.hindi, fontSize: 112, lineHeight: 150, color: color.white },
  line: { fontFamily: font.regular, fontSize: 18, color: color.mist, textAlign: 'center' },
})
