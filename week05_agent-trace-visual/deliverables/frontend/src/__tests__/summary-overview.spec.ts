import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TraceSummary from '../features/trace/TraceSummary.vue';
import TraceOverview from '../features/trace/TraceOverview.vue';
import CallDetailPanel from '../features/call/CallDetailPanel.vue';
import { deriveTraceSummary } from '../features/trace/trace-data';
import { createParallelTrace } from '../test/factories/trace-factory';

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

  it('renders horizontal model/tool lanes with TTFT proportion and selection', async () => {
    const trace = createParallelTrace();
    const wrapper = mount(TraceOverview, {
      props: {
        trace,
        selectedCallId: 'model-1',
        timeMode: 'equal-step'
      }
    });

    expect(wrapper.findAll('.overview-lane')).toHaveLength(2);
    expect(
      wrapper
        .get('[data-lane-type="model"]')
        .findAll('[data-overview-call-id]')
    ).toHaveLength(2);
    expect(
      wrapper
        .get('[data-lane-type="tool"]')
        .findAll('[data-overview-call-id]')
    ).toHaveLength(3);
    expect(wrapper.find('.overview-call--model').exists()).toBe(true);
    expect(wrapper.find('.overview-call--tool').exists()).toBe(true);
    expect(
      wrapper.get('[data-overview-call-id="model-1"] .overview-call__ttft')
        .attributes('style')
    ).toContain('10%');
    expect(
      wrapper
        .find('[data-overview-call-id="tool-1"] .overview-call__ttft')
        .exists()
    ).toBe(false);
    expect(
      wrapper
        .get('[data-overview-call-id="model-1"]')
        .attributes('aria-pressed')
    ).toBe('true');

    await wrapper.get('[data-overview-call-id="tool-1"]').trigger('click');

    expect(wrapper.emitted('select-call')?.[0]).toEqual(['tool-1']);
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
