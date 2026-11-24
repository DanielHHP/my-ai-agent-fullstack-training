<template>
  <div
    class="app-shell"
    :class="{ 'app-shell--drawer-open': drawerOpen }"
  >
    <header class="app-shell__header">
      <div class="app-shell__identity">
        <span
          class="app-shell__logo"
          aria-hidden="true"
        >Pi</span>
        <div>
          <strong>Pi 轨迹可视化器</strong>
          <small>本地只读回放</small>
        </div>
      </div>
      <div class="app-shell__header-actions">
        <span class="read-only-chip">LOCAL · READ ONLY</span>
        <button
          type="button"
          class="header-button header-button--nav"
          aria-controls="navigation-drawer"
          :aria-expanded="navDrawerOpen"
          @click="openNavigation"
        >
          导航
        </button>
        <button
          type="button"
          class="header-button header-button--detail"
          aria-controls="detail-drawer"
          :aria-expanded="detailDrawerOpen"
          @click="openDetail"
        >
          详情
        </button>
      </div>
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

  <Teleport to="body">
    <Transition name="drawer-fade">
      <div
        v-if="navDrawerOpen"
        class="drawer-layer"
        @click.self="closeNavigation"
        @keydown="handleDrawerKeydown($event, 'navigation')"
      >
        <aside
          id="navigation-drawer"
          ref="navigationPanel"
          class="drawer-panel drawer-panel--left"
          role="dialog"
          aria-modal="true"
          aria-label="轨迹导航"
          tabindex="-1"
        >
          <header class="drawer-panel__header">
            <div>
              <strong>轨迹导航</strong>
              <small>Workspace · Session · Trace</small>
            </div>
            <button
              type="button"
              aria-label="关闭导航"
              @click="closeNavigation"
            >
              ×
            </button>
          </header>
          <div class="drawer-panel__body">
            <slot name="nav" />
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>

  <Teleport to="body">
    <Transition name="drawer-fade">
      <div
        v-if="detailDrawerOpen"
        class="drawer-layer"
        @click.self="closeDetail"
        @keydown="handleDrawerKeydown($event, 'detail')"
      >
        <aside
          id="detail-drawer"
          ref="detailPanel"
          class="drawer-panel drawer-panel--right"
          role="dialog"
          aria-modal="true"
          aria-label="调用详情"
          tabindex="-1"
        >
          <header class="drawer-panel__header">
            <div>
              <strong>调用详情</strong>
              <small>基础信息</small>
            </div>
            <button
              type="button"
              aria-label="关闭详情"
              @click="closeDetail"
            >
              ×
            </button>
          </header>
          <div class="drawer-panel__body">
            <slot name="detail" />
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

interface Props {
  navOpen?: boolean;
  detailOpen?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  navOpen: false,
  detailOpen: false
});

const emit = defineEmits<{
  'update:navOpen': [value: boolean];
  'update:detailOpen': [value: boolean];
}>();

const navigationPanel = ref<HTMLElement | null>(null);
const detailPanel = ref<HTMLElement | null>(null);
const isNavOverlay = ref(false);
const isDetailOverlay = ref(false);
let navQuery: MediaQueryList | null = null;
let detailQuery: MediaQueryList | null = null;
let previouslyFocused: HTMLElement | null = null;
let originalBodyOverflow = '';

const navDrawerOpen = computed(
  () => props.navOpen && isNavOverlay.value
);
const detailDrawerOpen = computed(
  () => props.detailOpen && isDetailOverlay.value
);
const drawerOpen = computed(
  () => navDrawerOpen.value || detailDrawerOpen.value
);

onMounted(() => {
  navQuery = window.matchMedia?.('(max-width: 767px)') ?? null;
  detailQuery = window.matchMedia?.('(max-width: 1199px)') ?? null;
  updateMediaState();
  navQuery?.addEventListener('change', updateMediaState);
  detailQuery?.addEventListener('change', updateMediaState);
});

onBeforeUnmount(() => {
  navQuery?.removeEventListener('change', updateMediaState);
  detailQuery?.removeEventListener('change', updateMediaState);
  document.body.style.overflow = originalBodyOverflow;
});

watch(
  () => navDrawerOpen.value || detailDrawerOpen.value,
  async (open, wasOpen) => {
    if (open && !wasOpen) {
      previouslyFocused =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      await nextTick();
      const target = navDrawerOpen.value
        ? navigationPanel.value
        : detailPanel.value;
      focusFirst(target);
    } else if (!open && wasOpen) {
      document.body.style.overflow = originalBodyOverflow;
      previouslyFocused?.focus();
    }
  }
);

function openNavigation(): void {
  emit('update:detailOpen', false);
  emit('update:navOpen', true);
}

function closeNavigation(): void {
  emit('update:navOpen', false);
}

function openDetail(): void {
  emit('update:navOpen', false);
  emit('update:detailOpen', true);
}

function closeDetail(): void {
  emit('update:detailOpen', false);
}

function updateMediaState(): void {
  isNavOverlay.value = navQuery?.matches ?? false;
  isDetailOverlay.value = detailQuery?.matches ?? false;
  if (!isNavOverlay.value && props.navOpen) {
    emit('update:navOpen', false);
  }
  if (!isDetailOverlay.value && props.detailOpen) {
    emit('update:detailOpen', false);
  }
}

function handleDrawerKeydown(
  event: KeyboardEvent,
  drawer: 'navigation' | 'detail'
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    if (drawer === 'navigation') {
      closeNavigation();
    } else {
      closeDetail();
    }
    return;
  }
  if (event.key !== 'Tab') {
    return;
  }

  const panel =
    drawer === 'navigation' ? navigationPanel.value : detailPanel.value;
  const focusable = getFocusable(panel);
  if (focusable.length === 0) {
    event.preventDefault();
    panel?.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}

function focusFirst(panel: HTMLElement | null): void {
  panel?.querySelector<HTMLElement>(
    'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
  )?.focus();
  if (panel && !panel.contains(document.activeElement)) {
    panel.focus();
  }
}

function getFocusable(panel: HTMLElement | null): HTMLElement[] {
  if (!panel) {
    return [];
  }
  return [
    ...panel.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
  ].filter((element) => !element.hasAttribute('hidden'));
}
</script>

<style scoped>
.app-shell {
  display: grid;
  height: 100vh;
  grid-template-rows: auto 1fr;
  grid-template-columns: minmax(14rem, 17rem) minmax(0, 1fr) minmax(18rem, 23rem);
  overflow: hidden;
}

.app-shell__header {
  grid-column: 1 / -1;
  display: flex;
  min-height: 3.8rem;
  gap: 1rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.62rem 1rem;
  border-bottom: 1px solid var(--border-color);
  background: #fff;
}

.app-shell__identity {
  display: flex;
  gap: 0.65rem;
  align-items: center;
}

.app-shell__logo {
  display: grid;
  width: 2.25rem;
  height: 2.25rem;
  place-items: center;
  border-radius: 0.62rem;
  background: #18212f;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 800;
}

.app-shell__identity strong,
.app-shell__identity small {
  display: block;
}

.app-shell__identity strong {
  font-size: 0.9rem;
}

.app-shell__identity small {
  margin-top: 0.1rem;
  color: #748094;
  font-size: 0.68rem;
}

.app-shell__header-actions {
  display: flex;
  gap: 0.45rem;
  align-items: center;
}

.read-only-chip {
  padding: 0.3rem 0.5rem;
  border: 1px solid #d0d8e2;
  border-radius: 999px;
  color: #667386;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.header-button {
  display: none;
  padding: 0.42rem 0.7rem;
  border: 1px solid #b9c6d7;
  border-radius: 0.45rem;
  background: #f8fafc;
  color: #2d4668;
  font: inherit;
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
}

.app-shell__nav,
.app-shell__detail {
  overflow: auto;
  background: var(--surface-secondary);
}

.app-shell__nav {
  border-right: 1px solid var(--border-color);
  background: #eef1f5;
}

.app-shell__main {
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: #f4f6f8;
}

.app-shell__detail {
  border-left: 1px solid var(--border-color);
  background: #fff;
}

.drawer-layer {
  position: fixed;
  z-index: 100;
  inset: 0;
  display: flex;
  background: rgb(18 26 38 / 34%);
  backdrop-filter: blur(1px);
}

.drawer-panel {
  display: flex;
  width: min(88vw, 24rem);
  height: 100%;
  flex-direction: column;
  background: #f7f9fb;
  box-shadow: 0 0 2rem rgb(20 30 44 / 22%);
}

.drawer-panel--left {
  margin-right: auto;
  border-right: 1px solid #cdd5df;
}

.drawer-panel--right {
  width: min(88vw, 26rem);
  margin-left: auto;
  border-left: 1px solid #cdd5df;
  background: #fff;
}

.drawer-panel__header {
  display: flex;
  min-height: 3.8rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.7rem 0.85rem;
  border-bottom: 1px solid #dce2e9;
  background: #fff;
}

.drawer-panel__header strong,
.drawer-panel__header small {
  display: block;
}

.drawer-panel__header small {
  margin-top: 0.1rem;
  color: #758195;
  font-size: 0.65rem;
}

.drawer-panel__header button {
  width: 2rem;
  height: 2rem;
  border: 1px solid #c8d1dc;
  border-radius: 50%;
  background: #f8fafc;
  color: #31445e;
  font-size: 1.15rem;
  cursor: pointer;
}

.drawer-panel__body {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: opacity 160ms ease;
}

.drawer-fade-enter-active .drawer-panel,
.drawer-fade-leave-active .drawer-panel {
  transition: transform 180ms ease;
}

.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}

.drawer-fade-enter-from .drawer-panel--left,
.drawer-fade-leave-to .drawer-panel--left {
  transform: translateX(-100%);
}

.drawer-fade-enter-from .drawer-panel--right,
.drawer-fade-leave-to .drawer-panel--right {
  transform: translateX(100%);
}

@media (max-width: 1199px) {
  .app-shell {
    grid-template-columns: minmax(13rem, 16rem) minmax(0, 1fr);
  }

  .app-shell__detail {
    display: none;
  }

  .header-button--detail {
    display: inline-block;
  }
}

@media (max-width: 767px) {
  .app-shell {
    grid-template-columns: 1fr;
  }

  .app-shell__nav {
    display: none;
  }

  .header-button--nav {
    display: inline-block;
  }

  .read-only-chip {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawer-fade-enter-active,
  .drawer-fade-leave-active,
  .drawer-fade-enter-active .drawer-panel,
  .drawer-fade-leave-active .drawer-panel {
    transition: none;
  }
}
</style>
