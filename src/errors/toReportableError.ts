import type en from '@/i18n/locales/en.json';

export type ErrorMessageKey = `errors.${keyof (typeof en)['errors']}`;

export interface ReportableError {
  readonly messageKey: ErrorMessageKey;
  readonly detail?: string;
}

export interface ReportedError extends ReportableError {
  readonly id: number;
}

export function toReportableError(value: unknown, messageKey: ErrorMessageKey = 'errors.generic'): ReportableError {
  const detail = describe(value);
  return detail === undefined ? { messageKey } : { messageKey, detail };
}

function describe(value: unknown): string | undefined {
  const text =
    typeof value === 'string'
      ? value
      : typeof value === 'object' && value !== null && 'message' in value && typeof value.message === 'string'
        ? value.message
        : '';
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}
