import { useCallback } from 'react';
import { useCloneStore } from '../store/cloneStore';
import type { RuntimeResult } from '../types';
import { errorMessage } from '../utils/errors';
import { useFeedback } from './Feedback';

export const SETUP_TITLE = 'Set up isolated workspace?';
export const SETUP_MESSAGE =
  'Android will create a work profile: a separate space with its own app data and accounts, ' +
  'marked with a briefcase badge. VirtualCloner manages only that profile and cannot see ' +
  'your personal data. Android allows one work profile, so each app can have one isolated copy. ' +
  'You can remove it at any time from VirtualCloner settings.';

/** Failures the user can fix by trying again (they declined or cancelled a step). */
const RETRYABLE: Record<string, string> = {
  E_CANCELLED: 'Not completed',
  E_DENIED: 'Permission needed',
  E_PERMISSION_DENIED: 'Permission needed',
};

interface Options {
  /** Don't show a snackbar on success (e.g. the action opened another app). */
  quietSuccess?: boolean;
}

/**
 * Runs a workspace action and explains the outcome in place: success as a
 * snackbar; a declined or cancelled step as a dialog that says why it is
 * needed, with "Try again"; anything else as a snackbar.
 */
export function useRuntimeAction() {
  const { notify, confirm } = useFeedback();

  return useCallback(
    async (
      action: () => Promise<RuntimeResult>,
      options: Options = {},
    ): Promise<RuntimeResult | null> => {
      for (;;) {
        let result: RuntimeResult;
        try {
          result = await action();
        } catch (e) {
          notify(errorMessage(e));
          return null;
        }
        if (result.success) {
          if (!options.quietSuccess) {
            notify(result.message);
          }
          return result;
        }
        const title = result.code ? RETRYABLE[result.code] : undefined;
        if (!title) {
          notify(result.message);
          return result;
        }
        const again = await confirm({
          title,
          message: result.message,
          confirmLabel: 'Try again',
        });
        if (!again) {
          return result;
        }
      }
    },
    [notify, confirm],
  );
}

/**
 * Makes sure the workspace is usable, setting it up or connecting it first
 * (with the user's OK) when needed. Resolves to true when it is ready.
 */
export function useEnsureWorkspace() {
  const { notify, confirm } = useFeedback();
  const runAction = useRuntimeAction();
  const setUpRuntime = useCloneStore(s => s.setUpRuntime);

  return useCallback(async (): Promise<boolean> => {
    const info = useCloneStore.getState().runtimeInfo;
    switch (info?.state) {
      case 'READY':
        return true;
      case 'NOT_SET_UP': {
        const ok = await confirm({
          title: SETUP_TITLE,
          message: SETUP_MESSAGE,
          confirmLabel: 'Set up',
        });
        if (!ok) {
          return false;
        }
        break;
      }
      case 'NEEDS_REPAIR':
        break;
      default:
        notify(info?.description ?? 'Isolated copies are not available.');
        return false;
    }
    const result = await runAction(setUpRuntime);
    return result?.success === true;
  }, [confirm, notify, runAction, setUpRuntime]);
}
