import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CallToolbar from '../features/call/CallToolbar.vue';

afterEach(() => {
  vi.useRealTimers();
});

describe('CallToolbar', () => {
  it('debounces search and emits filter and fold actions', async () => {
    vi.useFakeTimers();
    const wrapper = mount(CallToolbar, {
      props: {
        query: '',
        types: [],
        statuses: [],
        foldMode: 'turn',
        matchedCount: 5,
        totalCount: 5
      }
    });

    await wrapper.get('input[type="search"]').setValue('deepseek');
    expect(wrapper.emitted('update-query')).toBeUndefined();
    vi.advanceTimersByTime(150);
    expect(wrapper.emitted('update-query')?.[0]).toEqual(['deepseek']);

    await wrapper.get('.filter-switch button:nth-child(4)').trigger('click');
    await wrapper.get('.fold-switch button:nth-child(2)').trigger('click');

    expect(wrapper.emitted('update-filter')?.[0]).toEqual(['failed']);
    expect(wrapper.emitted('update:foldMode')?.[0]).toEqual(['tool-call']);
  });

  it('shows local/full scope, zero results, and a clear entry', async () => {
    const wrapper = mount(CallToolbar, {
      props: {
        query: 'missing',
        types: [],
        statuses: ['failed'],
        foldMode: 'tool-call',
        matchedCount: 0,
        totalCount: 5
      }
    });

    expect(wrapper.get('[data-testid="result-scope"]').text()).toBe(
      '局部结果 0 / 全部 5'
    );
    expect(wrapper.get('[role="status"]').text()).toContain(
      '未找到匹配调用'
    );
    await wrapper.get('[role="status"] button').trigger('click');
    expect(wrapper.emitted('clear')).toHaveLength(1);
    expect(
      wrapper.get('.fold-switch button:nth-child(2)').attributes('aria-pressed')
    ).toBe('true');
  });

  it('reports full result scope when no query or filter is active', () => {
    const wrapper = mount(CallToolbar, {
      props: {
        query: '',
        types: [],
        statuses: [],
        foldMode: 'turn',
        matchedCount: 5,
        totalCount: 5
      }
    });

    expect(wrapper.get('[data-testid="result-scope"]').text()).toBe(
      '全量结果 5'
    );
    expect(wrapper.find('.clear-button').exists()).toBe(false);
  });

  it('clears an active local result without clearing fold mode', async () => {
    const wrapper = mount(CallToolbar, {
      props: {
        query: 'read',
        types: ['tool'],
        statuses: [],
        foldMode: 'tool-call',
        matchedCount: 2,
        totalCount: 5
      }
    });

    await wrapper.get('.clear-button').trigger('click');

    expect(wrapper.emitted('clear')).toHaveLength(1);
    expect(
      wrapper.get('.fold-switch button:nth-child(2)').attributes('aria-pressed')
    ).toBe('true');
  });
});
