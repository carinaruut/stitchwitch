<script setup lang="ts">
import type { LiveWrittenInstructions } from '../domain/writtenInstructions'

defineProps<{ document: LiveWrittenInstructions }>()
</script>

<template>
  <article
    class="print-only live-instructions-print"
    :aria-label="document.title"
  >
    <header class="print-header">
      <h1>{{ document.title }}</h1>
    </header>
    <section
      v-if="document.legend"
      class="mt-5"
    >
      <h2 class="text-lg font-bold">
        {{ document.legend.title }}
      </h2>
      <dl>
        <div
          v-for="entry in document.legend.entries"
          :key="entry.abbreviation"
          class="break-inside-avoid"
        >
          <dt class="inline font-bold">
            {{ entry.abbreviation }}:
          </dt>
          <dd class="inline whitespace-pre-wrap break-words">
            {{ entry.description }}
          </dd>
        </div>
      </dl>
    </section>
    <section
      v-for="part in document.parts"
      :key="part.id"
      class="mt-5"
    >
      <h2 class="text-lg font-bold">
        {{ part.title }}
      </h2>
      <p
        v-if="part.note"
        class="whitespace-pre-wrap break-words"
      >
        {{ part.note }}
      </p>
      <ol class="mt-2">
        <li
          v-for="row in part.rows"
          :key="row.label"
          class="break-inside-avoid border-t border-gray-300 py-2"
        >
          <h3 class="font-bold">
            {{ row.label }}:
          </h3>
          <p
            v-for="(line, index) in row.lines"
            :key="index"
            class="whitespace-pre-wrap break-words"
          >
            {{ line }}
          </p>
        </li>
      </ol>
    </section>
  </article>
</template>

<style scoped>
@media print {
  .live-instructions-print {
    page: instructions;
    font-size: 10pt;
  }

  h2,
  h3 {
    break-after: avoid;
  }
}
</style>
