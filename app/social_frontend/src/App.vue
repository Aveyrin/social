<script setup>
import AppFooter from "./views/main/AppFooter.vue";
</script>

<template>
  <div class="min-h-dvh">
    <router-view :key="$route.path" />

    <AppFooter />
  </div>
</template>
