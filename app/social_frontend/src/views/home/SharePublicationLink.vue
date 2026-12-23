<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { buildPublicationLink, type Publication } from "../../utils/publications";

const props = defineProps<{ publication: Publication }>();
const website = ref("");
const copyStatus = ref("");
const link = computed(() => {
  try {
    return { url: buildPublicationLink(website.value, props.publication), error: "" };
  } catch (e) {
    return { url: "", error: e instanceof Error ? e.message : String(e) };
  }
});
onMounted(() => { website.value = `${window.location.origin}/`; });
watch([website, () => props.publication], () => { copyStatus.value = ""; });

async function copy() {
  if (!link.value.url) return;
  try {
    await navigator.clipboard.writeText(link.value.url);
    copyStatus.value = "Link copied.";
  } catch (e) {
    copyStatus.value = `Unable to copy the link: ${e instanceof Error ? e.message : String(e)}. Select and copy it manually.`;
  }
}
</script>

<template>
  <div class="app-card-soft app-stack">
    <h3 class="font-bold">Share your publication</h3>
    <p class="app-muted">Enter the website where people should open your publication. Recipients can review the details before adding it.</p>
    <label class="app-field">Main website URL
      <input v-model="website" class="app-input" placeholder="https://aveyrin.com/" />
    </label>
    <p class="app-notice">The link contains the contract address, network details and RPC URL. Do not share private RPC keys or other secrets in the URL. A localhost website or RPC only works on the recipient's own computer.</p>
    <label v-if="link.url" class="app-field">Shareable link
      <textarea :value="link.url" class="app-input" rows="3" readonly @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
    </label>
    <button v-if="link.url" type="button" class="app-button app-button-secondary" @click="copy">Copy shareable link</button>
    <p v-if="link.error && website" role="alert" class="app-error">{{ link.error }}</p>
    <p v-if="copyStatus" role="status" class="app-muted">{{ copyStatus }}</p>
  </div>
</template>
