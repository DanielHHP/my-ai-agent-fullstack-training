<template>
  <div class="trace-toolbar">
    <div
      class="mode-switch"
      role="group"
      aria-label="时间轴显示模式"
    >
      <button
        type="button"
        :class="{ 'mode-switch__button--active': timeMode === 'duration' }"
        :aria-pressed="timeMode === 'duration'"
        @click="$emit('update:timeMode', 'duration')"
      >
        真实时长
      </button>
      <button
        type="button"
        :class="{ 'mode-switch__button--active': timeMode === 'equal-step' }"
        :aria-pressed="timeMode === 'equal-step'"
        @click="$emit('update:timeMode', 'equal-step')"
      >
        等宽步骤
      </button>
    </div>

    <p class="trace-toolbar__hint">
      时间文本始终来自原始数据；两种模式仅改变视觉比例。
    </p>

    <div
      class="zoom-controls"
      role="group"
      aria-label="时间轴缩放"
    >
      <button
        type="button"
        aria-label="缩小时间轴"
        :disabled="zoom <= 1"
        @click="$emit('zoom-out')"
      >
        −
      </button>
      <span>{{ Math.round(zoom * 100) }}%</span>
      <button
        type="button"
        aria-label="放大时间轴"
        :disabled="zoom >= 4"
        @click="$emit('zoom-in')"
      >
        +
      </button>
    </div>

    <button
      type="button"
      class="locate-button"
      :disabled="!hasSelection"
      @click="$emit('locate')"
    >
      定位当前步骤
    </button>
  </div>
</template>

<script setup lang="ts">
import type { TimeMode } from '../../stores/view';

defineProps<{
  timeMode: TimeMode;
  zoom: number;
  hasSelection: boolean;
}>();

defineEmits<{
  'update:timeMode': [mode: TimeMode];
  'zoom-in': [];
  'zoom-out': [];
  locate: [];
}>();
</script>

<style scoped>
.trace-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  align-items: center;
  padding: 0.7rem;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: #fff;
}

.mode-switch,
.zoom-controls {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem;
  border: 1px solid #cfd6df;
  border-radius: 0.55rem;
  background: #f2f5f8;
}

.mode-switch button,
.zoom-controls button,
.locate-button {
  border: 0;
  font: inherit;
  cursor: pointer;
}

.mode-switch button {
  padding: 0.42rem 0.7rem;
  border-radius: 0.42rem;
  background: transparent;
  color: #516075;
  font-size: 0.78rem;
  font-weight: 700;
}

.mode-switch__button--active {
  background: #fff;
  color: #1d3352 !important;
  box-shadow: 0 1px 4px rgb(24 33 47 / 14%);
}

.zoom-controls {
  gap: 0.1rem;
}

.zoom-controls button {
  width: 1.7rem;
  height: 1.7rem;
  border-radius: 0.35rem;
  background: transparent;
  color: #34445a;
  font-size: 1rem;
}

.zoom-controls button:hover:not(:disabled) {
  background: #fff;
}

.zoom-controls span {
  min-width: 3.1rem;
  color: #536176;
  font-size: 0.74rem;
  text-align: center;
}

.trace-toolbar__hint {
  flex: 1 1 15rem;
  margin: 0;
  color: #6c788a;
  font-size: 0.73rem;
  line-height: 1.4;
}

.locate-button {
  padding: 0.45rem 0.7rem;
  border: 1px solid #b8c7da;
  border-radius: 0.5rem;
  background: #f8fafc;
  color: #29476d;
  font-size: 0.76rem;
  font-weight: 700;
}

.locate-button:hover:not(:disabled) {
  background: #edf3fb;
}

.trace-toolbar button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
