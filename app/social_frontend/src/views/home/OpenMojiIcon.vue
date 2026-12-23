<script setup lang="ts">
import { ref, watch } from "vue";

const props = defineProps<{ code: string }>();
const failed = ref(false);
watch(() => props.code, () => { failed.value = false; });
</script>

<template>
  <span v-if="failed" class="emoji-error" role="status">Emoji unavailable</span>
  <img v-else :src="`/openmoji/${code}.svg`" alt="" loading="lazy" @error="failed = true" />
</template>

<style scoped>
.emoji-error { display: inline-block; color: #ffd5d9; font-size: .75rem; line-height: 1.2; overflow-wrap: anywhere; }
</style>
