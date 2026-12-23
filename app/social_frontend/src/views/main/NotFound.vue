<script setup>
import { smoothScroll } from "../../utils/smooth_scroll";
import AppFooter from "./AppFooter.vue";
import Header from "../home/Header.vue";
</script>

<template>
  <Header />
  <div class="flex flex-col">
    <!-- Centered Content Section -->
    <div class="mt-30 mb-30 flex-1 flex items-center justify-center">
      <div class="text-center">
        <div class="text-surface-900 mb-4 text-8xl qh1" style="color: #991b1b">
          404
        </div>
        <div class="text-surface-900 mb-2 text-8xl qh1">Not Found</div>
      </div>
    </div>

    <Footer :scrollTo="() => smoothScroll('#top')" />
  </div>
</template>
