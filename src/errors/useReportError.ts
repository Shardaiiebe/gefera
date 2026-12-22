import { useContext } from 'react';
import { ReportErrorContext, type ReportError } from './reportErrorContext';

export function useReportError(): ReportError {
  const report = useContext(ReportErrorContext);
  if (report === null) {
    throw new Error('useReportError must be used inside ErrorProvider');
  }
  return report;
}
