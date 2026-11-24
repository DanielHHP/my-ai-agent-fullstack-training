import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TraceSummary from '../features/trace/TraceSummary.vue';
import TraceOverview from '../features/trace/TraceOverview.vue';
import CallDetailPanel from '../features/call/CallDetailPanel.vue';
import { deriveTraceSummary } from '../features/trace/trace-data';
import { createParallelTrace } from './fixtures/trace-fixtures';

describe('trace presentation components', () => {
  it('renders all seven summary metrics', () => {
    const trace = createParallelTrace();
    const wrapper = mount(TraceSummary, {
      props: {
        summary: deriveTraceSummary(trace)
      }
    });

    expect(wrapper.findAll('.summary-card')).toHaveLength(7);
    expect(wrapper.text()).toContain('4.00 s');
    expect(wrapper.text()).toContain('model-b');
  });

  it('renders the compressed overview and emits a seek ratio', async () => {
    const trace = createParallelTrace();
    const wrapper = mount(TraceOverview, {
      props: {
        trace,
        selectedCallId: 'model-1'
      }
    });

    expect(wrapper.findAll('.overview-bucket')).toHaveLength(24);
    expect(wrapper.find('.trace-overview__selected').exists()).toBe(true);

    await wrapper.findAll('.overview-bucket')[12]?.trigger('click');

    const ratio = wrapper.emitted('seek')?.[0]?.[0];
    expect(ratio).toBeTypeOf('number');
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
  });

  it('renders selection guidance and basic selected-call facts', () => {
    const trace = createParallelTrace();
    const empty = mount(CallDetailPanel, {
      props: {
        call: null,
        trace
      }
    });
    expect(empty.text()).toContain('选择一个调用');

    const selected = mount(CallDetailPanel, {
      props: {
        call: trace.calls[0] ?? null,
        trace
      }
    });
    expect(selected.text()).toContain('model-1');
    expect(selected.text()).toContain('test-provider');
    expect(selected.text()).toContain('TTFT');
    expect(selected.text()).toContain('100 ms');
  });
});
