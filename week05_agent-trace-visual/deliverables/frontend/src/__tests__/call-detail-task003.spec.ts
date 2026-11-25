import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CallDetailPanel from '../features/call/CallDetailPanel.vue';
import RawDataViewer from '../features/call/RawDataViewer.vue';
import { createInteractionTrace } from '../test/factories/trace-factory';

const apiMocks = vi.hoisted(() => ({
  getCallRaw: vi.fn()
}));

vi.mock('../api/traces', () => ({
  getCallRaw: apiMocks.getCallRaw
}));

describe('TASK-003 call details', () => {
  beforeEach(() => {
    apiMocks.getCallRaw.mockReset();
  });

  it('shows model TTFT, unknown TTFT, tokens, and generation duration separately', () => {
    const trace = createInteractionTrace();
    const known = trace.calls.find((call) => call.id === 'model-1');
    const unknown = trace.calls.find((call) => call.id === 'model-2');
    if (!known || !unknown) {
      throw new Error('model fixtures missing');
    }

    const knownWrapper = mount(CallDetailPanel, {
      props: { call: known, trace }
    });
    const unknownWrapper = mount(CallDetailPanel, {
      props: { call: unknown, trace }
    });

    expect(factValue(knownWrapper, 'TTFT')).toBe('100 ms');
    expect(factValue(knownWrapper, '生成整体耗时')).toBe('900 ms');
    expect(knownWrapper.text()).toContain('总计 30');
    expect(unknownWrapper.text()).toContain('未知');
    expect(factValue(unknownWrapper, 'TTFT')).toBe('未知');
    expect(factValue(unknownWrapper, '生成整体耗时')).toBe('1.10 s');
    expect(unknownWrapper.text()).toContain('不使用生成整体耗时代替');
  });

  it('shows tool summaries and only evidence-backed parent/child relationships', () => {
    const trace = createInteractionTrace();
    const model = trace.calls.find((call) => call.id === 'model-1');
    const tool = trace.calls.find((call) => call.id === 'tool-read');
    const failed = trace.calls.find((call) => call.id === 'tool-failed');
    if (!model || !tool || !failed) {
      throw new Error('relationship fixtures missing');
    }

    const toolWrapper = mount(CallDetailPanel, {
      props: { call: tool, trace }
    });
    const parentWrapper = mount(CallDetailPanel, {
      props: { call: model, trace }
    });
    const failedWrapper = mount(CallDetailPanel, {
      props: { call: failed, trace }
    });

    expect(toolWrapper.text()).toContain('docs/README.md');
    expect(toolWrapper.text()).toContain('README content');
    expect(toolWrapper.text()).toContain('model-1');
    expect(toolWrapper.text()).toContain('nestedCalls');
    expect(parentWrapper.text()).toContain('read · tool-read');
    expect(parentWrapper.text()).toContain('nestedCalls');
    expect(failedWrapper.text()).toContain('EACCES: permission denied');
    expect(failedWrapper.text()).not.toContain('时间重叠父级');
  });

  it('uses explicit Trace relations when parentCallId is absent', () => {
    const trace = createInteractionTrace();
    const tool = trace.calls.find((call) => call.id === 'tool-read');
    if (!tool || tool.type !== 'tool') {
      throw new Error('relation-only tool fixture missing');
    }
    tool.parentCallId = null;
    trace.relations = [
      {
        kind: 'parent-child',
        callIds: ['model-1', 'tool-read'],
        evidence: 'event-correlation'
      }
    ];

    const wrapper = mount(CallDetailPanel, {
      props: { call: tool, trace }
    });

    expect(wrapper.text()).toContain('model-1');
    expect(wrapper.text()).toContain('event-correlation');
    expect(wrapper.text()).not.toContain('nestedCalls');
    expect(wrapper.text()).not.toContain('未知（无显式父级证据）');
  });

  it('does not invent nestedCalls for a relation-only child', () => {
    const trace = createInteractionTrace();
    const model = trace.calls.find((call) => call.id === 'model-1');
    if (!model) {
      throw new Error('parent fixture missing');
    }
    for (const call of trace.calls) {
      call.parentCallId = null;
    }
    trace.relations = [
      {
        kind: 'parent-child',
        callIds: ['model-1', 'tool-read'],
        evidence: 'event-correlation'
      }
    ];

    const wrapper = mount(CallDetailPanel, {
      props: { call: model, trace }
    });

    expect(wrapper.text()).toContain('event-correlation');
    expect(wrapper.text()).not.toContain('nestedCalls');
  });

  it('keeps hidden-selection meaning visible in the detail panel', () => {
    const trace = createInteractionTrace();
    const call = trace.calls.find((candidate) => candidate.id === 'tool-read');
    if (!call) {
      throw new Error('selected fixture missing');
    }

    const wrapper = mount(CallDetailPanel, {
      props: {
        call,
        trace,
        hiddenByFilter: true,
        hiddenByFold: true
      }
    });

    expect(wrapper.text()).toContain('选中调用未包含在当前筛选结果中');
    expect(wrapper.text()).toContain('选中调用位于折叠内容中');
  });
});

describe('RawDataViewer', () => {
  beforeEach(() => {
    apiMocks.getCallRaw.mockReset();
  });

  it('does not request raw data before the user expands it', async () => {
    const trace = createInteractionTrace();
    const call = trace.calls.find((candidate) => candidate.id === 'tool-read');
    if (!call) {
      throw new Error('raw fixture missing');
    }
    apiMocks.getCallRaw.mockResolvedValue({
      callId: call.id,
      contentType: 'application/json',
      content: {
        arguments: { path: 'docs/README.md' },
        result: { text: '<img src=x onerror=alert(1)>' }
      },
      truncated: true,
      redactedFields: ['arguments.apiKey']
    });
    const wrapper = mount(RawDataViewer, {
      props: { traceId: trace.traceId, call }
    });

    expect(apiMocks.getCallRaw).not.toHaveBeenCalled();
    expect(wrapper.get('.raw-viewer__toggle').attributes('aria-expanded')).toBe(
      'false'
    );

    await wrapper.get('.raw-viewer__toggle').trigger('click');
    await flushPromises();

    expect(apiMocks.getCallRaw).toHaveBeenCalledWith(trace.traceId, call.id);
    expect(wrapper.get('.raw-viewer__toggle').attributes('aria-expanded')).toBe(
      'true'
    );
    expect(wrapper.text()).toContain('内容已截断');
    expect(wrapper.text()).toContain('arguments.apiKey');
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>');
    expect(wrapper.find('img').exists()).toBe(false);

    await wrapper.get('.raw-viewer__toggle').trigger('click');
    expect(wrapper.get('.raw-viewer__toggle').attributes('aria-expanded')).toBe(
      'false'
    );
    await wrapper.get('.raw-viewer__toggle').trigger('click');
    expect(apiMocks.getCallRaw).toHaveBeenCalledTimes(1);
  });

  it('renders failed raw loads without exposing a local path', async () => {
    const trace = createInteractionTrace();
    const call = trace.calls.find((candidate) => candidate.id === 'tool-read');
    if (!call) {
      throw new Error('raw failure fixture missing');
    }
    apiMocks.getCallRaw.mockRejectedValue(new Error('/secret/path'));
    const wrapper = mount(RawDataViewer, {
      props: { traceId: trace.traceId, call }
    });

    await wrapper.get('.raw-viewer__toggle').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain(
      'RAW_PAYLOAD_UNAVAILABLE'
    );
    expect(wrapper.text()).not.toContain('/secret/path');
  });

  it('renders the loading state while raw content is in flight', async () => {
    const trace = createInteractionTrace();
    const call = trace.calls.find((candidate) => candidate.id === 'tool-read');
    if (!call) {
      throw new Error('raw loading fixture missing');
    }
    let resolveRaw: ((value: unknown) => void) | undefined;
    apiMocks.getCallRaw.mockReturnValue(
      new Promise((resolve) => {
        resolveRaw = resolve;
      })
    );
    const wrapper = mount(RawDataViewer, {
      props: { traceId: trace.traceId, call }
    });

    await wrapper.get('.raw-viewer__toggle').trigger('click');
    expect(wrapper.get('[role="status"]').text()).toContain(
      '正在读取并脱敏原始内容'
    );

    resolveRaw?.({
      callId: call.id,
      contentType: 'text/plain',
      content: 'loaded',
      truncated: false,
      redactedFields: []
    });
    await flushPromises();
    expect(wrapper.text()).toContain('loaded');
  });

  it('disables raw expansion when a call has no raw reference', () => {
    const trace = createInteractionTrace();
    const call = trace.calls.find((candidate) => candidate.id === 'model-1');
    if (!call) {
      throw new Error('raw-disabled fixture missing');
    }

    const wrapper = mount(RawDataViewer, {
      props: { traceId: trace.traceId, call }
    });

    expect(wrapper.get('.raw-viewer__toggle').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('没有可读取的原始内容');
    expect(apiMocks.getCallRaw).not.toHaveBeenCalled();
  });

  it('explains that example data intentionally has no raw payload', () => {
    const trace = createInteractionTrace();
    trace.isExample = true;
    for (const call of trace.calls) {
      call.parentCallId = null;
      if (call.type === 'tool') {
        call.tool.rawRef = null;
      }
    }
    const call = trace.calls.find((candidate) => candidate.id === 'tool-read');
    if (!call) {
      throw new Error('example tool fixture missing');
    }

    const wrapper = mount(RawDataViewer, {
      props: {
        traceId: trace.traceId,
        call,
        isExample: true
      }
    });

    expect(wrapper.get('.raw-viewer__toggle').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('示例数据不提供 raw 文件');
    expect(apiMocks.getCallRaw).not.toHaveBeenCalled();
  });
});

function factValue(
  wrapper: ReturnType<typeof mount>,
  label: string
): string {
  const row = wrapper
    .findAll('.detail-facts div')
    .find((candidate) => candidate.find('dt').text() === label);
  return row?.find('dd').text() ?? '';
}
