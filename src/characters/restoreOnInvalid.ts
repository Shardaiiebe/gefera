interface RestoreOnInvalidInput {
  focusText: string;
  savedText: string;
}

export function restoreOnInvalid({ focusText, savedText }: RestoreOnInvalidInput): string | null {
  return focusText !== savedText ? focusText : null;
}
