import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { CatalogWarning } from '@pi-trace-visual/shared';
import CatalogWarningBanner from '../components/common/CatalogWarningBanner.vue';

const warnings: CatalogWarning[] = Array.from({ length: 7 }, (_, index) => ({
  code: index === 0 ? 'TRACE_PARSE_FAILED' : 'TRACE_INVARIANT_FAILED',
  file: `v1/sessions/session/trace-${index}.json`,
  message: `Trace ${index} could not be loaded.`
}));

describe('CatalogWarningBanner', () => {
  it('shows a non-blocking summary and limits expanded details', () => {
    const wrapper = mount(CatalogWarningBanner, {
      props: { warnings }
    });

    expect(wrapper.get('[role="status"]').text()).toContain('7 个轨迹文件未加载');
    expect(wrapper.text()).toContain('其余可读取的轨迹仍可正常浏览');
    expect(wrapper.findAll('li')).toHaveLength(5);
    expect(wrapper.text()).toContain('另有 2 个错误未展开显示');
  });

  it('renders nothing without warnings', () => {
    const wrapper = mount(CatalogWarningBanner, {
      props: { warnings: [] }
    });

    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });
});
