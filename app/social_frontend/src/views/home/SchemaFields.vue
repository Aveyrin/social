<script setup lang="ts">
import { GENOME_SCHEMA } from "../../schema/genome_schema";
import { ATTRIBUTES_SCHEMA } from "../../schema/attributes_schema";
import { OPTION_DESCRIPTIONS } from "../../schema/optionDescriptions";
import { toggleSelection, type Category, type Selections } from "../../schema/publication";
import { profileLabel, sexArtwork } from "../../utils/profile";
import OpenMojiIcon from "./OpenMojiIcon.vue";

const props = withDefaults(defineProps<{ categories: Category[]; modelValue: Selections; group: "genome" | "attributes"; emptyLabel?: string }>(), {
  emptyLabel: "Prefer not to say",
});
const emit = defineEmits<{ "update:modelValue": [value: Selections] }>();

function toggle(category: Category, option: string) {
  emit("update:modelValue", toggleSelection(props.modelValue, category, option));
}

function symbol(category: Category, option: string) {
  const source = (props.group === "genome" ? GENOME_SCHEMA : ATTRIBUTES_SCHEMA)
    .find((item) => item.key === category.key);
  if (!source) return "";
  const index = source.options.indexOf(option);
  return index < 0 ? "" : source.emojis[index] ?? "";
}

function emoji(category: Category, option: string) {
  return category.emojis?.[category.options.indexOf(option)] ?? "";
}

const houseImages: Record<string, string> = {
  Lyrex: "Water", Aerostica: "Earth", Winnntia: "Wind", Helltica: "Fire",
  Boabi: "Electric", Rosenvi: "Ice", Vashenti: "Shadow",
};

function image(category: Category, option: string, selected: boolean) {
  if (props.group === "genome" && category.key === "sex") {
    const sexImage = sexArtwork(0, category.key, option === "Sex" ? "Male" : option, selected);
    if (sexImage) return sexImage;
  }
  if (props.group === "attributes" && category.key === "house" &&
      Object.prototype.hasOwnProperty.call(houseImages, option)) {
    return `/images/${houseImages[option]}.png`;
  }
  return "";
}

function sexTone(category: Category, option: string) {
  if (props.group !== "genome" || category.key !== "sex") return "";
  return option === "Female" ? "sex-female" : option === "Male" || option === "Sex" ? "sex-male" : "";
}

function description(category: Category, option: string) {
  const original = (props.group === "genome" ? GENOME_SCHEMA : ATTRIBUTES_SCHEMA)
    .find((item) => item.key === category.key);
  const originalOptions = new Set(original?.options);
  if (!original || category.type !== original.type || category.options.length !== originalOptions.size ||
      category.options.some((choice) => !originalOptions.has(choice))) return "";
  const group = OPTION_DESCRIPTIONS[props.group];
  if (!Object.prototype.hasOwnProperty.call(group, category.key)) return "";
  const choices = group[category.key];
  return Object.prototype.hasOwnProperty.call(choices, option) ? choices[option] : "";
}
</script>

<template>
  <div class="grid gap-2">
    <details v-for="(category, index) in categories" :key="category.key" class="app-card-soft" :open="index === 0">
      <summary class="cursor-pointer font-semibold capitalize">
        {{ profileLabel(category.key) }}
        <span v-if="(modelValue[category.key] ?? []).length" class="app-muted font-normal"> · {{ (modelValue[category.key] ?? []).join(", ") }}</span>
      </summary>
      <p class="app-muted mt-3">{{ category.type === "single" ? "Choose one, or select it again to clear." : "Choose any that apply." }} {{ emptyLabel }} is always an option.</p>
      <p v-if="group === 'genome' && category.key === 'sex' && category.type === 'multi' && category.options.length === 1 && category.options[0] === 'Sex'" class="app-notice mt-2">This older publication stores only a Sex flag. Its unanswered value cannot be distinguished from female; existing records are not relabeled.</p>
      <p v-if="category.options.some((option) => description(category, option))" class="app-muted mt-2">Hover over a choice or use its info button to learn more.</p>
      <div class="choice-grid mt-3">
        <div
          v-for="option in category.options"
          :key="option"
          class="choice-item"
        >
          <button
            type="button"
            class="choice-chip"
            :class="[{ 'choice-chip-selected': (modelValue[category.key] ?? []).includes(option) }, sexTone(category, option)]"
            :aria-pressed="(modelValue[category.key] ?? []).includes(option)"
            :title="description(category, option) || undefined"
            @click="toggle(category, option)"
          >
            <img
              v-if="group === 'genome' && category.key === 'sex' && image(category, option, (modelValue[category.key] ?? []).includes(option))"
              :key="image(category, option, (modelValue[category.key] ?? []).includes(option))"
              :src="image(category, option, (modelValue[category.key] ?? []).includes(option))"
              alt=""
              class="choice-image"
            />
            <OpenMojiIcon v-else-if="emoji(category, option)" :code="emoji(category, option)" class="choice-image" />
            <img v-else-if="image(category, option, (modelValue[category.key] ?? []).includes(option))" :key="image(category, option, (modelValue[category.key] ?? []).includes(option))" :src="image(category, option, (modelValue[category.key] ?? []).includes(option))" alt="" class="choice-image" />
            <span v-else-if="symbol(category, option)" aria-hidden="true" :class="category.key === 'rose' && group === 'attributes' ? 'special-icon-card skyIcons' : 'emoji-card'">{{ symbol(category, option) }}</span>
            <span v-else-if="['age', 'height', 'weight'].includes(category.key)" aria-hidden="true" class="number-card qh2">{{ option }}</span>
            <span>{{ option }}</span>
          </button>
          <details v-if="description(category, option)" class="choice-details">
            <summary :aria-label="`More about ${option}`" class="choice-info">i</summary>
            <p class="choice-description">{{ description(category, option) }}</p>
          </details>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.choice-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 1rem; }
.choice-item { position: relative; min-width: 0; }
.choice-chip { width: 100%; min-width: 0; min-height: 120px; padding: 1rem .5rem; border: 2px solid transparent; border-radius: .75rem; background: #111; color: #e5e5e5; box-shadow: 4px 4px 6px #000, -4px -4px 6px #1f1f1f; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .75rem; overflow-wrap: anywhere; cursor: pointer; transition: box-shadow .2s, border-color .2s; }
.choice-chip:hover { box-shadow: 5px 5px 10px #000, -5px -5px 10px #262626; }
.choice-chip:focus-visible { outline: 3px solid #e8b3b3; outline-offset: 3px; }
.choice-chip-selected { border-color: #fff; color: #fff; background: #151515; box-shadow: 0 0 12px #ffffff40, inset 6px 6px 12px #000, inset -6px -6px 12px #262626; }
.choice-chip-selected.sex-female { border-color: #ff6fae; background: #3a1226; box-shadow: 0 0 14px #ff6fae80, inset 0 0 18px #ff6fae40; }
.choice-chip-selected.sex-male { border-color: #4da3ff; background: #0f2440; box-shadow: 0 0 14px #4da3ff80, inset 0 0 18px #4da3ff40; }
.choice-image { width: 70px; height: 70px; object-fit: contain; }
.choice-image.emoji-error { width: auto; height: auto; }
.choice-details { margin-top: .5rem; }
.choice-info { display: inline-grid; place-items: center; width: 2.75rem; height: 2.75rem; border: 1px solid #777; border-radius: 50%; cursor: pointer; list-style: none; }
.choice-info::-webkit-details-marker { display: none; }
.choice-info:focus-visible { outline: 3px solid #e8b3b3; outline-offset: 3px; }
.choice-description { margin-top: .5rem; color: #ddd; overflow-wrap: anywhere; }
</style>
