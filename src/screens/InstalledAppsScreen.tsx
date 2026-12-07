import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Searchbar, Text, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { AppCard } from '../components/AppCard';
import { EmptyState } from '../components/EmptyState';
import { ErrorView } from '../components/ErrorView';
import { useFeedback } from '../components/Feedback';
import {
  useEnsureWorkspace,
  useRuntimeAction,
} from '../components/useRuntimeAction';
import { LoadingView } from '../components/LoadingView';
import { NameDialog } from '../components/NameDialog';
import {
  isBound,
  suggestInstanceName,
} from '../services/CloneManagerService';
import { useCloneStore } from '../store/cloneStore';
import type { InstalledApp } from '../types';
import { toAppError } from '../utils/errors';

export function InstalledAppsScreen() {
  const navigation = useNavigation();
  const { notify } = useFeedback();
  const { colors } = useTheme();
  const apps = useCloneStore(s => s.apps);
  const appsStatus = useCloneStore(s => s.appsStatus);
  const appsError = useCloneStore(s => s.appsError);
  const instances = useCloneStore(s => s.instances);
  const loadApps = useCloneStore(s => s.loadApps);
  const createInstance = useCloneStore(s => s.createInstance);
  const prepareInstance = useCloneStore(s => s.prepareInstance);
  const runAction = useRuntimeAction();
  const ensureWorkspace = useEnsureWorkspace();

  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<InstalledApp | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string>();

  useEffect(() => {
    if (appsStatus === 'idle') {
      loadApps();
    }
  }, [appsStatus, loadApps]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    instances.forEach(i =>
      map.set(i.packageName, (map.get(i.packageName) ?? 0) + 1),
    );
    return map;
  }, [instances]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return apps;
    }
    return apps.filter(
      a =>
        a.appName.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q),
    );
  }, [apps, query]);

  const openDialog = useCallback((app: InstalledApp) => {
    setDialogError(undefined);
    setTarget(app);
  }, []);

  const submit = async (name: string) => {
    if (!target) {
      return;
    }
    setBusy(true);
    setDialogError(undefined);
    try {
      const instance = await createInstance(target, name);
      setTarget(null);
      const holder = useCloneStore
        .getState()
        .instances.find(
          i =>
            i.packageName === instance.packageName &&
            i.instanceId !== instance.instanceId &&
            isBound(i),
        );
      if (holder) {
        notify(
          `Created "${instance.instanceName}". ${instance.appName} already has its isolated copy in "${holder.instanceName}" (one copy per app).`,
        );
        return;
      }
      // Make the isolated copy straight away (setting up or connecting the
      // workspace first if needed), so it can be opened from VirtualCloner.
      if (await ensureWorkspace()) {
        notify(`Creating the copy of ${instance.appName}…`);
        await runAction(() => prepareInstance(instance.instanceId));
      } else {
        notify(
          `Created "${instance.instanceName}". Create its copy any time from the dashboard.`,
        );
      }
    } catch (error) {
      const appError = toAppError(error);
      if (appError.code === 'E_QUOTA_EXCEEDED') {
        setTarget(null);
        notify(appError.message);
        navigation.navigate('Subscription');
      } else {
        setDialogError(appError.message);
      }
    } finally {
      setBusy(false);
    }
  };

  if (appsStatus === 'loading' && apps.length === 0) {
    return <LoadingView message="Scanning installed apps…" />;
  }
  if (appsStatus === 'error') {
    return (
      <ErrorView
        message={appsError ?? 'Could not scan apps.'}
        onRetry={loadApps}
      />
    );
  }

  return (
    <View style={styles.flex}>
      <FlatList
        data={filtered}
        keyExtractor={a => a.packageName}
        refreshing={appsStatus === 'loading'}
        onRefresh={loadApps}
        ListHeaderComponent={
          <View style={styles.header}>
            <Searchbar
              placeholder="Search apps"
              value={query}
              onChangeText={setQuery}
              elevation={0}
              style={{ backgroundColor: colors.elevation.level3 }}
            />
            <Text variant="labelLarge" style={styles.muted}>
              {filtered.length} app{filtered.length === 1 ? '' : 's'} · tap
              Add to make a separate copy
            </Text>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="application-outline"
            title={query ? 'No matching apps' : 'No apps found'}
            message={
              query
                ? 'Try a different search.'
                : 'No launchable apps are visible to VirtualCloner on this device.'
            }
          />
        }
        renderItem={({ item }) => (
          <AppCard
            app={item}
            instanceCount={counts.get(item.packageName) ?? 0}
            busy={busy && target?.packageName === item.packageName}
            onAddInstance={openDialog}
          />
        )}
        contentContainerStyle={styles.list}
      />
      <NameDialog
        visible={target !== null}
        title={target ? `New ${target.appName} instance` : ''}
        initialValue={target ? suggestInstanceName(target, instances) : ''}
        confirmLabel="Create"
        busy={busy}
        error={dialogError}
        note="VirtualCloner creates a separate copy of the app with its own data and accounts right away (one copy per app). Android asks you to confirm."
        onDismiss={() => setTarget(null)}
        onSubmit={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { padding: 16, gap: 12 },
  list: { paddingBottom: 24, flexGrow: 1 },
  muted: { opacity: 0.7 },
});
