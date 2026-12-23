<script setup>
import { onMounted } from "vue";

const props = defineProps({
  options: Array,
  selected: {
    type: String,
    default: null,
  },
  size: { type: String, default: "w-55 h-55" },

  // NEW: simple boolean
  firstActive: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:selected"]);

function selectOption(id) {
  emit("update:selected", id);
}

onMounted(async () => {
  if (props.firstActive) {
    selectOption(props.options[0].id);
  }
});
</script>

<template>
  <div class="flex gap-6 justify-center overflow-visible">
    <div
      v-for="opt in options"
      :key="opt.id"
      class="cursor-pointer transition-all"
      @click="selectOption(opt.id)"
    >
      <img
        :src="selected === opt.id ? opt.color : opt.grey"
        :class="`${size} object-contain transition-all duration-200 hover:scale-105`"
      />
    </div>
  </div>
</template>
