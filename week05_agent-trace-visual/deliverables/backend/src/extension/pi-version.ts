import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function detectPiVersion(): string {
  try {
    const packageRoot = import.meta.resolve('@earendil-works/pi-coding-agent');
    const packageJsonUrl = new URL('../package.json', packageRoot);
    const parsed: unknown = JSON.parse(
      readFileSync(fileURLToPath(packageJsonUrl), 'utf8')
    );

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      typeof parsed.version === 'string'
    ) {
      return parsed.version;
    }
  } catch {
    // Pi version is a diagnostic field; capture continues with an explicit fallback.
  }

  return 'unknown';
}
