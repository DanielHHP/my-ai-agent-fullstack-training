import { describe, expect, it } from 'vitest';
import {
  assistantError,
  assistantStatus,
  firstOutputType,
  isAssistantMessage,
  normalizeUsage,
  summarizeMessageContent
} from '../src/extension/message-utils.js';

describe('Pi message utilities', () => {
  it('recognizes assistant messages only', () => {
    expect(isAssistantMessage({ role: 'assistant' })).toBe(true);
    expect(isAssistantMessage({ role: 'user' })).toBe(false);
    expect(isAssistantMessage(null)).toBe(false);
  });

  it('summarizes text, thinking, tool blocks and ignores unknown blocks', () => {
    expect(summarizeMessageContent('plain text')).toBe('plain text');
    expect(summarizeMessageContent({ text: 'ignored' })).toBe('');
    expect(
      summarizeMessageContent([
        'prefix',
        { type: 'text', text: 'answer' },
        { type: 'thinking', thinking: 'reasoning' },
        { type: 'toolCall', name: 'read' },
        { type: 'image' },
        null
      ])
    ).toBe('prefix\nanswer\nreasoning\n[tool: read]');
  });

  it('maps assistant completion states', () => {
    expect(assistantStatus('aborted')).toBe('cancelled');
    expect(assistantStatus('error')).toBe('failed');
    expect(assistantStatus('pending')).toBe('unknown');
    expect(assistantStatus('deferred')).toBe('unknown');
    expect(assistantStatus('stop')).toBe('success');
  });

  it('extracts only non-empty assistant errors', () => {
    expect(
      assistantError({
        role: 'assistant',
        errorMessage: 'failed'
      })
    ).toBe('failed');
    expect(
      assistantError({
        role: 'assistant',
        errorMessage: ' '
      })
    ).toBeNull();
    expect(assistantError({ role: 'assistant' })).toBeNull();
  });

  it('maps first output event categories', () => {
    expect(firstOutputType('thinking_delta')).toBe('thinking');
    expect(firstOutputType('text_start')).toBe('text');
    expect(firstOutputType('toolcall_delta')).toBe('tool_call');
    expect(firstOutputType('start')).toBeNull();
  });

  it('normalizes valid usage and rejects invalid counters', () => {
    expect(
      normalizeUsage({
        input: 1.9,
        output: -1,
        totalTokens: Number.NaN,
        cacheRead: 2,
        cacheWrite: '3',
        reasoning: 4
      })
    ).toEqual({
      input: 1,
      output: null,
      totalTokens: null,
      cacheRead: 2,
      cacheWrite: null,
      reasoning: 4
    });
    expect(normalizeUsage(null)).toEqual({
      input: null,
      output: null,
      totalTokens: null,
      cacheRead: null,
      cacheWrite: null,
      reasoning: null
    });
  });
});
