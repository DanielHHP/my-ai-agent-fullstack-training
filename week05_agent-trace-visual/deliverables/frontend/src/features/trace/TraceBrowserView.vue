<template>
  <AppShell>
    <template #nav>
      <div class="nav-placeholder">
        <h2>工作区</h2>
        <p>Session 和 Trace 列表将在 TASK-002 接入。</p>
        <RouterLink to="/examples/default">查看示例</RouterLink>
      </div>
    </template>

    <StatePanel
      title="轨迹浏览框架已就绪"
      message="数据加载、汇总与时间轴将在 TASK-002 实现。"
    />

    <template #detail>
      <div class="nav-placeholder">
        <h2>调用详情</h2>
        <p>选择调用后在此查看时间、状态和原始内容。</p>
      </div>
    </template>
  </AppShell>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router';
import AppShell from '../../components/layout/AppShell.vue';
import StatePanel from '../../components/common/StatePanel.vue';
</script>

<style scoped>
.nav-placeholder {
  padding: 1rem;
}
</style>
