import React, { useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Button,
  FAB,
  Icon,
  ProgressBar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { AppIcon } from '../components/AppIcon';
import { RuntimeCard } from '../components/RuntimeCard';
import { SectionHeader } from '../components/SectionHeader';
import { StatusChip } from '../components/StatusChip';
import { Tile } from '../components/Tile';
import { useInstanceActions } from '../components/useInstanceActions';
import { isBound } from '../services/CloneManagerService';
import { useCloneStore } from '../store/cloneStore';
import type { AppInstance } from '../types';
import { formatBytes } from '../utils/format';

const GRID_COUNT = 6;
const GAP = 12;
const PADDING = 16;

interface CopyTileProps {
  instance: AppInstance;
  icon?: string;
  width: number;
  canOpen: boolean;
  canCreate: boolean;
  /** Why there is no action, if any (e.g. the app's copy belongs to another instance). */
  note?: string;
  busy: boolean;
  onPress(): void;
  onOpen(): void;
  onCreate(): void;
}

/** One instance in the dashboard grid, with its main action. */
function CopyTile({
  instance,
  icon,
  width,
  canOpen,
  canCreate,
  note,
  busy,
  onPress,
  onOpen,
  onCreate,
}: CopyTileProps) {
  return (
    <Tile
      style={{ width }}
      onPress={onPress}
      accessibilityLabel={`${instance.instanceName} details`}
    >
      <View style={styles.copyTile}>
        <AppIcon icon={icon} label={instance.appName} size={52} />
        <View style={styles.copyText}>
          <Text variant="titleMedium" numberOfLines={1}>
            {instance.instanceName}
          </Text>
          <Text variant="bodySmall" numberOfLines={1} style={styles.muted}>
            {instance.appName}
          </Text>
        </View>
        <StatusChip instance={instance} />
        {canOpen ? (
          <Button
            mode="contained"
            icon="play"
            loading={busy}
            disabled={busy}
            onPress={onOpen}
            style={styles.copyButton}
            accessibilityLabel={`Open ${instance.instanceName}`}
          >
            Open
          </Button>
        ) : canCreate ? (
          <Button
            mode="contained-tonal"
            icon="content-copy"
            loading={busy}
            disabled={busy}
            onPress={onCreate}
            style={styles.copyButton}
          >
            Create copy
          </Button>
        ) : note ? (
          <Text variant="bodySmall" style={[styles.muted, styles.copyButton]}>
            {note}
          </Text>
        ) : null}
      </View>
    </Tile>
  );
}

export function DashboardScreen() {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const instances = useCloneStore(s => s.instances);
  const apps = useCloneStore(s => s.apps);
  const subscription = useCloneStore(s => s.subscription);
  const storage = useCloneStore(s => s.storage);
  const runtimeInfo = useCloneStore(s => s.runtimeInfo);
  const status = useCloneStore(s => s.instancesStatus);
  const refreshMeta = useCloneStore(s => s.refreshMeta);
  const actions = useInstanceActions();

  const onRefresh = useCallback(() => {
    refreshMeta().catch(() => undefined);
  }, [refreshMeta]);

  const iconFor = (pkg: string) => apps.find(a => a.packageName === pkg)?.icon;
  const limit = subscription?.instanceLimit ?? 0;
  const used = instances.length;
  const copies = instances.filter(isBound).length;
  const ready = runtimeInfo?.state === 'READY';
  const shown = instances.slice(0, GRID_COUNT);
  const tileWidth = (width - PADDING * 2 - GAP) / 2;
  const holderNote = (i: AppInstance) => {
    const holder = instances.find(
      o =>
        o.packageName === i.packageName &&
        o.instanceId !== i.instanceId &&
        isBound(o),
    );
    return holder
      ? `${i.appName}'s copy is in "${holder.instanceName}" (one copy per app).`
      : undefined;
  };
  const addApp = () =>
    navigation.navigate('Tabs', { screen: 'InstalledApps' });

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={status === 'loading'}
            onRefresh={onRefresh}
          />
        }
      >
        <Tile tone="primary">
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <View
                style={[styles.heroBadge, { backgroundColor: colors.primary }]}
              >
                <Icon
                  source={ready ? 'shield-check' : 'shield-outline'}
                  size={22}
                  color={colors.onPrimary}
                />
              </View>
              <Text
                variant="labelLarge"
                style={{ color: colors.onPrimaryContainer }}
              >
                {ready ? 'Workspace ready' : 'Workspace not ready'}
              </Text>
            </View>
            <Text
              variant="headlineMedium"
              style={[styles.heroTitle, { color: colors.onPrimaryContainer }]}
            >
              {copies === 0
                ? 'No app copies yet'
                : `${copies} app cop${copies === 1 ? 'y' : 'ies'}`}
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: colors.onPrimaryContainer }}
            >
              {ready
                ? 'Each copy has its own data and accounts. Open them right here.'
                : 'Set up the isolated workspace to create app copies.'}
            </Text>
          </View>
        </Tile>

        {runtimeInfo && !ready && <RuntimeCard />}

        <View style={styles.statsRow}>
          <Tile style={styles.stat}>
            <View style={styles.statBody}>
              <Text variant="labelLarge" style={styles.muted}>
                Instances
              </Text>
              <Text variant="headlineSmall">
                {used}
                <Text variant="titleMedium" style={styles.muted}>
                  {' '}
                  / {limit}
                </Text>
              </Text>
              <ProgressBar
                progress={limit > 0 ? Math.min(used / limit, 1) : 0}
                style={styles.progress}
              />
            </View>
          </Tile>
          <Tile style={styles.stat}>
            <View style={styles.statBody}>
              <Text variant="labelLarge" style={styles.muted}>
                Storage
              </Text>
              <Text variant="headlineSmall">
                {formatBytes(storage?.totalBytes ?? 0)}
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                VirtualCloner data
              </Text>
            </View>
          </Tile>
        </View>

        <SectionHeader
          title="Your apps"
          actionLabel={instances.length > GRID_COUNT ? 'See all' : undefined}
          onAction={() =>
            navigation.navigate('Tabs', { screen: 'InstanceList' })
          }
        />
        {shown.length === 0 ? (
          <Tile onPress={addApp} accessibilityLabel="Add your first app">
            <View style={styles.emptyTile}>
              <Icon source="plus-circle-outline" size={32} />
              <Text variant="titleMedium">Add your first app</Text>
              <Text variant="bodySmall" style={styles.muted}>
                Pick an installed app and VirtualCloner makes a separate copy.
              </Text>
            </View>
          </Tile>
        ) : (
          <View style={styles.grid}>
            {shown.map(instance => (
              <CopyTile
                key={instance.instanceId}
                instance={instance}
                icon={iconFor(instance.packageName)}
                width={tileWidth}
                canOpen={actions.canOpen(instance)}
                canCreate={actions.canCreate(instance)}
                note={
                  ready && !isBound(instance)
                    ? holderNote(instance)
                    : undefined
                }
                busy={actions.busyId === instance.instanceId}
                onPress={() =>
                  navigation.navigate('InstanceDetails', {
                    instanceId: instance.instanceId,
                  })
                }
                onOpen={() => actions.open(instance)}
                onCreate={() => actions.create(instance)}
              />
            ))}
          </View>
        )}

        <Tile onPress={() => navigation.navigate('Subscription')}>
          <View style={styles.planRow}>
            <Icon source="star-four-points-outline" size={24} />
            <View style={styles.flex}>
              <Text variant="titleSmall">
                {subscription?.planName ?? '—'} plan
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                {used} of {limit} instances used
              </Text>
            </View>
            <Icon source="chevron-right" size={24} />
          </View>
        </Tile>
      </ScrollView>

      <FAB
        icon="plus"
        label="Add app"
        style={styles.fab}
        onPress={addApp}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: PADDING, gap: 16, paddingBottom: 104 },
  muted: { opacity: 0.72 },
  hero: { padding: 20, gap: 8 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontWeight: '600', marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: GAP },
  stat: { flex: 1 },
  statBody: { padding: 16, gap: 6 },
  progress: { borderRadius: 4, height: 6, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  copyTile: { padding: 16, gap: 10, minHeight: 180 },
  copyText: { gap: 2 },
  copyButton: { marginTop: 'auto' },
  emptyTile: { padding: 24, alignItems: 'center', gap: 6 },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  fab: { position: 'absolute', right: 16, bottom: 16 },
});
