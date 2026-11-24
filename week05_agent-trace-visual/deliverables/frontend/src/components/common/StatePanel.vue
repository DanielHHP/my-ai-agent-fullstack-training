<template>
  <section
    class="state-panel"
    role="status"
  >
    <el-icon aria-hidden="true">
      <InfoFilled />
    </el-icon>
    <h1>{{ title }}</h1>
    <p>{{ message }}</p>
    <slot />
  </section>
</template>

<script setup lang="ts">
import { InfoFilled } from '@element-plus/icons-vue';

interface Props {
  title?: string;
  message?: string;
}

withDefaults(
  defineProps<Props>(),
  {
    title: '暂无轨迹',
    message: '请选择示例轨迹或启用 Pi 轨迹扩展。'
  }
);
</script>

<style scoped>
.state-panel {
  max-width: 36rem;
  margin: 4rem auto;
  padding: 2rem;
  text-align: center;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: var(--surface-secondary);
}
</style>
