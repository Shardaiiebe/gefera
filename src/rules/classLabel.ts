export interface LabelledClass {
  name: string;
  subclass: string | null;
  level: number;
}

// "Cleric (Trickery)": the subclass's short name in brackets.
export function classLabel(name: string, subclass: string | null): string {
  return subclass === null ? name : `${name} (${subclass})`;
}

// "Cleric (Trickery) 4", a multiclass joined in build order: "Fighter (Champion) 3 / Wizard 2".
export function classLine(classes: readonly LabelledClass[]): string {
  return classes.map(({ name, subclass, level }) => `${classLabel(name, subclass)} ${String(level)}`).join(' / ');
}
