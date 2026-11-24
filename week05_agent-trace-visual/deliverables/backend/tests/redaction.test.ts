import { describe, expect, it } from 'vitest';
import { sanitizeValue, summarizeValue, truncateUtf8 } from '../src/domain/redaction.js';

describe('redaction', () => {
  it('redacts sensitive keys without removing token usage counters', () => {
    const result = sanitizeValue({
      authorization: 'Bearer abc',
      password: 'secret-value',
      totalTokens: 42,
      nested: {
        apiKey: 'sk-abcdefghijklmnop'
      }
    });

    expect(result.value).toEqual({
      authorization: '[REDACTED]',
      password: '[REDACTED]',
      totalTokens: 42,
      nested: {
        apiKey: '[REDACTED]'
      }
    });
    expect(result.redactedFields).toEqual(
      expect.arrayContaining(['authorization', 'password', 'nested.apiKey'])
    );
  });

  it('redacts bearer and API-key strings in summaries', () => {
    const summary = summarizeValue(
      'Authorization: Bearer abc.def\nkey=sk-123456789012345'
    );

    expect(summary.text).not.toContain('abc.def');
    expect(summary.text).not.toContain('sk-123456789012345');
  });

  it('marks byte-limited content as truncated', () => {
    const result = truncateUtf8('abcdef', 4);
    expect(result.truncated).toBe(true);
    expect(result.text).toContain('[TRUNCATED]');
  });
});
