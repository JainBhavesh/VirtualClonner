import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, List, Text, useTheme } from 'react-native-paper';
import { useFeedback } from '../components/Feedback';
import { RuntimeCard } from '../components/RuntimeCard';
import { Tile } from '../components/Tile';
import { LATEST_SCHEMA_VERSION } from '../database/migrations';
import { useCloneStore } from '../store/cloneStore';
import { errorMessage } from '../utils/errors';
import { formatBytes } from '../utils/format';

const APP_VERSION = '1.0.0';

type IconProps = React.ComponentProps<typeof List.Icon>;
const listIcon = (icon: string) =>
  function SettingsIcon(props: Omit<IconProps, 'icon'>) {
    return <List.Icon {...props} icon={icon} />;
  };

export function SettingsScreen() {
  const { notify, confirm } = useFeedback();
  const { colors } = useTheme();
  const runtimeInfo = useCloneStore(s => s.runtimeInfo);
  const storage = useCloneStore(s => s.storage);
  const deleteAllLocalData = useCloneStore(s => s.deleteAllLocalData);
  const [busy, setBusy] = useState(false);

  const wipe = async () => {
    const ok = await confirm({
      title: 'Delete all local data?',
      message:
        runtimeInfo?.state === 'READY'
          ? 'Every instance record and its VirtualCloner storage will be removed. Isolated copies stay in the work profile until you remove the workspace above.'
          : 'Every instance record and its VirtualCloner storage on this device will be removed. Installed apps are not affected.',
      confirmLabel: 'Delete all',
      destructive: true,
    });
    if (!ok) {
      return;
    }
    setBusy(true);
    try {
      await deleteAllLocalData();
      notify('All local data deleted');
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <RuntimeCard allowRemove />

      <Tile>
        <List.Subheader>Storage</List.Subheader>
        <List.Item
          title="Instance storage"
          description={`${formatBytes(storage?.totalBytes ?? 0)} across ${
            storage?.instanceCount ?? 0
          } instance${storage?.instanceCount === 1 ? '' : 's'}`}
          left={listIcon('harddisk')}
        />
        <View style={styles.danger}>
          <Button
            mode="outlined"
            textColor={colors.error}
            onPress={wipe}
            loading={busy}
            disabled={busy}
          >
            Delete all local data
          </Button>
        </View>
      </Tile>

      <Tile>
        <List.Subheader>Privacy</List.Subheader>
        <View style={styles.padded}>
          <Text variant="bodySmall" style={styles.muted}>
            VirtualCloner stores instance names and app package names on this
            device only. It never reads other apps' data, collects passwords or
            intercepts sign-ins. Isolated copies run in an Android work profile
            that VirtualCloner manages; it has no access to your personal
            profile. Installing or removing a copy uses Android's package
            installer, which asks you to confirm. Account deletion will be
            added together with sign-in.
          </Text>
        </View>
      </Tile>

      <Tile>
        <List.Subheader>About</List.Subheader>
        <List.Item title="Version" description={APP_VERSION} />
        <List.Item
          title="Database schema"
          description={`v${LATEST_SCHEMA_VERSION}`}
        />
      </Tile>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  muted: { opacity: 0.75 },
  padded: { paddingHorizontal: 16, paddingBottom: 16 },
  danger: { padding: 16, paddingTop: 4 },
});
