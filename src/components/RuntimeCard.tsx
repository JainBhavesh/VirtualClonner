import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useCloneStore } from '../store/cloneStore';
import type { RuntimeState } from '../types';
import { useFeedback } from './Feedback';
import { Tile } from './Tile';
import {
  SETUP_MESSAGE,
  SETUP_TITLE,
  useRuntimeAction,
} from './useRuntimeAction';

const TITLES: Record<RuntimeState, string> = {
  READY: 'Isolated workspace ready',
  NOT_SET_UP: 'Set up the isolated workspace',
  NEEDS_REPAIR: 'Connect the isolated workspace',
  BLOCKED: 'Isolated workspace unavailable',
  UNSUPPORTED: 'Not supported on this device',
};

const ICONS: Record<RuntimeState, string> = {
  READY: 'shield-check-outline',
  NOT_SET_UP: 'shield-plus-outline',
  NEEDS_REPAIR: 'shield-refresh-outline',
  BLOCKED: 'shield-off-outline',
  UNSUPPORTED: 'cancel',
};

interface Props {
  /** Show the destructive "remove workspace" action (Settings only). */
  allowRemove?: boolean;
}

/** State of the work-profile runtime, with set-up / connect / remove actions. */
export function RuntimeCard({ allowRemove = false }: Props) {
  const { colors } = useTheme();
  const { confirm } = useFeedback();
  const runAction = useRuntimeAction();
  const runtimeInfo = useCloneStore(s => s.runtimeInfo);
  const setUpRuntime = useCloneStore(s => s.setUpRuntime);
  const removeRuntime = useCloneStore(s => s.removeRuntime);
  const [busy, setBusy] = useState(false);

  if (!runtimeInfo) {
    return null;
  }
  const { state, description } = runtimeInfo;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const setUp = async () => {
    const ok = await confirm({
      title: SETUP_TITLE,
      message: SETUP_MESSAGE,
      confirmLabel: 'Continue',
    });
    if (ok) {
      await run(() => runAction(setUpRuntime));
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Remove isolated workspace?',
      message:
        'The work profile and every isolated copy in it will be deleted, including their data and ' +
        'signed-in accounts. Your instance records are kept.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (ok) {
      await run(() => runAction(removeRuntime));
    }
  };

  const attention = state !== 'READY';
  const onTile = attention ? colors.onTertiaryContainer : colors.onSurface;

  return (
    <Tile tone={attention ? 'tertiary' : 'low'}>
      <View style={styles.body}>
        <View style={styles.header}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: attention
                  ? colors.tertiary
                  : colors.secondaryContainer,
              },
            ]}
          >
            <Icon
              source={ICONS[state]}
              size={22}
              color={
                attention ? colors.onTertiary : colors.onSecondaryContainer
              }
            />
          </View>
          <Text
            variant="titleMedium"
            style={[styles.title, { color: onTile }]}
          >
            {TITLES[state]}
          </Text>
        </View>
        <Text variant="bodyMedium" style={{ color: onTile }}>
          {description}
        </Text>
        <View style={styles.actions}>
          {state === 'NOT_SET_UP' && (
            <Button
              mode="contained"
              onPress={setUp}
              loading={busy}
              disabled={busy}
            >
              Set up
            </Button>
          )}
          {state === 'NEEDS_REPAIR' && (
            <Button
              mode="contained"
              onPress={() => run(() => runAction(setUpRuntime))}
              loading={busy}
              disabled={busy}
            >
              Connect
            </Button>
          )}
          {allowRemove && (state === 'READY' || state === 'NEEDS_REPAIR') && (
            <Button
              mode="outlined"
              textColor={colors.error}
              onPress={remove}
              loading={busy}
              disabled={busy}
            >
              Remove workspace
            </Button>
          )}
        </View>
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
