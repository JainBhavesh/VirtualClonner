import React from 'react';
import { EmptyState } from './EmptyState';

interface Props {
  message: string;
  onRetry?(): void;
}

export function ErrorView({ message, onRetry }: Props) {
  return (
    <EmptyState
      icon="alert-circle-outline"
      title="Something went wrong"
      message={message}
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
    />
  );
}
