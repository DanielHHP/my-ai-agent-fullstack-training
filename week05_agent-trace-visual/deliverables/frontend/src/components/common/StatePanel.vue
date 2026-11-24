<template>
  <section
    class="state-panel"
    :class="`state-panel--${state}`"
    :role="state === 'failed' ? 'alert' : 'status'"
    :aria-busy="state === 'loading'"
  >
    <div
      v-if="state === 'loading'"
      class="skeleton"
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </div>
    <span
      v-else
      class="state-panel__mark"
      aria-hidden="true"
    >
      {{ state === 'failed' ? '!' : state === 'empty' ? '∅' : 'i' }}
    </span>
    <h1>{{ displayTitle }}</h1>
    <p>{{ displayMessage }}</p>
    <code v-if="errorCode">{{ errorCode }}</code>
    <div class="state-panel__actions">
      <button
        v-if="state === 'failed'"
        type="button"
        @click="$emit('retry')"
      >
        重试
      </button>
      <RouterLink
        v-if="state === 'empty' && showExample"
        to="/examples/default"
      >
        查看示例轨迹
      </RouterLink>
    </div>
    <slot />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { PageState } from '../../features/trace/page-state';

interface Props {
  state?: PageState;
  title?: string;
  message?: string;
  errorCode?: string;
  showExample?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  state: 'empty',
  title: undefined,
  message: undefined,
  errorCode: undefined,
  showExample: true
});

defineEmits<{
  retry: [];
}>();

const displayTitle = computed(() => {
  if (props.title) {
    return props.title;
  }
  return {
    loading: '正在读取轨迹…',
    empty: '暂无轨迹',
    failed: '轨迹加载失败',
    partial: '轨迹数据不完整',
    ready: ''
  }[props.state];
});

const displayMessage = computed(() => {
  if (props.message) {
    return props.message;
  }
  return {
    loading: '正在建立本地目录索引并校验 Trace 数据。',
    empty: '请启用 Pi 轨迹扩展产生新数据，或先查看示例。',
    failed: '本地服务返回了无法恢复的错误，可重试或检查数据目录。',
    partial: '部分数据可用。',
    ready: ''
  }[props.state];
});
</script>

<style scoped>
.state-panel {
  display: grid;
  max-width: 36rem;
  margin: 4rem auto;
  padding: 2rem;
  justify-items: center;
  gap: 0.7rem;
  text-align: center;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: #fff;
}

.state-panel--failed {
  border-color: #e5b7b7;
  background: #fff8f8;
}

.state-panel__mark {
  display: grid;
  width: 3rem;
  height: 3rem;
  place-items: center;
  border: 1px solid #b9c4d2;
  border-radius: 50%;
  background: #f0f4f8;
  color: #42536a;
  font-size: 1.15rem;
  font-weight: 800;
}

.state-panel--failed .state-panel__mark {
  border-color: #dca2a2;
  background: #fdecec;
  color: #a12626;
}

.state-panel h1 {
  margin: 0;
  font-size: 1.05rem;
}

.state-panel p {
  max-width: 30rem;
  margin: 0;
  color: #667286;
  font-size: 0.82rem;
  line-height: 1.65;
}

.state-panel code {
  padding: 0.2rem 0.4rem;
  border-radius: 0.3rem;
  background: #f0f2f5;
  color: #7d3030;
  font-size: 0.72rem;
}

.state-panel__actions {
  display: flex;
  gap: 0.55rem;
}

.state-panel__actions button,
.state-panel__actions a {
  padding: 0.48rem 0.75rem;
  border: 1px solid #b6c4d6;
  border-radius: 0.48rem;
  background: #f8fafc;
  color: #2f527d;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.skeleton {
  display: grid;
  width: min(22rem, 75vw);
  gap: 0.55rem;
}

.skeleton span {
  height: 0.65rem;
  border-radius: 999px;
  background: linear-gradient(90deg, #e5e9ee 20%, #f5f7f9 50%, #e5e9ee 80%);
  background-size: 200% 100%;
  animation: shimmer 1.25s linear infinite;
}

.skeleton span:nth-child(2) {
  width: 82%;
}

.skeleton span:nth-child(3) {
  width: 58%;
}

@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton span {
    animation: none;
  }
}
</style>
