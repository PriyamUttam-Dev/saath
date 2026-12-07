import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { color, font, shadow } from '../theme.js'
import { Button, Icon, Title, Txt } from '../ui.js'

const SLIDES = [
  ['Share the ride to work', 'Find a seat with someone already driving your way, or split a cab. Pay them by UPI after the ride.'],
  ['Meet people going your way', 'Professionals who work near you, at your office or on your route. Connect, chat and call.'],
  ['Ask for a referral', 'Send your resume to someone at the company you want to join, and follow it step by step.'],
]

// Three short slides about what Saath does. Everything shown is an illustration, not a real person.
export default function Welcome() {
  const [at, setAt] = useState(0)
  const last = at === SLIDES.length - 1
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={['bottom']}>
      <View style={s.art}>
        <SafeAreaView edges={['top']} style={s.skip}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/login')} hitSlop={8} style={{ padding: 12 }}>
            <Txt weight="bold" size={16}>Skip</Txt>
          </Pressable>
        </SafeAreaView>
        <Animated.View key={at} entering={FadeInDown.duration(400)}>
          {at === 0 && <Route />}
          {at === 1 && <People />}
          {at === 2 && <Referral />}
        </Animated.View>
      </View>
      <View style={s.copy}>
        <Title size={30}>{SLIDES[at][0]}</Title>
        <Txt soft style={{ lineHeight: 25 }}>{SLIDES[at][1]}</Txt>
        <View style={{ flex: 1 }} />
        <View style={s.foot}>
          <View style={s.dots} accessibilityLabel={`Slide ${at + 1} of ${SLIDES.length}`}>
            {SLIDES.map((_, i) => (
              <Animated.View key={i} layout={LinearTransition.duration(250)} style={[s.dot, i === at && s.on]} />
            ))}
          </View>
          <Button icon={last ? undefined : 'arrow'} onPress={() => (last ? router.push('/login') : setAt(at + 1))}>
            {last ? 'Get started' : 'Next'}
          </Button>
        </View>
      </View>
    </SafeAreaView>
  )
}

const Route = () => (
  <View style={s.tile}>
    <Svg width={280} height={280} viewBox="0 0 300 300">
      <Path d="M-10 90 L310 50 M60 -10 L90 310 M-10 220 L310 200 M220 -10 L200 310" stroke="#fff" strokeWidth={10} fill="none" />
      <Path d="M70 250 L85 120 L210 105 L225 40" stroke={color.ink} strokeWidth={9} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d="M70 250 L85 120 L210 105 L225 40" stroke={color.pink} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={70} cy={250} r={9} fill="#fff" stroke={color.ink} strokeWidth={4} />
      <Rect x={216} y={31} width={18} height={18} rx={4} fill={color.pink} stroke="#fff" strokeWidth={3} />
    </Svg>
    <View style={[s.label, { left: 100, top: 150 }]}><Text style={s.labelText}>₹82 a seat</Text></View>
  </View>
)

const People = () => (
  <View style={{ alignItems: 'center', gap: 22 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {['AM', 'You', 'KS'].map((who, i) => (
        <View key={who} style={{ flexDirection: 'row', alignItems: 'center' }}>
          {i > 0 && <View style={{ width: 36, height: 5, backgroundColor: color.pink }} />}
          <View style={[s.face, who === 'You' && { backgroundColor: color.pink }]}><Text style={s.faceText}>{who}</Text></View>
        </View>
      ))}
    </View>
    <View style={[s.person, shadow]}>
      <Txt weight="bold" size={16}>Product designer</Txt>
      <Txt soft size={14}>Works 0.6 km from you</Txt>
      <View style={s.pinkTag}><Text style={s.pinkTagText}>Happy to mentor</Text></View>
    </View>
  </View>
)

const Referral = () => (
  <View style={[s.person, shadow, { width: 280, padding: 22, gap: 0 }]}>
    <Txt weight="bold" style={{ marginBottom: 12 }}>Referral for Frontend engineer</Txt>
    {['Asked', 'Accepted', 'Referred', 'Hired'].map((step, i) => (
      <View key={step} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 44 }}>
        <View style={[s.step, i < 3 && { backgroundColor: color.pink, borderColor: color.pink }]}>
          {i < 3 && <Icon name="check" size={12} stroke="#fff" width={4} />}
        </View>
        <Txt weight={i === 2 ? 'heavy' : 'medium'} soft={i === 3} size={16}>{step}</Txt>
      </View>
    ))}
  </View>
)

const s = StyleSheet.create({
  art: { height: '55%', alignItems: 'center', justifyContent: 'center', backgroundColor: color.tint, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
  skip: { position: 'absolute', top: 0, right: 8 },
  copy: { flex: 1, gap: 12, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 20 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.line },
  on: { width: 24, backgroundColor: color.pink },
  tile: { width: 280, height: 280, borderRadius: 28, backgroundColor: '#e2ebe6', overflow: 'hidden' },
  label: { position: 'absolute', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#fff', ...shadow },
  labelText: { fontFamily: font.heavy, fontSize: 15, color: color.ink },
  face: { width: 64, height: 64, borderRadius: 32, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  faceText: { fontFamily: font.bold, fontSize: 20, color: '#fff' },
  person: { width: 280, padding: 14, gap: 6, borderRadius: 18, backgroundColor: '#fff' },
  pinkTag: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: color.pinkTint },
  pinkTagText: { fontFamily: font.semibold, fontSize: 13, color: color.pinkDeep },
  step: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
})
