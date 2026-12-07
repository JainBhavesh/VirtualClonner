import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';

interface Props {
  icon: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?(): void;
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View
        style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}
      >
        <Icon source={icon} size={40} color={colors.onSecondaryContainer} />
      </View>
      <Text variant="titleLarge" style={styles.center}>
        {title}
      </Text>
      {message ? (
        <Text
          variant="bodyMedium"
          style={[styles.center, { color: colors.onSurfaceVariant }]}
        >
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button mode="contained" onPress={onAction} style={styles.button}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  badge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  center: { textAlign: 'center' },
  button: { marginTop: 12 },
});
