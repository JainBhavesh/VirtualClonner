import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import type { AppInstance } from '../types';

export function statusLabel(
  instance: Pick<AppInstance, 'runtimeType' | 'status'>,
): string {
  if (instance.runtimeType === 'UNCONFIGURED') {
    return 'No copy yet';
  }
  switch (instance.status) {
    case 'RUNNING':
      return 'Opened';
    case 'STOPPED':
      return 'Stopped';
    case 'ERROR':
      return 'Error';
    default:
      return 'Copy ready';
  }
}

/** Compact tonal pill showing whether an instance has its isolated copy. */
export function StatusChip({
  instance,
  style,
}: {
  instance: Pick<AppInstance, 'runtimeType' | 'status'>;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const hasCopy = instance.runtimeType !== 'UNCONFIGURED';
  const error = instance.status === 'ERROR';
  const background = error
    ? colors.errorContainer
    : hasCopy
    ? colors.secondaryContainer
    : colors.surfaceVariant;
  const foreground = error
    ? colors.onErrorContainer
    : hasCopy
    ? colors.onSecondaryContainer
    : colors.onSurfaceVariant;
  return (
    <View style={[styles.chip, { backgroundColor: background }, style]}>
      <Icon
        source={
          error ? 'alert-circle' : hasCopy ? 'check-circle' : 'circle-outline'
        }
        size={14}
        color={foreground}
      />
      <Text variant="labelMedium" style={{ color: foreground }}>
        {statusLabel(instance)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
});
