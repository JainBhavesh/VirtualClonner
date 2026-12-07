import React, { useCallback, useEffect, useMemo } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { EmptyState } from '../components/EmptyState';
import { ErrorView } from '../components/ErrorView';
import { InstanceCard } from '../components/InstanceCard';
import { LoadingView } from '../components/LoadingView';
import { useInstanceActions } from '../components/useInstanceActions';
import { useCloneStore } from '../store/cloneStore';
import type { AppInstance } from '../types';

export function InstanceListScreen() {
  const navigation = useNavigation();
  const actions = useInstanceActions();
  const instances = useCloneStore(s => s.instances);
  const status = useCloneStore(s => s.instancesStatus);
  const error = useCloneStore(s => s.instancesError);
  const apps = useCloneStore(s => s.apps);
  const appsStatus = useCloneStore(s => s.appsStatus);
  const loadInstances = useCloneStore(s => s.loadInstances);
  const loadApps = useCloneStore(s => s.loadApps);

  useEffect(() => {
    if (appsStatus === 'idle') {
      loadApps(); // only for icons
    }
  }, [appsStatus, loadApps]);

  const icons = useMemo(
    () => new Map(apps.map(a => [a.packageName, a.icon])),
    [apps],
  );

  const onPress = useCallback(
    (i: AppInstance) =>
      navigation.navigate('InstanceDetails', { instanceId: i.instanceId }),
    [navigation],
  );

  if (status === 'loading' && instances.length === 0) {
    return <LoadingView />;
  }
  if (status === 'error') {
    return (
      <ErrorView
        message={error ?? 'Could not load instances.'}
        onRetry={loadInstances}
      />
    );
  }

  return (
    <FlatList
      data={instances}
      keyExtractor={i => i.instanceId}
      refreshing={status === 'loading'}
      onRefresh={loadInstances}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        <EmptyState
          icon="layers-outline"
          title="No instances yet"
          message="Add an app and VirtualCloner makes a separate copy of it."
          actionLabel="Browse apps"
          onAction={() =>
            navigation.navigate('Tabs', { screen: 'InstalledApps' })
          }
        />
      }
      renderItem={({ item }) => (
        <InstanceCard
          instance={item}
          icon={icons.get(item.packageName)}
          canOpen={actions.canOpen(item)}
          canCreate={actions.canCreate(item)}
          busy={actions.busyId === item.instanceId}
          onPress={onPress}
          onOpen={actions.open}
          onCreate={actions.create}
          onDelete={actions.remove}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 12, flexGrow: 1 },
});
