import { createContext } from 'react';
import type { ErrorMessageKey } from './toReportableError';

export type ReportError = (error: unknown, messageKey?: ErrorMessageKey) => void;

export const ReportErrorContext = createContext<ReportError | null>(null);
