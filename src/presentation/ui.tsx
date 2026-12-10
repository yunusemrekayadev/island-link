import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsland } from './runtime';

export function Page({ children, home = false }: { children: ReactNode; home?: boolean }) {
  const { colors } = useIsland();
  return <SafeAreaView edges={home ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'bottom']}
    style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  </SafeAreaView>;
}

export function Heading({ children, big = false }: { children: ReactNode; big?: boolean }) {
  const { colors } = useIsland();
  return <Text accessibilityRole="header" style={[big ? styles.heroText : styles.heading, { color: colors.text }]}>
    {children}
  </Text>;
}

export function Body({ children, bold = false }: { children: ReactNode; bold?: boolean }) {
  const { colors } = useIsland();
  return <Text style={[styles.body, { color: bold ? colors.text : colors.muted, fontWeight: bold ? '700' : '400' }]}>
    {children}
  </Text>;
}

export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors } = useIsland();
  return <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
    {children}
  </View>;
}

export function Button({ children, onPress, primary, selected, disabled, testID }: {
  children: string; onPress: () => void; primary?: boolean; selected?: boolean; disabled?: boolean; testID?: string;
}) {
  const { colors } = useIsland();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} testID={testID}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [
      styles.button, {
        opacity: disabled ? 0.5 : pressed ? 0.77 : 1,
        borderColor: primary || selected ? colors.primary : colors.border,
        backgroundColor: primary ? colors.primary : selected ? colors.secondary : colors.surface,
      },
    ]}>
    <Text style={[styles.buttonText, { color: primary ? colors.onPrimary : colors.text }]}>{children}</Text>
  </Pressable>;
}

export function Input(props: TextInputProps & { label: string }) {
  const { colors } = useIsland();
  const { label, ...input } = props;
  return <View style={{ gap: 6 }}>
    <Body bold>{label}</Body>
    <TextInput {...input} accessibilityLabel={label} placeholderTextColor={colors.muted}
      style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface }]} />
  </View>;
}

export function Notice({ children }: { children: ReactNode }) {
  const { colors } = useIsland();
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={[styles.body, { color: colors.danger, fontWeight: '600' }]}>{children}</Text>;
}

export function Busy() {
  const { colors, l } = useIsland();
  return <ActivityIndicator accessibilityLabel={l.loading} color={colors.primary} style={{ padding: 12 }} />;
}

export const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 30, gap: 14 },
  heroText: { fontFamily: 'serif', fontSize: 51, lineHeight: 57, fontWeight: '700', letterSpacing: -1.7 },
  heading: { fontFamily: 'serif', fontSize: 26, lineHeight: 32, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  panel: { gap: 10, borderWidth: 1, borderRadius: 21, padding: 16 },
  button: { borderWidth: 1, borderRadius: 21, minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 15 },
  buttonText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  input: { borderRadius: 12, borderWidth: 1, minHeight: 48, paddingVertical: 8, paddingHorizontal: 11, fontSize: 16 },
});
