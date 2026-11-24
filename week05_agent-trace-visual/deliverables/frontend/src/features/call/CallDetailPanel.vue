<template>
  <section class="call-detail">
    <div
      v-if="!call"
      class="call-detail__empty"
    >
      <span class="call-detail__empty-mark">↖</span>
      <h2>选择一个调用</h2>
      <p>点击时间轴中的调用，查看基础时间和 Turn 信息。</p>
    </div>

    <template v-else>
      <header class="call-detail__header">
        <p class="call-detail__eyebrow">
          {{ call.type === 'model' ? '模型调用' : '工具调用' }}
        </p>
        <h2>{{ call.name }}</h2>
        <div class="call-detail__badges">
          <span :class="`status-badge status-badge--${call.status}`">
            {{ statusLabel(call.status) }}
          </span>
          <span class="neutral-badge">{{ call.turnId }}</span>
        </div>
      </header>

      <dl class="call-detail__facts">
        <div>
          <dt>调用 ID</dt>
          <dd>{{ call.id }}</dd>
        </div>
        <div>
          <dt>开始时间</dt>
          <dd>{{ formatTimestamp(call.startedAt) }}</dd>
        </div>
        <div>
          <dt>持续时长</dt>
          <dd>{{ formatDuration(call.durationMs) }}</dd>
        </div>
        <div>
          <dt>父调用</dt>
          <dd>{{ call.parentCallId ?? '无显式父调用' }}</dd>
        </div>
        <div v-if="call.type === 'model'">
          <dt>Provider / 模型</dt>
          <dd>{{ call.model.provider }} / {{ call.model.model }}</dd>
        </div>
        <div v-else>
          <dt>工具名称</dt>
          <dd>{{ call.tool.toolName }}</dd>
        </div>
      </dl>

      <p class="call-detail__placeholder">
        Token、TTFT、输入输出、关系和原始内容将在 TASK-003 接入。
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { Call, TraceView } from '@pi-trace-visual/shared';
import {
  formatDuration,
  formatTimestamp,
  statusLabel
} from '../trace/trace-data';

defineProps<{
  call: Call | null;
  trace: TraceView | null;
}>();
</script>

<style scoped>
.call-detail {
  min-height: 100%;
  padding: 1rem;
}

.call-detail__empty {
  margin-top: 3rem;
  color: #657185;
  text-align: center;
}

.call-detail__empty-mark {
  display: grid;
  width: 3rem;
  height: 3rem;
  margin: 0 auto 0.8rem;
  place-items: center;
  border: 1px dashed #aab6c5;
  border-radius: 50%;
  font-size: 1.25rem;
}

.call-detail__empty h2 {
  margin: 0 0 0.45rem;
  color: #28364b;
  font-size: 1rem;
}

.call-detail__empty p {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.6;
}

.call-detail__header {
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-color);
}

.call-detail__eyebrow {
  margin: 0 0 0.3rem;
  color: #68768a;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.call-detail__header h2 {
  overflow-wrap: anywhere;
  margin: 0 0 0.7rem;
  font-size: 1.1rem;
}

.call-detail__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.status-badge,
.neutral-badge {
  padding: 0.24rem 0.48rem;
  border-radius: 999px;
  font-size: 0.7rem;
}

.status-badge {
  background: #e7f3ec;
  color: #226b49;
}

.status-badge--failed {
  background: #fdeaea;
  color: #9b2525;
}

.status-badge--cancelled {
  background: #f8efdf;
  color: #8a5b13;
}

.status-badge--unknown,
.neutral-badge {
  background: #edf0f4;
  color: #536176;
}

.call-detail__facts {
  display: grid;
  gap: 0;
  margin: 1rem 0;
}

.call-detail__facts div {
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr);
  gap: 0.55rem;
  padding: 0.65rem 0;
  border-bottom: 1px solid #e3e7ed;
}

.call-detail__facts dt {
  color: #768195;
  font-size: 0.72rem;
}

.call-detail__facts dd {
  overflow-wrap: anywhere;
  margin: 0;
  color: #2e3b4d;
  font-size: 0.77rem;
}

.call-detail__placeholder {
  margin: 1rem 0 0;
  padding: 0.75rem;
  border-radius: 0.6rem;
  background: #edf2f8;
  color: #5f6e82;
  font-size: 0.75rem;
  line-height: 1.55;
}
</style>
