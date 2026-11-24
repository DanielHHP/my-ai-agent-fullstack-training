<template>
  <section
    class="trace-summary"
    aria-label="Trace 汇总"
  >
    <article class="summary-card summary-card--accent">
      <span>总时长</span>
      <strong>{{ formatDuration(summary.totalDurationMs) }}</strong>
      <small>墙钟时间</small>
    </article>
    <article class="summary-card">
      <span>Turn</span>
      <strong>{{ summary.turnCount }}</strong>
      <small>已完成分组</small>
    </article>
    <article class="summary-card">
      <span>调用总数</span>
      <strong>{{ summary.callCount }}</strong>
      <small>模型 + 工具</small>
    </article>
    <article class="summary-card">
      <span>模型调用</span>
      <strong>{{ summary.modelCallCount }}</strong>
      <small>固定展示</small>
    </article>
    <article class="summary-card">
      <span>工具调用</span>
      <strong>{{ summary.toolCallCount }}</strong>
      <small>可折叠能力预留</small>
    </article>
    <article
      class="summary-card"
      :class="{ 'summary-card--danger': summary.errorCount > 0 }"
    >
      <span>错误</span>
      <strong>{{ summary.errorCount }}</strong>
      <small>仅失败状态</small>
    </article>
    <article class="summary-card summary-card--model">
      <span>主要模型</span>
      <strong>{{ summary.mainModel ?? '未知' }}</strong>
      <small>按次数 / 耗时 / 时间</small>
    </article>
  </section>
</template>

<script setup lang="ts">
import type { TraceSummary } from '@pi-trace-visual/shared';
import { formatDuration } from './trace-data';

defineProps<{
  summary: TraceSummary;
}>();
</script>

<style scoped>
.trace-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr));
  gap: 0.65rem;
}

.summary-card {
  display: grid;
  min-width: 0;
  gap: 0.28rem;
  padding: 0.85rem;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: #fff;
}

.summary-card span,
.summary-card small {
  color: #6d788a;
  font-size: 0.7rem;
}

.summary-card strong {
  overflow: hidden;
  color: #18212f;
  font-size: 1.25rem;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-card--accent {
  border-color: #a9c3e8;
  background: #f3f7fd;
}

.summary-card--danger {
  border-color: #edbaba;
  background: #fff6f6;
}

.summary-card--danger strong {
  color: #a52323;
}

.summary-card--model strong {
  color: #24508d;
  font-size: 0.78rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
  white-space: normal;
}

@media (max-width: 767px) {
  .trace-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
