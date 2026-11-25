import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { SessionListItem, TraceListItem, Workspace } from '@pi-trace-visual/shared';
import NavigationPanel from '../components/layout/NavigationPanel.vue';

const workspace: Workspace = {
  id: 'local',
  name: 'Local Pi traces',
  sourceType: 'filesystem',
  readOnly: true
};
const sessions: SessionListItem[] = [
  {
    id: 'session-1',
    name: 'First session',
    cwdSummary: '<workspace>/one',
    traceCount: 2,
    lastActivityAt: '2026-01-01T00:01:00.000Z'
  },
  {
    id: 'session-2',
    name: 'Second session',
    cwdSummary: '<workspace>/two',
    traceCount: 1,
    lastActivityAt: '2026-01-01T00:02:00.000Z'
  }
];
const traces: TraceListItem[] = [
  {
    traceId: 'trace-2',
    startedAt: '2026-01-01T00:02:00.000Z',
    endedAt: '2026-01-01T00:02:05.000Z',
    totalDurationMs: 5_000,
    turnCount: 2,
    callCount: 3,
    modelCallCount: 2,
    toolCallCount: 1,
    errorCount: 0,
    mainModel: 'model-a',
    status: 'completed',
    completeness: 'complete'
  },
  {
    traceId: 'trace-1',
    startedAt: '2026-01-01T00:01:00.000Z',
    endedAt: '2026-01-01T00:01:03.000Z',
    totalDurationMs: 3_000,
    turnCount: 1,
    callCount: 2,
    modelCallCount: 1,
    toolCallCount: 1,
    errorCount: 0,
    mainModel: 'model-a',
    status: 'completed',
    completeness: 'complete'
  }
];

function mountNavigation() {
  return mount(NavigationPanel, {
    props: {
      workspaces: [workspace],
      sessions,
      tracesBySession: {
        'session-1': traces
      },
      selectedSessionId: 'session-1',
      selectedTraceId: 'trace-2',
      loading: false,
      error: null
    },
    global: {
      stubs: {
        RouterLink: {
          template: '<a><slot /></a>'
        }
      }
    }
  });
}

describe('NavigationPanel', () => {
  it('lists every Trace in the selected Session and marks current selection', () => {
    const wrapper = mountNavigation();
    const traceButtons = wrapper.findAll('.trace-button');

    expect(traceButtons).toHaveLength(2);
    expect(traceButtons[0]?.attributes('aria-current')).toBe('true');
    expect(wrapper.text()).toContain('2 Turn · 3 Call');
  });

  it('switches to another Trace in the same Session', async () => {
    const wrapper = mountNavigation();

    await wrapper.findAll('.trace-button')[1]?.trigger('click');

    expect(wrapper.emitted('select-trace')?.[0]).toEqual(['trace-1']);
  });

  it('switches Sessions from the workspace navigation', async () => {
    const wrapper = mountNavigation();

    await wrapper.findAll('.session-button')[1]?.trigger('click');

    expect(wrapper.emitted('select-session')?.[0]).toEqual(['session-2']);
  });

  it('leaves the Trace loading state when session data arrives', async () => {
    const wrapper = mount(NavigationPanel, {
      props: {
        workspaces: [workspace],
        sessions,
        tracesBySession: {},
        selectedSessionId: 'session-1',
        selectedTraceId: null,
        loading: false,
        error: null
      },
      global: {
        stubs: {
          RouterLink: {
            template: '<a><slot /></a>'
          }
        }
      }
    });

    expect(wrapper.text()).toContain('正在读取 Trace');

    await wrapper.setProps({
      tracesBySession: {
        'session-1': traces
      }
    });

    expect(wrapper.text()).not.toContain('正在读取 Trace');
    expect(wrapper.findAll('.trace-button')).toHaveLength(2);
  });

  it('shows a static example navigation state without catalog data', () => {
    const wrapper = mount(NavigationPanel, {
      props: {
        workspaces: [],
        sessions: [],
        tracesBySession: {},
        selectedSessionId: null,
        selectedTraceId: null,
        exampleMode: true,
        loading: false,
        error: null
      },
      global: {
        stubs: {
          RouterLink: {
            template: '<a><slot /></a>'
          }
        }
      }
    });

    expect(wrapper.text()).toContain('内置脱敏轨迹');
    expect(wrapper.text()).toContain('示例模式');
    expect(wrapper.text()).toContain('不请求工作区');
    expect(wrapper.text()).not.toContain('正在发现本地工作区');
  });
});
