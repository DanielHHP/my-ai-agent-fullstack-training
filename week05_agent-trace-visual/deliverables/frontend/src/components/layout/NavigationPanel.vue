<template>
  <nav
    class="navigation-panel"
    aria-label="工作区、Session 与 Trace 导航"
  >
    <div class="navigation-panel__brand">
      <p class="navigation-panel__eyebrow">
        工作区
      </p>
      <template v-if="exampleMode">
        <div class="workspace-card workspace-card--example">
          <span class="workspace-card__mark">示例</span>
          <div>
            <strong>内置脱敏轨迹</strong>
            <p>离线加载 · 不读取本地目录</p>
          </div>
        </div>
      </template>
      <template v-else-if="workspaces.length > 0">
        <div
          v-for="workspace in workspaces"
          :key="workspace.id"
          class="workspace-card"
        >
          <span class="workspace-card__mark">本地</span>
          <div>
            <strong>{{ workspace.name }}</strong>
            <p>只读 · {{ workspace.sourceType }}</p>
          </div>
        </div>
      </template>
      <p
        v-else
        class="navigation-panel__muted"
      >
        正在发现本地工作区…
      </p>
    </div>

    <div
      v-if="error"
      class="navigation-panel__error"
      role="alert"
    >
      <strong>导航加载失败</strong>
      <span>{{ error.message }}</span>
      <button
        type="button"
        class="text-button"
        @click="$emit('retry')"
      >
        重试
      </button>
    </div>

    <section
      v-if="exampleMode"
      class="navigation-panel__section navigation-panel__section--example"
    >
      <h2>示例模式</h2>
      <p class="navigation-panel__muted">
        当前页面只使用内置示例数据，不请求工作区、Session、真实 Trace 或 raw 文件。
      </p>
    </section>

    <section
      v-else
      class="navigation-panel__section"
    >
      <div class="navigation-panel__section-title">
        <h2>Session</h2>
        <span>{{ sessions.length }}</span>
      </div>
      <p
        v-if="loading"
        class="navigation-panel__muted"
      >
        正在读取 Session…
      </p>
      <p
        v-else-if="sessions.length === 0"
        class="navigation-panel__muted"
      >
        尚未发现可读取的 Session。
      </p>
      <div
        v-for="session in sessions"
        :key="session.id"
        class="session-group"
      >
        <button
          type="button"
          class="session-button"
          :class="{ 'session-button--active': session.id === selectedSessionId }"
          :aria-current="session.id === selectedSessionId ? 'true' : undefined"
          @click="$emit('select-session', session.id)"
        >
          <span class="session-button__content">
            <strong>{{ session.name || session.id }}</strong>
            <small>{{ session.cwdSummary || '工作目录未知' }}</small>
          </span>
          <span class="count-badge">{{ session.traceCount }}</span>
        </button>

        <div
          v-if="session.id === selectedSessionId"
          class="trace-list"
        >
          <p
            v-if="isSelectedSessionLoading"
            class="navigation-panel__muted trace-list__message"
          >
            正在读取 Trace…
          </p>
          <p
            v-else-if="selectedTraces.length === 0"
            class="navigation-panel__muted trace-list__message"
          >
            此 Session 暂无可读取 Trace。
          </p>
          <button
            v-for="trace in selectedTraces"
            :key="trace.traceId"
            type="button"
            class="trace-button"
            :class="{ 'trace-button--active': trace.traceId === selectedTraceId }"
            :aria-current="trace.traceId === selectedTraceId ? 'true' : undefined"
            @click="$emit('select-trace', trace.traceId)"
          >
            <span class="trace-button__topline">
              <strong>{{ formatDateTime(trace.startedAt) }}</strong>
              <span
                class="status-dot"
                :class="`status-dot--${trace.status}`"
                aria-hidden="true"
              />
            </span>
            <span class="trace-button__meta">
              {{ trace.turnCount }} Turn · {{ trace.callCount }} Call ·
              {{ trace.completeness === 'partial' ? '部分数据' : '完整' }}
            </span>
          </button>
        </div>
      </div>
    </section>

    <div class="navigation-panel__example">
      <p class="navigation-panel__eyebrow">
        离线入口
      </p>
      <RouterLink to="/examples/default">
        查看示例轨迹
        <span aria-hidden="true">→</span>
      </RouterLink>
      <small>离线加载脱敏示例，不触发真实模型或 Provider 调用。</small>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type {
  SessionListItem,
  TraceListItem,
  Workspace
} from '@pi-trace-visual/shared';
import type { ApiErrorInfo } from '../../api/client';
import { formatDateTime } from '../../features/trace/trace-data';

interface Props {
  workspaces: Workspace[];
  sessions: SessionListItem[];
  tracesBySession: Record<string, TraceListItem[]>;
  selectedSessionId: string | null;
  selectedTraceId: string | null;
  exampleMode?: boolean;
  loading?: boolean;
  error?: ApiErrorInfo | null;
}

const props = withDefaults(defineProps<Props>(), {
  exampleMode: false,
  loading: false,
  error: null
});

defineEmits<{
  retry: [];
  'select-session': [sessionId: string];
  'select-trace': [traceId: string];
}>();

const selectedTraceEntry = computed(() =>
  props.selectedSessionId
    ? props.tracesBySession[props.selectedSessionId]
    : undefined
);
const selectedTraces = computed(() => selectedTraceEntry.value ?? []);

const isSelectedSessionLoading = computed(
  () => props.selectedSessionId !== null && selectedTraceEntry.value === undefined
);
</script>

<style scoped>
.navigation-panel {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1rem;
}

.navigation-panel__brand {
  display: grid;
  gap: 0.65rem;
}

.navigation-panel__eyebrow {
  margin: 0;
  color: #697386;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.workspace-card {
  display: flex;
  gap: 0.7rem;
  align-items: center;
  padding: 0.8rem;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: #fff;
}

.workspace-card__mark {
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
  place-items: center;
  border-radius: 0.65rem;
  background: #18212f;
  color: #fff;
  font-size: 0.72rem;
  font-weight: 700;
}

.workspace-card strong,
.workspace-card p {
  display: block;
}

.workspace-card p {
  margin: 0.2rem 0 0;
  color: #697386;
  font-size: 0.76rem;
}

.navigation-panel__section {
  min-height: 0;
}

.navigation-panel__section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.55rem;
}

.navigation-panel__section-title h2 {
  margin: 0;
  font-size: 0.82rem;
}

.navigation-panel__section-title span,
.count-badge {
  min-width: 1.55rem;
  padding: 0.12rem 0.4rem;
  border-radius: 999px;
  background: #dfe5ec;
  color: #455164;
  font-size: 0.72rem;
  text-align: center;
}

.navigation-panel__muted {
  margin: 0.4rem 0;
  color: #778195;
  font-size: 0.8rem;
  line-height: 1.5;
}

.navigation-panel__error {
  display: grid;
  gap: 0.45rem;
  padding: 0.75rem;
  border: 1px solid #efc2c2;
  border-radius: 0.65rem;
  background: #fff4f4;
  color: #8e2525;
  font-size: 0.8rem;
}

.session-group {
  margin-bottom: 0.4rem;
}

.session-button,
.trace-button {
  width: 100%;
  border: 0;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.session-button {
  display: flex;
  gap: 0.65rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.7rem;
  border-radius: 0.65rem;
  background: transparent;
  color: inherit;
}

.session-button:hover,
.session-button:focus-visible {
  background: #e7ecf2;
}

.session-button--active {
  background: #e2e9f4;
}

.session-button__content {
  min-width: 0;
}

.session-button strong,
.session-button small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.session-button strong {
  font-size: 0.85rem;
}

.session-button small {
  margin-top: 0.2rem;
  color: #748094;
  font-size: 0.7rem;
}

.trace-list {
  display: grid;
  gap: 0.35rem;
  margin: 0.2rem 0 0.6rem 0.75rem;
  padding-left: 0.6rem;
  border-left: 2px solid #ccd5e1;
}

.trace-list__message {
  padding: 0.35rem 0.5rem;
}

.trace-button {
  display: grid;
  gap: 0.3rem;
  padding: 0.62rem;
  border: 1px solid transparent;
  border-radius: 0.55rem;
  background: #f8fafc;
  color: inherit;
}

.trace-button:hover,
.trace-button:focus-visible {
  border-color: #b9c8dc;
}

.trace-button--active {
  border-color: #3d6fbd;
  background: #edf3fc;
  box-shadow: inset 3px 0 #3d6fbd;
}

.trace-button__topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.trace-button__topline strong {
  font-size: 0.78rem;
}

.trace-button__meta {
  color: #6c788c;
  font-size: 0.7rem;
}

.status-dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: #8b95a5;
}

.status-dot--completed {
  background: #25865a;
}

.status-dot--failed {
  background: #c63838;
}

.status-dot--cancelled {
  background: #a86c17;
}

.navigation-panel__example {
  display: grid;
  gap: 0.35rem;
  margin-top: auto;
  padding-top: 1rem;
  border-top: 1px solid var(--border-color);
}

.navigation-panel__example a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #245fc2;
  font-size: 0.84rem;
  font-weight: 700;
  text-decoration: none;
}

.navigation-panel__example small {
  color: #7a8496;
  font-size: 0.7rem;
}

.text-button {
  justify-self: start;
  padding: 0.2rem 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
</style>
