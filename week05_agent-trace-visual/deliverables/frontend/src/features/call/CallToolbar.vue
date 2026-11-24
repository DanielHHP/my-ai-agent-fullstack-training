<template>
  <div class="call-toolbar">
    <div class="call-toolbar__row">
      <label class="call-toolbar__search">
        <span>搜索调用</span>
        <input
          v-model="draftQuery"
          type="search"
          placeholder="Provider、模型、工具、路径、命令或摘要"
          autocomplete="off"
        >
      </label>

      <div
        class="call-toolbar__result"
        data-testid="result-scope"
        aria-live="polite"
      >
        {{ scopeLabel }}
      </div>
    </div>

    <div class="call-toolbar__row call-toolbar__row--controls">
      <div
        class="filter-switch"
        role="group"
        aria-label="调用类型与状态筛选"
      >
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          :class="{ 'filter-switch__button--active': activeFilter === option.value }"
          :aria-pressed="activeFilter === option.value"
          @click="$emit('update-filter', option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <div
        class="fold-switch"
        role="group"
        aria-label="调用折叠模式"
      >
        <button
          type="button"
          :class="{ 'fold-switch__button--active': foldMode === 'turn' }"
          :aria-pressed="foldMode === 'turn'"
          @click="$emit('update:foldMode', 'turn')"
        >
          Turn 折叠
        </button>
        <button
          type="button"
          :class="{ 'fold-switch__button--active': foldMode === 'tool-call' }"
          :aria-pressed="foldMode === 'tool-call'"
          @click="$emit('update:foldMode', 'tool-call')"
        >
          调用 (Tool Call)
        </button>
      </div>

      <button
        v-if="active"
        type="button"
        class="clear-button"
        @click="$emit('clear')"
      >
        清空筛选
      </button>
    </div>

    <p
      v-if="matchedCount === 0"
      class="call-toolbar__zero"
      role="status"
    >
      未找到匹配调用。
      <button
        type="button"
        @click="$emit('clear')"
      >
        清空筛选查看全部
      </button>
    </p>
    <p
      v-else
      class="call-toolbar__hint"
    >
      Tool Call 模式只折叠工具调用；模型调用始终显示。汇总指标始终基于完整 Trace。
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { CallStatus, CallType } from '@pi-trace-visual/shared';
import {
  filterPreset,
  hasActiveCallFilter,
  resultScopeLabel,
  type CallFilterPreset
} from './call-view';
import type { FoldMode } from '../../stores/view';

const props = defineProps<{
  query: string;
  types: CallType[];
  statuses: CallStatus[];
  foldMode: FoldMode;
  matchedCount: number;
  totalCount: number;
}>();

const emit = defineEmits<{
  'update-query': [query: string];
  'update-filter': [preset: CallFilterPreset];
  'update:foldMode': [mode: FoldMode];
  clear: [];
}>();

const filterOptions: Array<{ value: CallFilterPreset; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'model', label: '模型' },
  { value: 'tool', label: '工具' },
  { value: 'failed', label: '失败' },
  { value: 'cancelled', label: '取消' },
  { value: 'unknown', label: '未知' }
];
const draftQuery = ref(props.query);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const activeFilter = computed(() =>
  filterPreset(props.types, props.statuses)
);
const active = computed(() =>
  hasActiveCallFilter({
    types: props.types,
    statuses: props.statuses,
    query: props.query
  })
);
const scopeLabel = computed(() =>
  resultScopeLabel(
    props.matchedCount,
    props.totalCount,
    active.value
  )
);

watch(
  () => props.query,
  (query) => {
    if (query !== draftQuery.value) {
      draftQuery.value = query;
    }
  }
);

watch(draftQuery, (query) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    emit('update-query', query);
    debounceTimer = null;
  }, 150);
});

onBeforeUnmount(() => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
});
</script>

<style scoped>
.call-toolbar {
  display: grid;
  gap: 0.65rem;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: #fff;
}

.call-toolbar__row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
  justify-content: space-between;
}

.call-toolbar__row--controls {
  align-items: flex-start;
}

.call-toolbar__search {
  display: grid;
  min-width: min(20rem, 100%);
  flex: 1 1 24rem;
  gap: 0.25rem;
}

.call-toolbar__search span {
  color: #5e6b7f;
  font-size: 0.7rem;
  font-weight: 700;
}

.call-toolbar__search input {
  width: 100%;
  padding: 0.52rem 0.65rem;
  border: 1px solid #c6d0dc;
  border-radius: 0.5rem;
  background: #fbfcfd;
  color: #24344b;
  font: inherit;
  font-size: 0.78rem;
}

.call-toolbar__search input:focus {
  border-color: #5278aa;
  background: #fff;
}

.call-toolbar__result {
  padding: 0.34rem 0.55rem;
  border-radius: 999px;
  background: #edf2f8;
  color: #3f526b;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
}

.filter-switch,
.fold-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.12rem;
  padding: 0.18rem;
  border: 1px solid #cfd6df;
  border-radius: 0.55rem;
  background: #f2f5f8;
}

.filter-switch button,
.fold-switch button,
.clear-button,
.call-toolbar__zero button {
  border: 0;
  font: inherit;
  cursor: pointer;
}

.filter-switch button,
.fold-switch button {
  padding: 0.38rem 0.55rem;
  border-radius: 0.4rem;
  background: transparent;
  color: #56657a;
  font-size: 0.72rem;
  font-weight: 700;
}

.filter-switch__button--active,
.fold-switch__button--active {
  background: #fff;
  color: #1f3e66 !important;
  box-shadow: 0 1px 4px rgb(24 33 47 / 14%);
}

.clear-button {
  padding: 0.4rem 0.58rem;
  border: 1px solid #b9c6d7;
  border-radius: 0.45rem;
  background: #f8fafc;
  color: #36577e;
  font-size: 0.72rem;
  font-weight: 700;
}

.call-toolbar__hint,
.call-toolbar__zero {
  margin: 0;
  color: #6c788a;
  font-size: 0.71rem;
  line-height: 1.45;
}

.call-toolbar__zero {
  padding: 0.55rem 0.65rem;
  border-radius: 0.5rem;
  background: #fff8e8;
  color: #75551c;
}

.call-toolbar__zero button {
  margin-left: 0.3rem;
  padding: 0;
  background: transparent;
  color: #345f9b;
  font-weight: 700;
  text-decoration: underline;
}

@media (max-width: 767px) {
  .call-toolbar__row,
  .call-toolbar__row--controls {
    align-items: stretch;
    flex-direction: column;
  }

  .filter-switch,
  .fold-switch {
    width: 100%;
  }

  .filter-switch button,
  .fold-switch button {
    flex: 1 1 auto;
  }

  .call-toolbar__result {
    align-self: flex-start;
  }
}
</style>
