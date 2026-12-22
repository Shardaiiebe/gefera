import { describe, expect, it } from 'vitest';
import { base64FromDataUrl, printPdfErrorFrom, printResultFrom } from './pdfPrint';

describe('base64FromDataUrl', () => {
  it('strips the prefix of an untyped blob', () => {
    expect(base64FromDataUrl('data:application/octet-stream;base64,JVBERi0=')).toBe('JVBERi0=');
  });

  it('strips the prefix of a typed blob', () => {
    expect(base64FromDataUrl('data:application/pdf;base64,JVBERi0=')).toBe('JVBERi0=');
  });

  it('keeps an empty payload empty', () => {
    expect(base64FromDataUrl('data:application/octet-stream;base64,')).toBe('');
  });

  it.each([
    ['text that is no data URL', 'JVBERi0='],
    ['a data URL without base64', 'data:text/plain,hello'],
  ])('refuses %s', (_label, value) => {
    expect(() => base64FromDataUrl(value)).toThrow();
  });
});

describe('printPdfErrorFrom', () => {
  it('names a phone without printing, with no detail', () => {
    const error = printPdfErrorFrom({ message: 'Printing is not available on this device.', code: 'noPrinting' });
    expect(error.failure).toBe('noPrinting');
    expect(error.message).toBe('');
  });

  it.each(['noActivity', 'badPdf', 'printFailed'])('reports %s as a failure with its message', (code) => {
    const error = printPdfErrorFrom({ message: 'The PDF could not be read.', code });
    expect(error.failure).toBe('failed');
    expect(error.message).toBe('The PDF could not be read.');
  });

  it('uses a rejected string as the message', () => {
    const error = printPdfErrorFrom('Command print_pdf not allowed by ACL');
    expect(error.failure).toBe('failed');
    expect(error.message).toBe('Command print_pdf not allowed by ACL');
  });

  it.each([
    ['undefined', undefined],
    ['an object without a message', { code: 'printFailed' }],
    ['a number', 42],
  ])('has an empty message for %s', (_label, reason) => {
    const error = printPdfErrorFrom(reason);
    expect(error.failure).toBe('failed');
    expect(error.message).toBe('');
  });
});

describe('printResultFrom', () => {
  it.each(['printed', 'cancelled'] as const)('reads %s', (outcome) => {
    expect(printResultFrom({ outcome })).toBe(outcome);
  });

  it.each([
    ['null', null],
    ['an unknown outcome', { outcome: 'queued' }],
    ['a bare string', 'printed'],
  ])('refuses %s', (_label, value) => {
    expect(() => printResultFrom(value)).toThrow();
  });
});
