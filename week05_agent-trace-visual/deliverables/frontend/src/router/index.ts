import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/traces'
    },
    {
      path: '/traces/:traceId?',
      name: 'trace-browser',
      component: () => import('../features/trace/TraceBrowserView.vue'),
      meta: {
        title: '轨迹浏览'
      }
    },
    {
      path: '/examples/:exampleId?',
      name: 'example-trace',
      component: () => import('../features/trace/TraceBrowserView.vue'),
      meta: {
        title: '示例轨迹',
        example: true
      }
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../components/common/StatePanel.vue'),
      meta: {
        title: '页面不存在'
      }
    }
  ]
});

router.afterEach((to) => {
  const title =
    typeof to.meta.title === 'string' ? to.meta.title : '轨迹浏览';
  document.title = `${title} · Pi 轨迹可视化器`;
});

export default router;
