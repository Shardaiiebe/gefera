import { parseNameField, type FieldIssue, type FieldResult } from './characterInput';
import { plainLine } from './homebrewText';
import {
  BOOK_PACK_IDS,
  HOMEBREW_EDITION,
  isReservedPackId,
  PACK_FORMAT,
  PACK_FORMAT_VERSION,
  PACK_ID_PATTERN,
  PACK_LIMITS,
  packFileOf,
  packIdOf,
  type EntryBase,
  type LibraryEntry,
  type PackFile,
} from './pack';

const PACK_ID_MAX_LENGTH = 60;

export interface ExportForm {
  name: string;
  id: string;
  attribution: string;
  licence: string;
}

export const EXPORT_FORM_FIELDS = ['name', 'id', 'attribution', 'licence'] as const;

export type ExportFormField = (typeof EXPORT_FORM_FIELDS)[number];

export type ExportFormIssues = Partial<Record<ExportFormField, FieldIssue>>;

export type ExportFormResult = { ok: true; fields: ExportForm } | { ok: false; issues: ExportFormIssues };

function slugOf(name: string): string {
  const trimDashes = (text: string) => text.replace(/^-+|-+$/g, '');
  return trimDashes(trimDashes(name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, PACK_ID_MAX_LENGTH));
}

// A book pack id would keep the real book from installing over the export.
function isRefusedExportId(id: string): boolean {
  return isReservedPackId(id) || BOOK_PACK_IDS.includes(id);
}

export function packIdFromName(name: string): string {
  const slug = slugOf(name);
  if (!isRefusedExportId(slug)) {
    return slug;
  }
  const mine = slugOf(`my-${slug}`);
  return PACK_ID_PATTERN.test(mine) && !isRefusedExportId(mine) ? mine : '';
}

export function exportFormFor(name: string, licence: string): ExportForm {
  return { name, id: packIdFromName(name), attribution: '', licence };
}

function parsePackId(text: string): FieldResult<string> {
  const id = text.trim();
  if (id.length > PACK_ID_MAX_LENGTH) {
    return { ok: false, issue: { kind: 'tooLong', max: PACK_ID_MAX_LENGTH } };
  }
  if (!PACK_ID_PATTERN.test(id)) {
    return { ok: false, issue: { kind: 'packId' } };
  }
  return isRefusedExportId(id) ? { ok: false, issue: { kind: 'reservedPackId' } } : { ok: true, value: id };
}

function parseRequired(text: string, maxLength: number, empty: FieldIssue): FieldResult<string> {
  const value = plainLine(text);
  if (value === '') {
    return { ok: false, issue: empty };
  }
  return value.length > maxLength ? { ok: false, issue: { kind: 'tooLong', max: maxLength } } : { ok: true, value };
}

export function parseExportForm(form: ExportForm): ExportFormResult {
  const results = {
    name: parseNameField(plainLine(form.name)),
    id: parsePackId(form.id),
    attribution: parseRequired(form.attribution, PACK_LIMITS.attributionMaxLength, { kind: 'noMaker' }),
    licence: parseRequired(form.licence, PACK_LIMITS.nameMaxLength, { kind: 'noText' }),
  };
  const { name, id, attribution, licence } = results;
  if (name.ok && id.ok && attribution.ok && licence.ok) {
    return { ok: true, fields: { name: name.value, id: id.value, attribution: attribution.value, licence: licence.value } };
  }
  const issues: ExportFormIssues = {};
  for (const field of EXPORT_FORM_FIELDS) {
    const result = results[field];
    if (!result.ok) {
      issues[field] = result.issue;
    }
  }
  return { ok: false, issues };
}

export function firstExportIssue(issues: ExportFormIssues): ExportFormField | undefined {
  return EXPORT_FORM_FIELDS.find((field) => issues[field] !== undefined);
}

export function withoutExportIssue(issues: ExportFormIssues, field: ExportFormField): ExportFormIssues {
  return Object.fromEntries(Object.entries(issues).filter(([key]) => key !== field));
}

function exportVersion(now: number): number {
  return Number(new Date(now).toISOString().slice(0, 19).replace(/\D/g, ''));
}

// Cross-entry references are slugs, so only the entry ids change.
export function homebrewPack(entries: readonly LibraryEntry[], fields: ExportForm, now: number): PackFile {
  const pack = packFileOf(
    {
      format: PACK_FORMAT,
      formatVersion: PACK_FORMAT_VERSION,
      id: fields.id,
      name: fields.name,
      version: exportVersion(now),
      edition: HOMEBREW_EDITION,
      source: { name: fields.name, url: null },
      licence: { name: fields.licence, url: null },
      attribution: fields.attribution,
      notices: [],
      optionalRules: [],
    },
    entries,
  );
  const moved = <E extends EntryBase>(list: readonly E[]): E[] =>
    list.map((entry) => ({ ...entry, id: `${fields.id}${entry.id.slice(packIdOf(entry.id).length)}`, rule: null }));
  const lists = pack.entries;
  return {
    ...pack,
    entries: {
      classes: moved(lists.classes),
      subclasses: moved(lists.subclasses),
      races: moved(lists.races),
      subraces: moved(lists.subraces),
      backgrounds: moved(lists.backgrounds),
      feats: moved(lists.feats),
      features: moved(lists.features),
      spells: moved(lists.spells),
      items: moved(lists.items),
      magicItems: moved(lists.magicItems),
      tools: moved(lists.tools),
      languages: moved(lists.languages),
      creatures: moved(lists.creatures),
      references: moved(lists.references),
    },
  };
}
