<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'

defineProps<{ open: boolean }>()
defineEmits<{ close: [] }>()
const { t } = useI18n({ useScope: 'global' })
const content = ref<HTMLElement | null>(null)
const id = useId()
const sections = [
  { key: 'counter', icon: 'mdi-counter', topics: ['progress', 'floating'] },
  { key: 'rows', icon: 'mdi-text-box-outline', topics: ['castOn', 'instructions', 'notation', 'reset'] },
  { key: 'legend', icon: 'mdi-book-open-variant', topics: ['custom', 'reuse'] },
  { key: 'shaping', icon: 'mdi-tune-variant', topics: ['spacing', 'preview'] },
  { key: 'parts', icon: 'mdi-format-list-bulleted', topics: ['switching', 'removing'] },
  { key: 'mirror', icon: 'mdi-compare-horizontal', topics: ['comparison', 'corrections'] },
  { key: 'replay', icon: 'mdi-repeat', topics: ['startAgain', 'progress'] },
  { key: 'saving', icon: 'mdi-content-save-outline', topics: ['backups', 'formats', 'exports'] },
] as const

function scrollToSection(key: string) {
  const container = content.value
  const section = document.getElementById(`${id}-${key}`)
  if (!container || !section) return
  const top = container.scrollTop + section.getBoundingClientRect().top - container.getBoundingClientRect().top - 16
  container.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
</script>

<template>
  <AppModal
    :open="open"
    :title="t('livePattern.guide.title')"
    :close-label="t('guide.close')"
    size="wide"
    root-class="!z-[90]"
    panel-class="!max-h-[88dvh]"
    content-class="flex flex-col !overflow-hidden !p-0"
    @close="$emit('close')"
  >
    <template #header="{ close, titleId }">
      <header class="flex shrink-0 items-start justify-between gap-4 border-b border-base-300 bg-base-100 px-5 py-4 sm:px-7">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-primary-content">
            Stitch Witch
          </p>
          <h1
            :id="titleId"
            class="mt-1 text-2xl font-bold"
          >
            {{ t('livePattern.guide.title') }}
          </h1>
        </div>
        <button
          class="btn btn-ghost btn-sm btn-square"
          type="button"
          autofocus
          :aria-label="t('guide.close')"
          @click="close"
        >
          <span
            class="mdi mdi-close text-xl"
            aria-hidden="true"
          />
        </button>
      </header>
    </template>

    <nav
      class="flex shrink-0 gap-1 overflow-x-auto border-b border-base-300 bg-base-200/60 px-5 py-2 sm:px-7"
      :aria-label="t('guide.sectionsLabel')"
    >
      <button
        class="btn btn-ghost btn-xs shrink-0"
        type="button"
        @click="scrollToSection('start')"
      >
        {{ t('guide.nav.start') }}
      </button>
      <button
        v-for="section in sections"
        :key="section.key"
        class="btn btn-ghost btn-xs shrink-0"
        type="button"
        @click="scrollToSection(section.key)"
      >
        {{ t(`livePattern.guide.${section.key}.title`) }}
      </button>
    </nav>

    <div
      ref="content"
      class="min-h-0 flex-1 overflow-y-auto bg-base-100 px-5 py-5 sm:px-7 sm:py-6"
    >
      <section
        :id="`${id}-start`"
        class="rounded-box bg-primary px-5 py-5 text-primary-content"
      >
        <div class="flex items-center gap-3">
          <span
            class="mdi mdi-creation text-3xl"
            aria-hidden="true"
          />
          <div>
            <h2 class="text-lg font-bold">
              {{ t('livePattern.guide.start.title') }}
            </h2>
            <p class="text-sm opacity-80">
              {{ t('livePattern.guide.start.intro') }}
            </p>
          </div>
        </div>
        <ol class="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <li
            v-for="step in ['castOn', 'write', 'complete']"
            :key="step"
            class="rounded-box bg-primary-content/10 p-3"
          >
            <strong class="block">{{ t(`livePattern.guide.start.${step}.title`) }}</strong>
            {{ t(`livePattern.guide.start.${step}.text`) }}
          </li>
        </ol>
      </section>

      <section
        v-for="section in sections"
        :id="`${id}-${section.key}`"
        :key="section.key"
        class="mt-8"
      >
        <div class="mb-3 flex items-center gap-2">
          <span
            class="mdi text-xl text-primary-content"
            :class="section.icon"
            aria-hidden="true"
          />
          <h2 class="text-xl font-bold">
            {{ t(`livePattern.guide.${section.key}.title`) }}
          </h2>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <article
            v-for="topic in section.topics"
            :key="topic"
            class="app-card-body rounded-box border border-base-300"
          >
            <h3 class="font-bold">
              {{ t(`livePattern.guide.${section.key}.${topic}.title`) }}
            </h3>
            <p class="mt-1 text-sm text-base-content/70">
              {{ t(`livePattern.guide.${section.key}.${topic}.text`) }}
            </p>
          </article>
        </div>
      </section>
    </div>
  </AppModal>
</template>
