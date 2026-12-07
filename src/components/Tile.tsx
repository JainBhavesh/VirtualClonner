import React from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { Surface, TouchableRipple, useTheme } from 'react-native-paper';

type Tone = 'low' | 'high' | 'primary' | 'secondary' | 'tertiary';

interface Props {
  children: React.ReactNode;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
  onPress?(): void;
  accessibilityLabel?: string;
}

/** Material 3 container: large rounded corners on a tonal surface. */
export function Tile({
  children,
  tone = 'low',
  style,
  onPress,
  accessibilityLabel,
}: Props) {
  const { colors } = useTheme();
  const backgroundColor = {
    low: colors.elevation.level1,
    high: colors.elevation.level3,
    primary: colors.primaryContainer,
    secondary: colors.secondaryContainer,
    tertiary: colors.tertiaryContainer,
  }[tone];
  return (
    <Surface
      elevation={0}
      style={[styles.tile, { backgroundColor }, style]}
    >
      {onPress ? (
        <TouchableRipple
          onPress={onPress}
          borderless
          style={styles.ripple}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
        >
          <>{children}</>
        </TouchableRipple>
      ) : (
        children
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 24, overflow: 'hidden' },
  ripple: { borderRadius: 24 },
});
