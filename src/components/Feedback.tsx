import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {
  Button,
  Dialog,
  Portal,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
}

interface FeedbackApi {
  notify(message: string): void;
  confirm(options: ConfirmOptions): Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

/** App-wide snackbar and confirmation dialog. */
export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const [snack, setSnack] = useState<string | null>(null);
  const [dialog, setDialog] = useState<
    (ConfirmOptions & { resolve(value: boolean): void }) | null
  >(null);

  const notify = useCallback((message: string) => setSnack(message), []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>(resolve => setDialog({ ...options, resolve })),
    [],
  );
  const close = (value: boolean) => {
    dialog?.resolve(value);
    setDialog(null);
  };

  const api = useMemo(() => ({ notify, confirm }), [notify, confirm]);

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      <Portal>
        <Dialog visible={dialog !== null} onDismiss={() => close(false)}>
          <Dialog.Title>{dialog?.title}</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">{dialog?.message}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => close(false)}>Cancel</Button>
            <Button
              onPress={() => close(true)}
              textColor={dialog?.destructive ? colors.error : undefined}
            >
              {dialog?.confirmLabel ?? 'OK'}
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Snackbar
          visible={snack !== null}
          onDismiss={() => setSnack(null)}
          duration={4000}
        >
          {snack ?? ''}
        </Snackbar>
      </Portal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used inside FeedbackProvider');
  }
  return ctx;
}
