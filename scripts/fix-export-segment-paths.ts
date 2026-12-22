// Works around https://github.com/vercel/next.js/issues/85374 (Windows static export nests segment files). Remove once fixed.
import { existsSync, readdirSync, renameSync, rmdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SEGMENT_FOLDER_PREFIX = '__next.';

export function dottedSegmentPath(folderName: string, relativeParts: readonly string[]): string {
  return [folderName, ...relativeParts].join('.');
}

function fixSegmentFolder(parent: string, folderName: string): number {
  const folder = join(parent, folderName);
  const entries = readdirSync(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());
  for (const file of files) {
    const source = join(file.parentPath, file.name);
    const target = join(parent, dottedSegmentPath(folderName, relative(folder, source).split(sep)));
    if (existsSync(target)) {
      throw new Error(`Refusing to overwrite ${target}`);
    }
    renameSync(source, target);
    console.log(`moved ${relative(process.cwd(), source)} -> ${relative(process.cwd(), target)}`);
  }
  const subfolders = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort((a, b) => b.length - a.length);
  for (const subfolder of [...subfolders, folder]) {
    rmdirSync(subfolder);
  }
  return files.length;
}

function fixExportDir(dir: string): number {
  let moved = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    moved += entry.name.startsWith(SEGMENT_FOLDER_PREFIX)
      ? fixSegmentFolder(dir, entry.name)
      : fixExportDir(join(dir, entry.name));
  }
  return moved;
}

if (import.meta.main) {
  const moved = fixExportDir(join(process.cwd(), 'out'));
  console.log(
    moved === 0
      ? 'fix-export-segment-paths: nothing to move'
      : `fix-export-segment-paths: moved ${String(moved)} segment file(s)`,
  );
}
