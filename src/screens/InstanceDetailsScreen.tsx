import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, List, Text, useTheme } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppIcon } from '../components/AppIcon';
import { EmptyState } from '../components/EmptyState';
import { useFeedback } from '../components/Feedback';
import { StatusChip } from '../components/StatusChip';
import { Tile } from '../components/Tile';
import { NameDialog } from '../components/NameDialog';
import { useRuntimeAction } from '../components/useRuntimeAction';
import { isBound } from '../services/CloneManagerService';
import type { RootStackParamList } from '../navigation/types';
import { useCloneStore } from '../store/cloneStore';
import { errorMessage } from '../utils/errors';
import { formatBytes, formatDate } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'InstanceDetails'>;

type IconProps = React.ComponentProps<typeof List.Icon>;
const listIcon = (icon: string) =>
  function DetailIcon(props: Omit<IconProps, 'icon'>) {
    return <List.Icon {...props} icon={icon} />;
  };

function executionText(p: {
  runtimeReady: boolean;
  bound: boolean;
  description?: string;
  holderName?: string;
  appName: string;
}): string {
  if (!p.runtimeReady) {
    return p.description ?? 'Checking the isolated workspace…';
  }
  if (p.bound) {
    return `This instance has its own copy of ${p.appName} in the isolated workspace, with separate data and accounts. Tap Open to use it.`;
  }
  if (p.holderName) {
    return `"${p.holderName}" already uses the isolated copy of ${p.appName}. Android allows one work profile, so each app can have one isolated copy.`;
  }
  return `Create a separate copy of ${p.appName} with its own data and accounts. Android asks you to confirm the install.`;
}

export function InstanceDetailsScreen({ route, navigation }: Props) {
  const { instanceId } = route.params;
  const { notify, confirm } = useFeedback();
  const { colors } = useTheme();
  const runAction = useRuntimeAction();
  const instance = useCloneStore(s =>
    s.instances.find(i => i.instanceId === instanceId),
  );
  const icon = useCloneStore(
    s => s.apps.find(a => a.packageName === instance?.packageName)?.icon,
  );
  const runtimeInfo = useCloneStore(s => s.runtimeInfo);
  const renameInstance = useCloneStore(s => s.renameInstance);
  const deleteInstance = useCloneStore(s => s.deleteInstance);
  const launchInstance = useCloneStore(s => s.launchInstance);
  const stopInstance = useCloneStore(s => s.stopInstance);
  const prepareInstance = useCloneStore(s => s.prepareInstance);
  // Another instance of the same app that already owns the single isolated copy.
  const holder = useCloneStore(s =>
    s.instances.find(
      i =>
        i.packageName === instance?.packageName &&
        i.instanceId !== instanceId &&
        isBound(i),
    ),
  );

  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renameError, setRenameError] = useState<string>();

  if (!instance) {
    return (
      <EmptyState
        icon="help-circle-outline"
        title="Instance not found"
        message="It may have been deleted."
        actionLabel="Back"
        onAction={() => navigation.goBack()}
      />
    );
  }

  const runtimeReady = runtimeInfo?.state === 'READY';
  const bound = isBound(instance);

  const doRename = async (name: string) => {
    setBusy(true);
    setRenameError(undefined);
    try {
      await renameInstance(instance.instanceId, name);
      setRenaming(false);
      notify('Instance renamed');
    } catch (e) {
      setRenameError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const doRuntime = async (action: 'prepare' | 'launch' | 'stop') => {
    setBusy(true);
    try {
      const fn = {
        prepare: prepareInstance,
        launch: launchInstance,
        stop: stopInstance,
      }[action];
      await runAction(() => fn(instance.instanceId), {
        quietSuccess: action === 'launch',
      });
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    const ok = await confirm({
      title: 'Delete instance?',
      message: bound
        ? `"${instance.instanceName}" and its isolated copy will be removed, including the copy's data and signed-in accounts. The original ${instance.appName} app is not affected.`
        : `"${instance.instanceName}" and its VirtualCloner storage will be removed. The original ${instance.appName} app is not affected.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) {
      return;
    }
    setBusy(true);
    try {
      await deleteInstance(instance.instanceId);
      notify(`Deleted "${instance.instanceName}"`);
      navigation.goBack();
    } catch (e) {
      notify(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Tile tone="primary">
        <View style={styles.hero}>
          <AppIcon icon={icon} label={instance.appName} size={72} />
          <Text
            variant="headlineSmall"
            style={[styles.heroName, { color: colors.onPrimaryContainer }]}
            numberOfLines={2}
          >
            {instance.instanceName}
          </Text>
          <Text
            variant="bodyMedium"
            style={{ color: colors.onPrimaryContainer }}
          >
            {instance.appName}
          </Text>
          <StatusChip instance={instance} style={styles.centerChip} />
        </View>
      </Tile>

      <View style={styles.primaryActions}>
        {bound ? (
          <>
            <Button
              mode="contained"
              icon="play"
              disabled={!runtimeReady || busy}
              loading={busy}
              onPress={() => doRuntime('launch')}
              style={styles.flex}
              contentStyle={styles.bigButton}
            >
              Open
            </Button>
            <Button
              mode="contained-tonal"
              icon="stop"
              disabled={!runtimeReady || busy}
              onPress={() => doRuntime('stop')}
              contentStyle={styles.bigButton}
            >
              Stop
            </Button>
          </>
        ) : runtimeReady && !holder ? (
          <Button
            mode="contained"
            icon="content-copy"
            loading={busy}
            disabled={busy}
            onPress={() => doRuntime('prepare')}
            style={styles.flex}
            contentStyle={styles.bigButton}
          >
            Create isolated copy
          </Button>
        ) : null}
      </View>

      <Text variant="bodyMedium" style={styles.explain}>
        {executionText({
          runtimeReady,
          bound,
          description: runtimeInfo?.description,
          holderName: holder?.instanceName,
          appName: instance.appName,
        })}
      </Text>

      <Tile>
        <List.Item
          title="Package"
          description={instance.packageName}
          left={listIcon('package-variant-closed')}
        />
        <List.Item
          title="Created"
          description={formatDate(instance.createdAt)}
          left={listIcon('calendar-blank-outline')}
        />
        <List.Item
          title="VirtualCloner storage"
          description={`${formatBytes(instance.storageSize)} (the copy's own data lives in the workspace)`}
          descriptionNumberOfLines={2}
          left={listIcon('harddisk')}
        />
        <List.Item
          title="Instance ID"
          description={instance.instanceId}
          descriptionNumberOfLines={2}
          left={listIcon('identifier')}
        />
      </Tile>

      <View style={styles.actions}>
        <Button
          mode="contained-tonal"
          icon="pencil"
          onPress={() => setRenaming(true)}
          disabled={busy}
          style={styles.flex}
        >
          Rename
        </Button>
        <Button
          mode="outlined"
          icon="delete-outline"
          textColor={colors.error}
          onPress={doDelete}
          disabled={busy}
          style={styles.flex}
        >
          Delete
        </Button>
      </View>

      <NameDialog
        visible={renaming}
        title="Rename instance"
        initialValue={instance.instanceName}
        confirmLabel="Save"
        busy={busy}
        error={renameError}
        onDismiss={() => setRenaming(false)}
        onSubmit={doRename}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  flex: { flex: 1 },
  hero: { padding: 24, alignItems: 'center', gap: 6 },
  centerChip: { alignSelf: 'center', marginTop: 6 },
  heroName: { fontWeight: '600', textAlign: 'center', marginTop: 8 },
  primaryActions: { flexDirection: 'row', gap: 12 },
  bigButton: { height: 52 },
  explain: { opacity: 0.8, paddingHorizontal: 4 },
  actions: { flexDirection: 'row', gap: 12 },
});
