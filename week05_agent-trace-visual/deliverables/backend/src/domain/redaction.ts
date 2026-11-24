import { homedir } from 'node:os';

const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'setcookie',
  'apikey',
  'password',
  'passwd',
  'secret',
  'accesstoken',
  'refreshtoken',
  'authtoken',
  'bearertoken'
]);

const REDACTED = '[REDACTED]';
const MAX_DEPTH = 12;

export interface SanitizedValue {
  value: unknown;
  redactedFields: string[];
  truncated: boolean;
}

export interface SummaryResult {
  text: string;
  redactedFields: string[];
  truncated: boolean;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key);

  for (const sensitiveKey of SENSITIVE_KEYS) {
    if (normalized === sensitiveKey || normalized.endsWith(sensitiveKey)) {
      return true;
    }
  }

  return false;
}

function joinPath(parent: string, child: string): string {
  return parent ? `${parent}.${child}` : child;
}

function redactString(input: string): string {
  const home = homedir();
  let output = input;

  if (home.length > 1) {
    output = output.replaceAll(home, '<home>');
  }

  output = output.replace(
    /(bearer\s+)[a-z0-9._~+/=-]+/gi,
    `$1${REDACTED}`
  );
  output = output.replace(
    /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|password|secret)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
    `$1${REDACTED}`
  );
  output = output.replace(/sk-[a-z0-9_-]{12,}/gi, REDACTED);

  return output;
}

export function sanitizeValue(
  value: unknown,
  maxBytes = 262_144,
  path = '',
  depth = 0,
  seen = new WeakSet<object>()
): SanitizedValue {
  if (depth > MAX_DEPTH) {
    return {
      value: '[MAX_DEPTH_EXCEEDED]',
      redactedFields: [],
      truncated: true
    };
  }

  if (typeof value === 'string') {
    const text = redactString(value);
    const truncated = truncateUtf8(text, maxBytes);
    return {
      value: truncated.text,
      redactedFields: truncated.text.includes(REDACTED) ? [path] : [],
      truncated: truncated.truncated
    };
  }

  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'undefined'
  ) {
    return {
      value: value ?? null,
      redactedFields: [],
      truncated: false
    };
  }

  if (typeof value !== 'object') {
    return {
      value: redactString(String(value)),
      redactedFields: [],
      truncated: false
    };
  }

  if (seen.has(value)) {
    return {
      value: '[CIRCULAR]',
      redactedFields: [],
      truncated: true
    };
  }

  seen.add(value);
  const redactedFields: string[] = [];
  let truncated = false;

  if (Array.isArray(value)) {
    const items: unknown[] = [];

    for (const [index, item] of value.entries()) {
      const result = sanitizeValue(
        item,
        maxBytes,
        joinPath(path, String(index)),
        depth + 1,
        seen
      );
      items.push(result.value);
      redactedFields.push(...result.redactedFields);
      truncated ||= result.truncated;
    }

    return {
      value: items,
      redactedFields,
      truncated
    };
  }

  const record: Record<string, unknown> = {};

  for (const [key, item] of Object.entries(value)) {
    const itemPath = joinPath(path, key);

    if (isSensitiveKey(key)) {
      record[key] = REDACTED;
      redactedFields.push(itemPath);
      continue;
    }

    const result = sanitizeValue(
      item,
      maxBytes,
      itemPath,
      depth + 1,
      seen
    );
    record[key] = result.value;
    redactedFields.push(...result.redactedFields);
    truncated ||= result.truncated;
  }

  return {
    value: record,
    redactedFields,
    truncated
  };
}

export function summarizeValue(value: unknown, maxBytes = 8_192): SummaryResult {
  const sanitized = sanitizeValue(value);
  const rawText =
    typeof sanitized.value === 'string'
      ? sanitized.value
      : JSON.stringify(sanitized.value, null, 2);
  const truncated = truncateUtf8(rawText, maxBytes);

  return {
    text: truncated.text,
    redactedFields: sanitized.redactedFields,
    truncated: sanitized.truncated || truncated.truncated
  };
}

export function truncateUtf8(
  text: string,
  maxBytes: number
): { text: string; truncated: boolean } {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length <= maxBytes) {
    return { text, truncated: false };
  }

  const suffix = '\n[TRUNCATED]';
  const suffixBytes = Buffer.byteLength(suffix, 'utf8');
  const sliced = bytes.subarray(0, Math.max(0, maxBytes - suffixBytes));

  return {
    text: `${sliced.toString('utf8')}${suffix}`,
    truncated: true
  };
}
