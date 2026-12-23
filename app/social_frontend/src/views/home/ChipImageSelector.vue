<script setup>
import { ref } from "vue";

const props = defineProps({
  label: String,
  description: String,
  options: Array,
  sources: Array,
  selected: Array,
  size: { type: String, default: "w-55 h-55" },
  descriptions: {
    type: Object,
    default: () => ({}),
  },
  element: {
    type: Object,
    default: () => ({}),
  },
  mode: {
    type: String,
    default: "multi",
  },
});

const selectedOption = ref(null);

const emit = defineEmits(["update:selected"]);

// Modal state (inside child)
const modalOpen = ref(false);
const modalOption = ref(null);

function toggle(option) {
  if (props.mode === "single") {
    emit("update:selected", [option]);
    return;
  }

  const newValue = props.selected.includes(option)
    ? props.selected.filter((o) => o !== option)
    : [...props.selected, option];

  emit("update:selected", newValue);
}

function openDescription(option) {
  if (!props.descriptions || !props.descriptions[option]) return;

  modalOption.value = option;
  modalOpen.value = true;
}
</script>

<template>
  <div>
    <p class="font-semibold text-white/20 text-sm text-center">
      {{ label }}
    </p>

    <p class="mb-2 text-center text-sm">{{ description }}</p>

    <div
      class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 justify-center"
    >
      <div
        v-for="(src, i) in options"
        :key="src"
        @click="toggle(src)"
        @dblclick="openDescription(src)"
        class="p-4 h-45 w-35 rounded-xl transition-all duration-200 select-none bg-[#111] text-gray-200 shadow-[4px_4px_6px_#000000,-4px_-4px_6px_#1f1f1f] hover:shadow-[5px_5px_10px_#000000,-5px_-5px_10px_#262626] flex flex-col items-center justify-center gap-3 border-2 border-transparent"
        :class="
          props.selected.includes(src)
            ? 'text-white bg-[#151515] border-white shadow-[0_0_12px_rgba(255,255,255,0.25),inset_6px_6px_12px_#000000,inset_-6px_-6px_12px_#262626]'
            : 'grayscale opacity-80'
        "
      >
        <img
          v-if="props.sources[i]"
          :src="props.sources[i]"
          :class="[size, 'object-contain transition-all duration-200']"
        />

        <span class="text-center text-sm sm:text-base">
          {{ src }}
        </span>
      </div>
    </div>
    <!-- Modal (inside child) -->
    <div
      v-if="modalOpen"
      class="fixed inset-0 bg-black/60 flex items-center justify-center"
      @click="modalOpen = false"
    >
      <div
        class="bg-[#111] p-6 rounded-xl shadow-xl w-80 text-center"
        @click.stop
      >
        <h2 class="text-xl font-bold mb-2">{{ modalOption }}</h2>

        <h3 v-if="props.element?.[modalOption]" class="text-xl font-bold mb-2">
          {{ props.element[modalOption] }}
        </h3>

        <p class="text-gray-300">
          {{ props.descriptions[modalOption] }}
        </p>

        <button
          class="mt-4 text-red-400 hover:text-red-300"
          @click="modalOpen = false"
        >
          Close
        </button>
      </div>
    </div>
  </div>
</template>
