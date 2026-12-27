import { ExecutionStatus, StepViewState } from '../models/api.models';

/** Pure display helpers shared by the workbench components. */

export function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined) {
    return '—';
  }
  if (ms < 1000) {
    return `${ms} ms`;
  }
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function lineCount(text: string): number {
  if (!text) {
    return 0;
  }
  return text.split('\n').length;
}

export function statusLabel(status: StepViewState['status'] | ExecutionStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Pendiente';
    case 'RUNNING':
      return 'En curso';
    case 'COMPLETED':
      return 'Completado';
    case 'FAILED':
      return 'Error';
    case 'CANCELLED':
      return 'Cancelado';
  }
}
