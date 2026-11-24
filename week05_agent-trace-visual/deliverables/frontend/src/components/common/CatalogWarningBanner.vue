<template>
  <section
    v-if="warnings.length > 0"
    class="catalog-warning-banner"
    role="status"
    aria-live="polite"
  >
    <div>
      <strong>{{ warnings.length }} 个轨迹文件未加载</strong>
      <p>其余可读取的轨迹仍可正常浏览，汇总只使用成功加载的数据。</p>
    </div>
    <details>
      <summary>查看文件级错误</summary>
      <ul>
        <li
          v-for="warning in visibleWarnings"
          :key="`${warning.code}:${warning.file}`"
        >
          <code>{{ warning.code }}</code>
          <span>{{ warning.file }}</span>
          <small>{{ warning.message }}</small>
        </li>
      </ul>
      <p
        v-if="hiddenCount > 0"
        class="catalog-warning-banner__more"
      >
        另有 {{ hiddenCount }} 个错误未展开显示。
      </p>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { CatalogWarning } from '@pi-trace-visual/shared';

const props = defineProps<{
  warnings: CatalogWarning[];
}>();

const visibleWarnings = computed(() => props.warnings.slice(0, 5));
const hiddenCount = computed(() =>
  Math.max(0, props.warnings.length - visibleWarnings.value.length)
);
</script>

<style scoped>
.catalog-warning-banner {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid #e3c47e;
  border-radius: 0.7rem;
  background: #fff9eb;
  color: #6f5318;
}

.catalog-warning-banner strong,
.catalog-warning-banner p {
  margin: 0;
}

.catalog-warning-banner p {
  margin-top: 0.2rem;
  color: #7d673a;
  font-size: 0.76rem;
}

.catalog-warning-banner summary {
  width: fit-content;
  cursor: pointer;
  font-size: 0.75rem;
  font-weight: 700;
}

.catalog-warning-banner ul {
  display: grid;
  gap: 0.4rem;
  margin: 0.55rem 0 0;
  padding: 0;
  list-style: none;
}

.catalog-warning-banner li {
  display: grid;
  grid-template-columns: minmax(8rem, auto) minmax(0, 1fr);
  gap: 0.2rem 0.6rem;
  padding: 0.45rem 0.55rem;
  border-radius: 0.45rem;
  background: rgb(255 255 255 / 56%);
}

.catalog-warning-banner code {
  color: #8a4c16;
  font-size: 0.7rem;
}

.catalog-warning-banner li span {
  overflow-wrap: anywhere;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.69rem;
}

.catalog-warning-banner li small {
  grid-column: 1 / -1;
  color: #826c43;
  font-size: 0.69rem;
}

.catalog-warning-banner__more {
  margin-top: 0.45rem !important;
}
</style>
