<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppDropdown from '../../../shared/ui/AppDropdown.vue'
import ProjectExportDropdown from '../../export/components/ProjectExportDropdown.vue'
import WrittenExportMenuItems from '../../export/components/WrittenExportMenuItems.vue'
import LanguageSwitcher from '../../../shell/components/LanguageSwitcher.vue'
import ThemeToggle from '../../../shell/components/ThemeToggle.vue'
import type { Theme } from '../../../shared/composables/useTheme'
import type { WrittenInstructionFormat } from '../../../types/pattern'

defineProps<{ theme: Theme }>()
const emit = defineEmits<{ new: []; open: []; save: []; guide: []; theme: []; instructions: [format: WrittenInstructionFormat] }>()
const { t } = useI18n({ useScope: 'global' })
</script>

<template>
  <header class="border-b border-base-300 bg-base-100">
    <div class="navbar min-h-14 px-2 sm:px-4">
      <div class="navbar-start min-w-0 gap-2">
        <span class="truncate text-lg font-semibold tracking-tight">Stitch Witch</span>
      </div>
      <nav
        class="navbar-center hidden gap-1 lg:flex"
        :aria-label="t('livePattern.nav.actions')"
      >
        <button
          class="btn btn-ghost btn-sm"
          type="button"
          @click="emit('new')"
        >
          <span
            class="mdi mdi-file-plus-outline text-lg"
            aria-hidden="true"
          />{{ t('livePattern.nav.new') }}
        </button>
        <button
          class="btn btn-ghost btn-sm"
          type="button"
          @click="emit('open')"
        >
          <span
            class="mdi mdi-folder-open-outline text-lg"
            aria-hidden="true"
          />{{ t('livePattern.nav.open') }}
        </button>
        <button
          class="btn btn-ghost btn-sm"
          type="button"
          aria-keyshortcuts="Control+S Meta+S"
          @click="emit('save')"
        >
          <span
            class="mdi mdi-content-save-outline text-lg"
            aria-hidden="true"
          />{{ t('livePattern.nav.save') }}
        </button>
        <ProjectExportDropdown
          written-only
          @instructions="emit('instructions', $event)"
        />
      </nav>
      <div class="navbar-end gap-1">
        <AppDropdown
          class="lg:hidden"
          :label="t('livePattern.nav.actions')"
          align="right"
          panel-role="menu"
        >
          <template #trigger="{ open, panelId }">
            <button
              class="btn btn-ghost btn-square size-11 touch-manipulation"
              type="button"
              :aria-label="t('livePattern.nav.actions')"
              aria-haspopup="menu"
              :aria-controls="panelId"
              :aria-expanded="open"
            >
              <span
                class="mdi mdi-dots-vertical text-lg"
                aria-hidden="true"
              />
            </button>
          </template>
          <template #default="{ close }">
            <ul class="menu app-menu w-64 max-w-[calc(100vw-1rem)] [&_button]:min-h-11">
              <li>
                <button
                  type="button"
                  @click="emit('new'); close(true)"
                >
                  <span
                    class="mdi mdi-file-plus-outline"
                    aria-hidden="true"
                  />{{ t('livePattern.nav.new') }}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  @click="emit('open'); close(true)"
                >
                  <span
                    class="mdi mdi-folder-open-outline"
                    aria-hidden="true"
                  />{{ t('livePattern.nav.open') }}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  aria-keyshortcuts="Control+S Meta+S"
                  @click="emit('save'); close(true)"
                >
                  <span
                    class="mdi mdi-content-save-outline"
                    aria-hidden="true"
                  />{{ t('livePattern.nav.save') }}
                </button>
              </li>
              <WrittenExportMenuItems @instructions="close(true); emit('instructions', $event)" />
            </ul>
          </template>
        </AppDropdown>
        <button
          class="btn btn-ghost btn-square size-11 touch-manipulation"
          type="button"
          :aria-label="t('livePattern.nav.guide')"
          :title="t('livePattern.nav.guide')"
          @click="emit('guide')"
        >
          <span
            class="mdi mdi-help-circle-outline text-lg"
            aria-hidden="true"
          />
        </button>
        <LanguageSwitcher />
        <ThemeToggle
          :theme="theme"
          @toggle="emit('theme')"
        />
      </div>
    </div>
  </header>
</template>
