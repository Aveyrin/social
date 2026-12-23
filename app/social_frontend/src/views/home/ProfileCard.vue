<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { PublicationSchema } from "../../schema/publication";
import {
  optionEmoji,
  profileLabel,
  publishedAt,
  safePhoto,
  sexArtwork,
  type ProfileCardData,
} from "../../utils/profile";
import OpenMojiIcon from "./OpenMojiIcon.vue";

const props = defineProps<{
  card: ProfileCardData;
  schema: PublicationSchema;
  preview?: boolean;
}>();
defineEmits<{ open: [] }>();
const imageUrl = computed(() => safePhoto(props.card.photoUrl));
const imageFailed = ref(false);
watch(imageUrl, () => {
  imageFailed.value = false;
});
</script>

<template>
  <article
    class="profile-card"
    :class="{ 'example-card': card.example, 'interactive-card': !preview }"
  >
    <img
      v-if="imageUrl && !imageFailed"
      :src="imageUrl"
      alt="Profile photo"
      referrerpolicy="no-referrer"
      loading="lazy"
      class="max-h-96 w-full object-contain"
      @error="imageFailed = true"
    />
    <div v-else class="profile-placeholder" aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="24" r="11" stroke="currentColor" stroke-width="2" />
        <path
          d="M12 56c2-12 10-18 20-18s18 6 20 18"
          stroke="currentColor"
          stroke-width="2"
        />
      </svg>
    </div>
    <div class="space-y-3 p-5">
      <p v-if="card.example" class="app-eyebrow">Example only</p>
      <component
        :is="preview ? 'h3' : 'h2'"
        class="break-words text-xl font-bold"
        >{{ card.contact || "Your public contact" }}</component
      >
      <p v-if="card.photoUrl && !imageUrl" class="text-sm text-amber-300">
        Photo URL is not a valid HTTPS URL.
      </p>
      <p v-else-if="imageFailed" class="text-sm text-amber-300">
        The photo could not be loaded.
      </p>
      <p v-if="card.error" class="text-red-300">{{ card.error }}</p>
      <p v-if="card.geohash" class="app-muted">
        Approximate Location GeoHash: {{ card.geohash }}
      </p>
      <p v-if="card.hometown" class="app-muted">
        Hometown Geohash: {{ card.hometown }}
      </p>
      <dl
        v-for="(group, index) in [card.genome, card.attributes]"
        :key="index"
        class="space-y-1"
      >
        <template v-for="(values, key) in group" :key="key">
          <div v-if="values.length" class="break-words">
            <dt class="app-muted inline capitalize">
              {{ profileLabel(String(key)) }}:
            </dt>
            <dd class="inline">
              <template v-for="(value, valueIndex) in values" :key="value">
                <span v-if="valueIndex">, </span>
                <img
                  v-if="sexArtwork(index, String(key), value)"
                  :src="sexArtwork(index, String(key), value)"
                  :alt="value"
                  class="profile-sex-art"
                />
                <template v-else>
                  <OpenMojiIcon
                    v-if="optionEmoji(schema, index, String(key), value)"
                    :code="optionEmoji(schema, index, String(key), value)"
                    class="profile-emoji"
                  />{{ value }}
                </template>
              </template>
            </dd>
          </div>
        </template>
      </dl>
      <p v-if="preview" class="app-muted text-xs">
        Author, record and publication time will appear after publishing.
      </p>
      <p
        v-else-if="card.createdAt !== undefined"
        class="app-muted break-all text-xs"
      >
        Author: {{ card.author }} · Record {{ card.index }} ·
        {{ publishedAt(card.createdAt) }}
      </p>
      <span class="app-link">View profile</span>
    </div>
    <button
      v-if="!preview"
      type="button"
      class="profile-open"
      :aria-label="`View ${card.example ? 'example ' : ''}profile: ${card.contact}`"
      @click="$emit('open')"
    ></button>
  </article>
</template>

<style scoped>
.profile-card {
  position: relative;
  overflow: hidden;
  min-width: 0;
  border: 1px solid #444;
  border-radius: 1rem;
  background: #111;
}
.interactive-card:hover {
  border-color: #d69a9a;
}
.profile-open {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
  border-radius: inherit;
}
.profile-open:focus-visible {
  outline: 3px solid #e8b3b3;
  outline-offset: -4px;
}
.profile-placeholder {
  display: grid;
  place-items: center;
  height: 190px;
  color: #777;
  background: linear-gradient(145deg, #211616, #111);
}
.profile-placeholder svg {
  width: 70px;
  height: 70px;
}
.example-card {
  border-style: dashed;
}
.profile-emoji {
  display: inline-block;
  width: 1.4em;
  height: 1.4em;
  margin-right: 0.25em;
  vertical-align: middle;
}
.profile-sex-art {
  display: inline-block;
  width: 3rem;
  height: 3rem;
  object-fit: contain;
  vertical-align: middle;
}
.profile-emoji.emoji-error {
  width: auto;
  height: auto;
}
</style>
