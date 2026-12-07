import React, { useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  HelperText,
  Portal,
  TextInput,
} from 'react-native-paper';
import { MAX_INSTANCE_NAME_LENGTH } from '../services/CloneManagerService';

interface Props {
  visible: boolean;
  title: string;
  initialValue: string;
  confirmLabel: string;
  busy?: boolean;
  error?: string;
  note?: string;
  onDismiss(): void;
  onSubmit(value: string): void;
}

export function NameDialog({
  visible,
  title,
  initialValue,
  confirmLabel,
  busy,
  error,
  note,
  onDismiss,
  onSubmit,
}: Props) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => {
    if (visible) {
      setValue(initialValue);
    }
  }, [visible, initialValue]);

  const trimmed = value.trim();
  const invalid =
    trimmed.length === 0 || trimmed.length > MAX_INSTANCE_NAME_LENGTH;

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={busy ? undefined : onDismiss}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          <TextInput
            mode="outlined"
            label="Instance name"
            value={value}
            onChangeText={setValue}
            maxLength={MAX_INSTANCE_NAME_LENGTH}
            autoFocus
            disabled={busy}
            onSubmitEditing={() => !invalid && onSubmit(trimmed)}
          />
          <HelperText
            type={error ? 'error' : 'info'}
            visible={Boolean(error || note)}
          >
            {error ?? note}
          </HelperText>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss} disabled={busy}>
            Cancel
          </Button>
          <Button
            onPress={() => onSubmit(trimmed)}
            disabled={invalid || busy}
            loading={busy}
          >
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
