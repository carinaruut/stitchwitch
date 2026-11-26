<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

defineProps<{ current: 'drawn' | 'live' }>()
const { t } = useI18n({ useScope: 'global' })
const storageKey = 'stitch-workspace-navigation-collapsed'
const collapsed = ref(readCollapsed())

function readCollapsed() {
  try {
    return localStorage.getItem(storageKey) === 'true'
  } catch {
    return false
  }
}

function toggleCollapsed() {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(storageKey, String(collapsed.value))
  } catch {
    // The navigation remains usable when browser storage is unavailable.
  }
}
</script>

<template>
  <aside
    class="hidden shrink-0 border-r border-base-300 bg-base-100 transition-[width] duration-200 lg:block"
    :class="collapsed ? 'w-16' : 'w-52'"
  >
    <nav
      class="sticky top-0 grid gap-1 p-3"
      :aria-label="t('editor.nav.workspaces')"
    >
      <div
        class="flex items-center pb-2"
        :class="collapsed ? 'justify-center' : 'justify-between pl-3'"
      >
        <p
          v-if="!collapsed"
          class="text-xs font-bold uppercase tracking-[0.16em] text-base-content/50"
        >
          {{ t('editor.nav.workspaces') }}
        </p>
        <button
          class="btn btn-ghost btn-square btn-sm"
          type="button"
          :aria-label="t(collapsed ? 'editor.nav.expandWorkspaces' : 'editor.nav.collapseWorkspaces')"
          :title="t(collapsed ? 'editor.nav.expandWorkspaces' : 'editor.nav.collapseWorkspaces')"
          :aria-expanded="!collapsed"
          @click="toggleCollapsed"
        >
          <span
            class="mdi text-lg"
            :class="collapsed ? 'mdi-chevron-right' : 'mdi-chevron-left'"
            aria-hidden="true"
          />
        </button>
      </div>
      <RouterLink
        class="btn btn-ghost"
        :class="[collapsed ? 'btn-square justify-center px-0' : 'justify-start px-4', { 'bg-primary/20 text-primary-content': current === 'drawn' }]"
        :aria-label="t('editor.nav.drawPattern')"
        :aria-current="current === 'drawn' ? 'page' : undefined"
        :title="collapsed ? t('editor.nav.drawPattern') : undefined"
        :to="{ name: 'editor' }"
      >
        <span
          class="mdi mdi-grid text-xl"
          aria-hidden="true"
        />
        <span v-if="!collapsed">{{ t('editor.nav.drawPattern') }}</span>
      </RouterLink>
      <RouterLink
        class="btn btn-ghost"
        :class="[collapsed ? 'btn-square justify-center px-0' : 'justify-start px-4', { 'bg-primary/20 text-primary-content': current === 'live' }]"
        :aria-label="t('editor.nav.livePattern')"
        :aria-current="current === 'live' ? 'page' : undefined"
        :title="collapsed ? t('editor.nav.livePattern') : undefined"
        :to="{ name: 'live-pattern' }"
      >
        <span
          class="mdi mdi-counter text-xl"
          aria-hidden="true"
        />
        <span v-if="!collapsed">{{ t('editor.nav.livePattern') }}</span>
      </RouterLink>
    </nav>
  </aside>

  <nav
    class="fixed inset-x-0 bottom-0 z-50 grid grid-cols-2 border-t border-base-300 bg-base-100/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden"
    :aria-label="t('editor.nav.workspaces')"
  >
    <RouterLink
      class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold"
      :class="current === 'drawn' ? 'bg-primary/20 text-primary-content' : 'text-base-content/65'"
      :aria-current="current === 'drawn' ? 'page' : undefined"
      :to="{ name: 'editor' }"
    >
      <span
        class="mdi mdi-grid text-xl"
        aria-hidden="true"
      />{{ t('editor.nav.drawPattern') }}
    </RouterLink>
    <RouterLink
      class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold"
      :class="current === 'live' ? 'bg-primary/20 text-primary-content' : 'text-base-content/65'"
      :aria-current="current === 'live' ? 'page' : undefined"
      :to="{ name: 'live-pattern' }"
    >
      <span
        class="mdi mdi-counter text-xl"
        aria-hidden="true"
      />{{ t('editor.nav.livePattern') }}
    </RouterLink>
  </nav>
</template>
