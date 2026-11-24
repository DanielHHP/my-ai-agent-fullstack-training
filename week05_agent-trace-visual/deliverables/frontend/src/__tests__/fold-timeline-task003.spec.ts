import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TurnTimeline from '../features/trace/TurnTimeline.vue';
import { createTask003InteractionTrace } from './fixtures/trace-fixtures';

describe('TASK-003 timeline folding', () => {
  const trace = createTask003InteractionTrace();

  it('folds one Turn independently and keeps title, status, and call count', async () => {
    const wrapper = mount(TurnTimeline, {
      props: {
        trace,
        visibleCalls: trace.calls,
        timeMode: 'duration',
        foldMode: 'turn',
        foldedTurnIds: ['turn-1'],
        collapsedToolTurnIds: [],
        zoom: 1,
        selectedCallId: 'tool-read'
      }
    });

    const turnOne = wrapper.get('[data-turn-id="turn-1"]');
    const turnTwo = wrapper.get('[data-turn-id="turn-2"]');
    expect(turnOne.text()).toContain('Turn 1');
    expect(turnOne.text()).toContain('4 Call');
    expect(turnOne.text()).toContain('成功');
    expect(turnOne.text()).toContain('已选中调用在折叠内容中');
    expect(turnOne.findAll('[data-call-id]')).toHaveLength(0);
    expect(turnTwo.findAll('[data-call-id]').length).toBeGreaterThan(0);

    await turnOne.get('.turn-group__fold').trigger('click');
    expect(wrapper.emitted('toggle-turn')?.[0]).toEqual(['turn-1']);
  });

  it('keeps model rows visible while folding tool calls into one summary row', async () => {
    const wrapper = mount(TurnTimeline, {
      props: {
        trace,
        visibleCalls: trace.calls,
        timeMode: 'equal-step',
        foldMode: 'tool-call',
        foldedTurnIds: [],
        collapsedToolTurnIds: ['turn-1'],
        zoom: 1,
        selectedCallId: 'tool-shell'
      }
    });

    const turnOne = wrapper.get('[data-turn-id="turn-1"]');
    expect(turnOne.find('[data-call-id="model-1"]').exists()).toBe(true);
    expect(turnOne.find('[data-call-id="tool-read"]').exists()).toBe(false);
    expect(turnOne.find('[data-call-id="tool-shell"]').exists()).toBe(false);
    expect(turnOne.text()).toContain('3 个工具调用');
    expect(turnOne.text()).toContain('已选中调用在折叠内容中');
    expect(
      wrapper
        .find('[data-turn-id="turn-2"] [data-call-id="model-2"]')
        .exists()
    ).toBe(true);

    await turnOne.get('.tool-fold-summary').trigger('click');
    expect(wrapper.emitted('toggle-tool-group')?.[0]).toEqual(['turn-1']);
  });

  it('renders a zero-result state with a clear-filter action', async () => {
    const wrapper = mount(TurnTimeline, {
      props: {
        trace,
        visibleCalls: [],
        timeMode: 'duration',
        foldMode: 'tool-call',
        foldedTurnIds: [],
        collapsedToolTurnIds: [],
        zoom: 1,
        selectedCallId: 'tool-read'
      }
    });

    expect(wrapper.text()).toContain('未找到匹配调用');
    expect(wrapper.text()).toContain('汇总和时间范围仍保留全量数据');
    await wrapper.get('.turn-timeline__zero button').trigger('click');
    expect(wrapper.emitted('clear-filter')).toHaveLength(1);
  });
});
