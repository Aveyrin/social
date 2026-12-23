<script setup lang="ts">
import { computed, ref, watch } from "vue";
import openmoji from "openmoji/data/openmoji.json";
import OpenMojiIcon from "./OpenMojiIcon.vue";

defineEmits<{ select: [hexcode: string]; close: [] }>();
const query = ref("");
const group = ref("");
const limit = ref(60);
const groups = [...new Set(openmoji.map((item) => item.group))];
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase();
  return openmoji.filter(
    (item) =>
      (!group.value || item.group === group.value) &&
      (!search ||
        `${item.annotation} ${item.tags} ${item.openmoji_tags} ${item.hexcode}`
          .toLowerCase()
          .includes(search)),
  );
});
watch([query, group], () => {
  limit.value = 60;
});
</script>

<template>
  <div class="emoji-picker app-card-soft">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h4 class="font-bold">Choose an OpenMoji</h4>
      <button type="button" class="app-link" @click="$emit('close')">
        Close emoji picker
      </button>
    </div>
    <div class="mt-3 grid gap-3 sm:grid-cols-2">
      <label class="app-field"
        >Search emojis
        <input v-model="query" class="app-input" placeholder="i.e. heart" />
      </label>
      <label class="app-field"
        >Category
        <select v-model="group" class="app-input">
          <option value="">All categories</option>
          <option v-for="name in groups" :key="name" :value="name">
            {{ name.replace(/-/g, " ") }}
          </option>
        </select>
      </label>
    </div>
    <p class="app-muted mt-3">{{ filtered.length }} emojis found.</p>
    <div class="emoji-grid mt-3">
      <button
        v-for="item in filtered.slice(0, limit)"
        :key="item.hexcode"
        type="button"
        class="emoji-choice"
        :aria-label="`Choose ${item.annotation}`"
        :title="item.annotation"
        @click="$emit('select', item.hexcode)"
      >
        <OpenMojiIcon :code="item.hexcode" />
      </button>
    </div>
    <button
      v-if="limit < filtered.length"
      type="button"
      class="app-link mt-3"
      @click="limit += 60"
    >
      Show more emojis
    </button>
    <p class="app-muted mt-3">
      Artwork by
      <a
        class="app-link"
        href="https://openmoji.org/"
        target="_blank"
        rel="noopener noreferrer"
        >OpenMoji</a
      >, licensed under
      <a
        class="app-link"
        href="https://creativecommons.org/licenses/by-sa/4.0/"
        target="_blank"
        rel="noopener noreferrer"
        >CC BY-SA 4.0</a
      >.
    </p>
  </div>
</template>

<style scoped>
.emoji-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
  gap: 0.4rem;
}
.emoji-choice {
  border: 1px solid #555;
  border-radius: 0.5rem;
  padding: 0.35rem;
  background: #222;
  cursor: pointer;
}
.emoji-choice:hover {
  border-color: #e8b3b3;
}
.emoji-choice:focus-visible {
  outline: 3px solid #e8b3b3;
  outline-offset: 2px;
}
.emoji-choice img {
  width: 100%;
  aspect-ratio: 1;
}
</style>
