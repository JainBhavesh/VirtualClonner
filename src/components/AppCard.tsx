import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import type { InstalledApp } from '../types';
import { AppIcon } from './AppIcon';
import { Tile } from './Tile';

interface Props {
  app: InstalledApp;
  instanceCount: number;
  busy?: boolean;
  onAddInstance(app: InstalledApp): void;
}

function AppCardComponent({ app, instanceCount, busy, onAddInstance }: Props) {
  return (
    <Tile style={styles.card}>
      <View style={styles.row}>
        <AppIcon icon={app.icon} label={app.appName} size={44} />
        <View style={styles.text}>
          <Text variant="titleMedium" numberOfLines={1}>
            {app.appName}
          </Text>
          <Text variant="bodySmall" numberOfLines={1} style={styles.muted}>
            {instanceCount > 0
              ? `${instanceCount} instance${instanceCount === 1 ? '' : 's'}`
              : app.packageName}
          </Text>
        </View>
        <Button
          mode="contained-tonal"
          icon="plus"
          compact
          loading={busy}
          disabled={busy}
          onPress={() => onAddInstance(app)}
          accessibilityLabel={`Add ${app.appName}`}
          contentStyle={styles.button}
        >
          Add
        </Button>
      </View>
    </Tile>
  );
}

export const AppCard = memo(AppCardComponent);

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginVertical: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 14,
  },
  text: { flex: 1, gap: 2 },
  muted: { opacity: 0.75 },
  button: { paddingHorizontal: 6 },
});
