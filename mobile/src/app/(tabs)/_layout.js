import { Tabs } from 'expo-router/js-tabs'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { color, font } from '../../theme.js'
import { Icon } from '../../ui.js'

const TABS = { index: ['Home', 'home'], rides: ['Rides', 'trips'], network: ['Network', 'people'], profile: ['Profile', 'you'] }

// Four places to go, like the website. The pink pill shows where you are.
function Bar({ state, navigation }) {
  const { bottom } = useSafeAreaInsets()
  return (
    <View style={[s.bar, { paddingBottom: bottom, height: 72 + bottom }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const [label, icon] = TABS[route.name]
        const on = state.index === i
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} style={s.tab}
            onPress={() => !on && navigation.navigate(route.name)}>
            <View style={[s.pill, on && { backgroundColor: color.pinkTint }]}>
              <Icon name={icon} size={22} stroke={on ? color.pink : color.soft} width={on ? 2.2 : 2} />
            </View>
            <Text style={[s.label, on && { fontFamily: font.bold, color: color.ink }]}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <Bar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="rides" />
      <Tabs.Screen name="network" />
      <Tabs.Screen name="profile" />
    </Tabs>
  )
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.edge, backgroundColor: color.white },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pill: { width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: font.medium, fontSize: 12, color: color.soft },
})
