import { ExecutionStatus, StepViewState } from '../models/api.models';

/** Pure display helpers shared by the workbench components. */

/**
 * The UI's single duration format: seconds with one decimal (`56100` → `"56.1 s"`), whole
 * milliseconds under one second (`862` → `"862 ms"`), and `"—"` when there is no value.
 */
export function formatSeconds(ms: number | null): string {
  if (ms === null || ms === undefined) {
    return '—';
  }
  const rounded = Math.round(ms);
  if (rounded < 1000) {
    return `${rounded} ms`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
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

/**
 * Compact absolute date for tables: the time (`"18:41"`) for a run of the same local day as `now`,
 * otherwise the day and month (`"13 may"`). The full timestamp belongs in a `title`/`datetime`.
 */
export function formatShortDate(iso: string, now: number): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const today = new Date(now);
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short' };
  return new Intl.DateTimeFormat('es-AR', options).format(date);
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
