import { useCallback, useState } from 'react';
import { isBound } from '../services/CloneManagerService';
import { useCloneStore } from '../store/cloneStore';
import type { AppInstance } from '../types';
import { errorMessage } from '../utils/errors';
import { useFeedback } from './Feedback';
import { useRuntimeAction } from './useRuntimeAction';

/** Open / create copy / delete for instance lists, with one busy item at a time. */
export function useInstanceActions() {
  const { notify, confirm } = useFeedback();
  const runAction = useRuntimeAction();
  const instances = useCloneStore(s => s.instances);
  const ready = useCloneStore(s => s.runtimeInfo?.state === 'READY');
  const launchInstance = useCloneStore(s => s.launchInstance);
  const prepareInstance = useCloneStore(s => s.prepareInstance);
  const deleteInstance = useCloneStore(s => s.deleteInstance);
  const [busyId, setBusyId] = useState<string | null>(null);

  const withBusy = useCallback(
    async (instance: AppInstance, fn: () => Promise<unknown>) => {
      setBusyId(instance.instanceId);
      try {
        await fn();
      } finally {
        setBusyId(null);
      }
    },
    [],
  );

  /** Another instance of the same app already holds its single copy. */
  const copyTaken = useCallback(
    (i: AppInstance) =>
      instances.some(
        o =>
          o.packageName === i.packageName &&
          o.instanceId !== i.instanceId &&
          isBound(o),
      ),
    [instances],
  );

  const canOpen = useCallback((i: AppInstance) => ready && isBound(i), [ready]);
  const canCreate = useCallback(
    (i: AppInstance) => ready && !isBound(i) && !copyTaken(i),
    [ready, copyTaken],
  );

  const open = useCallback(
    (i: AppInstance) =>
      withBusy(i, () =>
        runAction(() => launchInstance(i.instanceId), { quietSuccess: true }),
      ),
    [withBusy, runAction, launchInstance],
  );

  const create = useCallback(
    (i: AppInstance) =>
      withBusy(i, () => runAction(() => prepareInstance(i.instanceId))),
    [withBusy, runAction, prepareInstance],
  );

  const remove = useCallback(
    async (i: AppInstance) => {
      const ok = await confirm({
        title: 'Delete instance?',
        message: isBound(i)
          ? `"${i.instanceName}" and its isolated copy will be removed, including the copy's data and signed-in accounts. The original ${i.appName} app is not affected.`
          : `"${i.instanceName}" will be removed. The original ${i.appName} app is not affected.`,
        confirmLabel: 'Delete',
        destructive: true,
      });
      if (!ok) {
        return;
      }
      await withBusy(i, async () => {
        try {
          await deleteInstance(i.instanceId);
          notify(`Deleted "${i.instanceName}"`);
        } catch (e) {
          notify(errorMessage(e));
        }
      });
    },
    [confirm, withBusy, deleteInstance, notify],
  );

  return { busyId, canOpen, canCreate, open, create, remove };
}
