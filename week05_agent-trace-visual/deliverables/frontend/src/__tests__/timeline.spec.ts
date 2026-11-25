import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TurnTimeline from '../features/trace/TurnTimeline.vue';
import {
  createInteractionTrace,
  createParallelTrace
} from '../test/factories/trace-factory';

describe('TurnTimeline', () => {
  it('renders Turn groups, parallel markers, and call selection', async () => {
    const trace = createParallelTrace();
    const wrapper = mount(TurnTimeline, {
      props: {
        trace,
        timeMode: 'duration',
        zoom: 1,
        selectedCallId: null
      }
    });

    expect(wrapper.findAll('.turn-group')).toHaveLength(2);
    expect(wrapper.text()).toContain('Turn 1');
    expect(wrapper.text()).toContain('Turn 2');
    expect(wrapper.text()).toContain('并行组 3');

    await wrapper.find('[data-call-id="tool-1"]').trigger('click');

    expect(wrapper.emitted('select-call')?.[0]).toEqual(['tool-1']);
  });

  it('renders chronological waterfall rows with summaries and without overview TTFT', () => {
    const trace = createInteractionTrace();
    const wrapper = mount(TurnTimeline, {
      props: {
        trace,
        timeMode: 'duration',
        zoom: 1,
        selectedCallId: null
      }
    });

    const firstTurn = wrapper.get('[data-turn-id="turn-1"]');
    const callIds = firstTurn
      .findAll('[data-call-id]')
      .map((row) => row.attributes('data-call-id'));

    expect(callIds).toEqual([
      'model-1',
      'tool-read',
      'tool-shell',
      'tool-failed'
    ]);
    expect(firstTurn.find('.timeline-call__ttft').exists()).toBe(false);
    expect(
      firstTurn
        .get('[data-call-id="tool-read"]')
        .get('.timeline-call__summary')
        .text()
    ).toContain('README content');
  });
});
