import { isReservedPackId, type PackFile, type PackHeader } from './pack';
import type { PackRejection, PackResult } from './packSchema';

export type ImportRefusal = PackRejection | 'reserved' | 'installed' | 'older';

export type ImportPlan =
  | { kind: 'refused'; reason: ImportRefusal }
  | { kind: 'install'; pack: PackFile }
  | { kind: 'replace'; pack: PackFile; installedVersion: number };

export function planImport(result: PackResult, installed: readonly Pick<PackHeader, 'id' | 'version'>[]): ImportPlan {
  if (!result.ok) {
    return { kind: 'refused', reason: result.reason };
  }
  const { pack } = result;
  if (isReservedPackId(pack.id)) {
    return { kind: 'refused', reason: 'reserved' };
  }
  const current = installed.find((header) => header.id === pack.id);
  if (current === undefined) {
    return { kind: 'install', pack };
  }
  if (pack.version === current.version) {
    return { kind: 'refused', reason: 'installed' };
  }
  if (pack.version < current.version) {
    return { kind: 'refused', reason: 'older' };
  }
  return { kind: 'replace', pack, installedVersion: current.version };
}
