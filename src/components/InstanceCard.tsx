import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import type { AppInstance } from '../types';
import { AppIcon } from './AppIcon';
import { StatusChip } from './StatusChip';
import { Tile } from './Tile';

interface Props {
  instance: AppInstance;
  icon?: string;
  /** The copy exists and the workspace is ready. */
  canOpen: boolean;
  /** No copy yet, and one can be created for this app. */
  canCreate: boolean;
  busy?: boolean;
  onPress(instance: AppInstance): void;
  onOpen(instance: AppInstance): void;
  onCreate(instance: AppInstance): void;
  onDelete(instance: AppInstance): void;
}

function InstanceCardComponent({
  instance,
  icon,
  canOpen,
  canCreate,
  busy,
  onPress,
  onOpen,
  onCreate,
  onDelete,
}: Props) {
  return (
    <Tile
      style={styles.card}
      onPress={() => onPress(instance)}
      accessibilityLabel={`${instance.instanceName}, ${instance.appName}`}
    >
      <View style={styles.row}>
        <AppIcon icon={icon} label={instance.appName} size={48} />
        <View style={styles.text}>
          <Text variant="titleMedium" numberOfLines={1}>
            {instance.instanceName}
          </Text>
          <Text variant="bodySmall" numberOfLines={1} style={styles.muted}>
            {instance.appName}
          </Text>
          <StatusChip instance={instance} />
        </View>
        <IconButton
          icon="delete-outline"
          onPress={() => onDelete(instance)}
          disabled={busy}
          accessibilityLabel={`Delete ${instance.instanceName}`}
        />
      </View>
      {(canOpen || canCreate) && (
        <View style={styles.actions}>
          {canOpen ? (
            <Button
              mode="contained"
              icon="play"
              loading={busy}
              disabled={busy}
              onPress={() => onOpen(instance)}
              accessibilityLabel={`Open ${instance.instanceName}`}
            >
              Open
            </Button>
          ) : (
            <Button
              mode="contained-tonal"
              icon="content-copy"
              loading={busy}
              disabled={busy}
              onPress={() => onCreate(instance)}
            >
              Create copy
            </Button>
          )}
        </View>
      )}
    </Tile>
  );
}

export const InstanceCard = memo(InstanceCardComponent);

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginVertical: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 14,
    gap: 14,
  },
  text: { flex: 1, gap: 4 },
  muted: { opacity: 0.75 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
});
