import React from 'react';
import { StyleSheet } from 'react-native';
import { Avatar } from 'react-native-paper';

interface Props {
  icon?: string;
  label: string;
  size?: number;
}

/** App icon from a native data URI, with a text fallback. */
export function AppIcon({ icon, label, size = 44 }: Props) {
  if (icon) {
    return (
      <Avatar.Image
        size={size}
        source={{ uri: icon }}
        style={styles.transparent}
      />
    );
  }
  return (
    <Avatar.Text size={size} label={label.slice(0, 1).toUpperCase() || '?'} />
  );
}

const styles = StyleSheet.create({
  transparent: { backgroundColor: 'transparent' },
});
