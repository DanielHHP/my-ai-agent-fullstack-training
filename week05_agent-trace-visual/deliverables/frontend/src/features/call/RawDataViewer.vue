<template>
  <section class="raw-viewer">
    <button
      type="button"
      class="raw-viewer__toggle"
      :aria-expanded="expanded"
      :disabled="!hasRaw"
      @click="toggleRaw"
    >
      <span>
        <strong>原始内容</strong>
        <small v-if="hasRaw">默认收起，仅在展开后请求脱敏数据</small>
        <small v-else>
          {{ isExample
            ? '示例数据不提供 raw 文件，原始内容不可用'
            : '此调用没有可读取的原始内容' }}
        </small>
      </span>
      <span aria-hidden="true">{{ expanded ? '收起' : '展开' }}</span>
    </button>

    <div
      v-if="expanded"
      class="raw-viewer__body"
    >
      <p
        v-if="loading"
        class="raw-viewer__status"
        role="status"
      >
        正在读取并脱敏原始内容…
      </p>
      <div
        v-else-if="error"
        class="raw-viewer__error"
        role="alert"
      >
        <strong>原始内容加载失败</strong>
        <span>{{ error.message }}</span>
        <code>{{ error.code }}</code>
        <button
          type="button"
          @click="loadRaw"
        >
          重试
        </button>
      </div>
      <template v-else-if="data">
        <div class="raw-viewer__badges">
          <span>{{ data.contentType }}</span>
          <span
            v-if="data.truncated"
            class="raw-viewer__badge--warning"
          >
            内容已截断
          </span>
          <span
            v-if="data.redactedFields.length > 0"
            class="raw-viewer__badge--warning"
          >
            已脱敏 {{ data.redactedFields.length }} 个字段
          </span>
        </div>
        <details
          v-if="data.redactedFields.length > 0"
          class="raw-viewer__redactions"
        >
          <summary>查看脱敏字段路径</summary>
          <ul>
            <li
              v-for="field in data.redactedFields"
              :key="field"
            >
              <code>{{ field }}</code>
            </li>
          </ul>
        </details>
        <pre class="raw-viewer__content">{{ formattedContent }}</pre>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Call } from '@pi-trace-visual/shared';
import { toApiError, type ApiErrorInfo } from '../../api/client';
import {
  getCallRaw,
  type RawPayloadResponse
} from '../../api/traces';

const props = defineProps<{
  traceId: string;
  call: Call;
  isExample?: boolean;
}>();

const expanded = ref(false);
const loading = ref(false);
const data = ref<RawPayloadResponse | null>(null);
const error = ref<ApiErrorInfo | null>(null);
let requestSequence = 0;

const hasRaw = computed(
  () => props.call.type === 'tool' && Boolean(props.call.tool.rawRef)
);
const formattedContent = computed(() => {
  const content = data.value?.content;
  if (typeof content === 'string') {
    return content;
  }
  try {
    return JSON.stringify(content, null, 2);
  } catch {
    return String(content);
  }
});

watch(
  () => [props.traceId, props.call.id] as const,
  () => {
    requestSequence += 1;
    expanded.value = false;
    loading.value = false;
    data.value = null;
    error.value = null;
  }
);

async function toggleRaw(): Promise<void> {
  if (!hasRaw.value) {
    return;
  }
  if (expanded.value) {
    expanded.value = false;
    return;
  }

  expanded.value = true;
  if (data.value || loading.value) {
    return;
  }
  await loadRaw();
}

async function loadRaw(): Promise<void> {
  if (!hasRaw.value) {
    return;
  }
  const sequence = ++requestSequence;
  loading.value = true;
  error.value = null;

  try {
    const payload = await getCallRaw(props.traceId, props.call.id);
    if (sequence !== requestSequence) {
      return;
    }
    data.value = payload;
  } catch (loadError: unknown) {
    if (sequence !== requestSequence) {
      return;
    }
    error.value = toApiError(
      loadError,
      'RAW_PAYLOAD_UNAVAILABLE',
      '原始内容不可用。'
    );
  } finally {
    if (sequence === requestSequence) {
      loading.value = false;
    }
  }
}
</script>

<style scoped>
.raw-viewer {
  display: grid;
  gap: 0;
  margin-top: 1rem;
  overflow: hidden;
  border: 1px solid #d5dde7;
  border-radius: 0.65rem;
  background: #fafbfd;
}

.raw-viewer__toggle {
  display: flex;
  width: 100%;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.7rem 0.75rem;
  border: 0;
  background: #f2f5f9;
  color: #293a50;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.raw-viewer__toggle:disabled {
  cursor: not-allowed;
  opacity: 0.58;
}

.raw-viewer__toggle span:first-child {
  display: grid;
  gap: 0.15rem;
}

.raw-viewer__toggle strong {
  font-size: 0.78rem;
}

.raw-viewer__toggle small {
  color: #6c788a;
  font-size: 0.68rem;
  font-weight: 400;
}

.raw-viewer__toggle > span:last-child {
  color: #315b91;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
}

.raw-viewer__body {
  display: grid;
  gap: 0.55rem;
  padding: 0.7rem;
  border-top: 1px solid #dce3eb;
}

.raw-viewer__status {
  margin: 0;
  color: #5e6b7f;
  font-size: 0.75rem;
}

.raw-viewer__error {
  display: grid;
  gap: 0.3rem;
  padding: 0.6rem;
  border: 1px solid #ecc2c2;
  border-radius: 0.45rem;
  background: #fff6f6;
  color: #8c2b2b;
  font-size: 0.72rem;
}

.raw-viewer__error code {
  color: #743333;
  font-size: 0.68rem;
}

.raw-viewer__error button {
  width: fit-content;
  padding: 0.28rem 0.45rem;
  border: 1px solid #c9b1b1;
  border-radius: 0.35rem;
  background: #fff;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.raw-viewer__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.raw-viewer__badges span {
  padding: 0.18rem 0.4rem;
  border-radius: 999px;
  background: #e7edf5;
  color: #4b5e78;
  font-size: 0.66rem;
}

.raw-viewer__badges .raw-viewer__badge--warning {
  background: #fff0d0;
  color: #81551a;
}

.raw-viewer__redactions {
  color: #6b5b36;
  font-size: 0.7rem;
}

.raw-viewer__redactions summary {
  width: fit-content;
  cursor: pointer;
  font-weight: 700;
}

.raw-viewer__redactions ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0.4rem 0 0;
  padding: 0;
  list-style: none;
}

.raw-viewer__redactions li {
  padding: 0.18rem 0.35rem;
  border-radius: 0.3rem;
  background: #fff8e8;
}

.raw-viewer__content {
  max-height: 22rem;
  margin: 0;
  overflow: auto;
  padding: 0.7rem;
  border: 1px solid #dce2e9;
  border-radius: 0.45rem;
  background: #18212f;
  color: #e6edf5;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.68rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
