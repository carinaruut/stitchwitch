<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LiveProjectSession } from '../composables/useLiveProjects'

const props = defineProps<{ sessions: LiveProjectSession[]; activeProjectId: string }>()
const emit = defineEmits<{ activate: [id: string]; close: [id: string]; create: [] }>()
const { t } = useI18n({ useScope: 'global' })
const activeSession = computed(() => props.sessions.find(session => session.id === props.activeProjectId))

async function activateAt(index: number) {
  const session = props.sessions[index]
  if (!session) return
  emit('activate', session.id)
  await nextTick()
  document.getElementById(`live-project-tab-${session.id}`)?.focus()
}

function moveTab(id: string, offset: number) {
  const index = props.sessions.findIndex(session => session.id === id)
  if (index < 0) return
  void activateAt((index + offset + props.sessions.length) % props.sessions.length)
}
</script>

<template>
  <div class="relative bg-base-100 px-3 pt-2 sm:px-5">
    <span
      class="pointer-events-none absolute inset-x-0 bottom-px h-px bg-base-300"
      aria-hidden="true"
    />
    <div class="mx-auto flex max-w-360 items-center gap-1">
      <div
        class="tabs tabs-lift relative z-10 min-w-0 flex-nowrap overflow-x-auto"
        role="tablist"
        :aria-label="t('livePattern.tabs.label')"
      >
        <button
          v-for="session in sessions"
          :id="`live-project-tab-${session.id}`"
          :key="session.id"
          class="tab relative h-11 max-w-48 shrink-0 gap-1 px-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-base-content sm:max-w-64"
          :class="session.id === activeProjectId ? 'tab-active' : ''"
          type="button"
          role="tab"
          aria-controls="live-project-workspace"
          :aria-label="session.project.value.name"
          :aria-selected="session.id === activeProjectId"
          :tabindex="session.id === activeProjectId ? 0 : -1"
          :title="session.project.value.name"
          @click="emit('activate', session.id)"
          @keydown.left.prevent="moveTab(session.id, -1)"
          @keydown.right.prevent="moveTab(session.id, 1)"
          @keydown.home.prevent="activateAt(0)"
          @keydown.end.prevent="activateAt(sessions.length - 1)"
        >
          <span class="min-w-0 flex-1 truncate px-1 text-left">{{ session.project.value.name }}</span>
          <span
            v-if="session.downloadBackupNeeded.value"
            class="size-1.5 shrink-0 rounded-full bg-warning"
            :title="t('livePattern.autosave.changed')"
            aria-hidden="true"
          />
        </button>
      </div>
      <button
        v-if="activeSession"
        class="btn btn-ghost btn-square size-11 shrink-0"
        type="button"
        :aria-label="t('livePattern.tabs.close', { name: activeSession.project.value.name })"
        :title="t('livePattern.tabs.close', { name: activeSession.project.value.name })"
        @click="$emit('close', activeSession.id)"
      >
        <span
          class="mdi mdi-close text-lg"
          aria-hidden="true"
        />
      </button>
      <button
        class="btn btn-ghost btn-square size-11 shrink-0"
        type="button"
        aria-haspopup="dialog"
        :aria-label="t('livePattern.tabs.new')"
        :title="t('livePattern.tabs.new')"
        @click="$emit('create')"
      >
        <span
          class="mdi mdi-plus text-lg"
          aria-hidden="true"
        />
      </button>
    </div>
  </div>
</template>
