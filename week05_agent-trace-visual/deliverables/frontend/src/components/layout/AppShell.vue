<template>
  <div class="app-shell">
    <header class="app-shell__header">
      <strong>Pi 轨迹可视化器</strong>
      <span>本地只读</span>
    </header>
    <aside
      class="app-shell__nav"
      aria-label="轨迹导航"
    >
      <slot name="nav" />
    </aside>
    <main class="app-shell__main">
      <slot />
    </main>
    <aside
      class="app-shell__detail"
      aria-label="调用详情"
    >
      <slot name="detail" />
    </aside>
  </div>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-rows: auto 1fr;
  grid-template-columns: minmax(220px, 260px) minmax(0, 1fr) minmax(300px, 380px);
  min-height: 100vh;
}

.app-shell__header {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-color);
}

.app-shell__nav,
.app-shell__detail {
  overflow: auto;
  background: var(--surface-secondary);
}

.app-shell__nav {
  border-right: 1px solid var(--border-color);
}

.app-shell__main {
  min-width: 0;
  overflow: auto;
}

.app-shell__detail {
  border-left: 1px solid var(--border-color);
}

@media (max-width: 1100px) {
  .app-shell {
    grid-template-columns: minmax(200px, 240px) minmax(0, 1fr);
  }

  .app-shell__detail {
    display: none;
  }
}

@media (max-width: 767px) {
  .app-shell {
    grid-template-columns: 1fr;
  }

  .app-shell__nav {
    display: none;
  }
}
</style>
