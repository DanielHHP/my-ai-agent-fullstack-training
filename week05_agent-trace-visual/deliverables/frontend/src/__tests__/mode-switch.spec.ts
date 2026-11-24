import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import TraceToolbar from '../features/trace/TraceToolbar.vue';
import TimelineCallRow from '../features/trace/TimelineCallRow.vue';
import { useViewStore } from '../stores/view';
import { calculateTimelineLayout } from '../features/trace/trace-data';
import { createParallelTrace } from './fixtures/trace-fixtures';

describe('time mode switching', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('switches the selected view mode independently of the trace data', async () => {
    const store = useViewStore();
    const wrapper = mount(TraceToolbar, {
      props: {
        timeMode: store.timeMode,
        zoom: store.zoom,
        hasSelection: false
      }
    });

    const buttons = wrapper.findAll('.mode-switch button');
    expect(buttons[0]?.attributes('aria-pressed')).toBe('true');

    await buttons[1]?.trigger('click');
    const emittedMode = wrapper.emitted('update:timeMode')?.[0]?.[0];

    expect(emittedMode).toBe('equal-step');
    store.setTimeMode('equal-step');
    expect(store.timeMode).toBe('equal-step');
    expect(store.foldMode).toBe('turn');
  });

  it('keeps the real timestamp and duration text in both visual layouts', () => {
    const trace = createParallelTrace();
    const call = trace.calls[0];
    if (!call) {
      throw new Error('fixture call missing');
    }
    const durationLayout = calculateTimelineLayout(trace, 'duration').byCallId.get(
      call.id
    );
    const equalLayout = calculateTimelineLayout(trace, 'equal-step').byCallId.get(
      call.id
    );
    if (!durationLayout || !equalLayout) {
      throw new Error('layout missing');
    }

    const durationRow = mount(TimelineCallRow, {
      props: {
        call,
        layout: durationLayout,
        selected: false
      }
    });
    const equalRow = mount(TimelineCallRow, {
      props: {
        call,
        layout: equalLayout,
        selected: false
      }
    });

    expect(durationRow.find('.timeline-call__timing').text()).toBe(
      equalRow.find('.timeline-call__timing').text()
    );
    expect(durationRow.text()).toContain('1.00 s');
  });

  it('emits zoom and locate actions from toolbar controls', async () => {
    const wrapper = mount(TraceToolbar, {
      props: {
        timeMode: 'duration',
        zoom: 1.5,
        hasSelection: true
      }
    });

    await wrapper.get('[aria-label="放大时间轴"]').trigger('click');
    await wrapper.get('[aria-label="缩小时间轴"]').trigger('click');
    await wrapper.get('.locate-button').trigger('click');

    expect(wrapper.emitted('zoom-in')).toHaveLength(1);
    expect(wrapper.emitted('zoom-out')).toHaveLength(1);
    expect(wrapper.emitted('locate')).toHaveLength(1);

    await wrapper.setProps({
      zoom: 4,
      hasSelection: false
    });
    expect(wrapper.get('[aria-label="放大时间轴"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('.locate-button').attributes('disabled')).toBeDefined();
  });
});
