import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TurnTimeline from '../features/trace/TurnTimeline.vue';
import { createParallelTrace } from './fixtures/trace-fixtures';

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
});
