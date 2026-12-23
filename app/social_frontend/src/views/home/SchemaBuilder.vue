<script setup lang="ts">
import { ref } from "vue";
import {
  newQuestionKey,
  questionKey,
  updateChoices,
} from "../../schema/editor";
import type { Category, PublicationSchema } from "../../schema/publication";
import { profileLabel } from "../../utils/profile";
import OpenMojiIcon from "./OpenMojiIcon.vue";
import OpenMojiPicker from "./OpenMojiPicker.vue";
type Group = "genome" | "attributes";
const props = defineProps<{ modelValue: PublicationSchema }>();
const emit = defineEmits<{ "update:modelValue": [value: PublicationSchema] }>();
const lastAdded = ref("");
const pendingRemoval = ref("");
const activeEmojiPicker = ref("");

function updateCategory(group: Group, index: number, patch: Partial<Category>) {
  const categories = props.modelValue[group].map((category, i) =>
    i === index ? { ...category, ...patch } : category,
  );
  emit("update:modelValue", { ...props.modelValue, [group]: categories });
}

function addQuestion(group: Group) {
  const categories = props.modelValue[group];
  pendingRemoval.value = "";
  lastAdded.value = `${group}:${categories.length}`;
  emit("update:modelValue", {
    ...props.modelValue,
    [group]: [
      ...categories,
      {
        key: newQuestionKey(categories),
        type: "single",
        options: ["Option 1", "Option 2"],
      },
    ],
  });
}

function removeQuestion(group: Group, index: number) {
  lastAdded.value = "";
  pendingRemoval.value = "";
  activeEmojiPicker.value = "";
  emit("update:modelValue", {
    ...props.modelValue,
    [group]: props.modelValue[group].filter((_, i) => i !== index),
  });
}

function selectEmoji(
  group: Group,
  index: number,
  optionIndex: number,
  hexcode: string,
) {
  const category = props.modelValue[group][index];
  const emojis = category.options.map((_, i) =>
    i === optionIndex ? hexcode : (category.emojis?.[i] ?? ""),
  );
  updateCategory(group, index, { emojis });
  activeEmojiPicker.value = "";
}

function changeOptions(group: Group, index: number, event: Event) {
  activeEmojiPicker.value = "";
  updateCategory(
    group,
    index,
    updateChoices(
      props.modelValue[group][index],
      inputValue(event).split("\n"),
    ),
  );
}

function inputValue(event: Event) {
  return (
    event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  ).value;
}

function label(key: string) {
  return profileLabel(key);
}
</script>

<template>
  <div class="app-stack">
    <label class="app-check app-card-soft">
      <input
        type="checkbox"
        :checked="modelValue.geohash"
        @change="
          emit('update:modelValue', {
            ...modelValue,
            geohash: ($event.target as HTMLInputElement).checked,
          })
        "
      />
      <span
        ><strong>Enable Geohash Location Selection</strong><br /><span
          class="app-muted"
          >People can choose whether to share a 3-character geohash
          location.</span
        ></span
      >
    </label>
    <label v-if="modelValue.version === 3" class="app-check app-card-soft">
      <input
        type="checkbox"
        :checked="modelValue.hometown"
        @change="
          emit('update:modelValue', {
            ...modelValue,
            hometown: ($event.target as HTMLInputElement).checked,
          })
        "
      />
      <span
        ><strong>Enable Geohash Hometown Selection</strong><br /><span
          class="app-muted"
          >The optional hometown area is public profile data and is not part of
          the searchable genome.</span
        ></span
      >
    </label>
    <section
      v-for="group in ['genome', 'attributes'] as const"
      :key="group"
      class="app-card-soft"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="font-bold">
            {{
              group === "genome"
                ? "Searchable Genome Sequence"
                : "Profile Features"
            }}
          </h3>
          <p class="app-muted">
            {{
              group === "genome"
                ? "Choices stored in the searchable genome."
                : "Additional profile choices that can also be filtered in Discovery."
            }}
            All answers are optional.
          </p>
        </div>
        <button
          type="button"
          class="app-button app-button-secondary"
          @click="addQuestion(group)"
        >
          Add question
        </button>
      </div>
      <p v-if="!modelValue[group].length" class="app-muted mt-4">
        No questions in this section yet.
      </p>
      <div class="mt-4 grid gap-2">
        <details
          v-for="(category, index) in modelValue[group]"
          :key="index"
          class="builder-question"
          :open="lastAdded === `${group}:${index}`"
        >
          <summary class="cursor-pointer font-semibold">
            {{ label(category.key) || "Unnamed question" }}
            <span class="app-muted"
              >· {{ category.options.length }} choices</span
            >
          </summary>
          <div class="mt-4 grid gap-4">
            <label class="app-field"
              >Question name
              <input
                :value="label(category.key)"
                class="app-input"
                placeholder="i.e. Favorite activities"
                @change="
                  updateCategory(group, index, {
                    key: questionKey(inputValue($event)),
                  })
                "
              />
              <span class="app-muted opacity-30"
                >Use letters, numbers and spaces. Names must start with a letter
                and be unique within this section.</span
              >
            </label>
            <label class="app-field"
              >How many answers can someone choose?
              <select
                :value="category.type"
                class="app-input"
                @change="
                  updateCategory(group, index, {
                    type: inputValue($event) === 'multi' ? 'multi' : 'single',
                  })
                "
              >
                <option value="single">One answer</option>
                <option value="multi">Multiple answers</option>
              </select>
            </label>
            <label class="app-field"
              >Answer choices
              <textarea
                :value="category.options.join('\n')"
                class="app-input"
                rows="4"
                @input="changeOptions(group, index, $event)"
              ></textarea>
              <span class="app-muted opacity-30"
                >Put each choice on its own line. Choices cannot be blank or
                repeated.</span
              >
            </label>
            <details>
              <summary class="cursor-pointer font-bold">
                Add emojis to choices (optional)
              </summary>
              <p class="app-muted mt-2">
                Choose OpenMoji artwork for each answer. Changing an answer's
                text clears its chosen emoji.
              </p>
              <div
                v-for="(option, optionIndex) in category.options"
                :key="optionIndex"
                class="mt-3"
              >
                <div class="flex flex-wrap items-center gap-3">
                  <OpenMojiIcon
                    v-if="category.emojis?.[optionIndex]"
                    :code="category.emojis[optionIndex]"
                    class="h-10 w-10"
                  />
                  <span class="break-words">{{
                    option || "Empty choice"
                  }}</span>
                  <button
                    type="button"
                    class="app-link"
                    :aria-label="`Choose emoji for ${option || 'empty choice'}`"
                    @click="
                      activeEmojiPicker =
                        activeEmojiPicker === `${group}:${index}:${optionIndex}`
                          ? ''
                          : `${group}:${index}:${optionIndex}`
                    "
                  >
                    Choose emoji
                  </button>
                  <button
                    v-if="category.emojis?.[optionIndex]"
                    type="button"
                    class="app-link"
                    :aria-label="`Use default icon for ${option}`"
                    @click="selectEmoji(group, index, optionIndex, '')"
                  >
                    Use default icon
                  </button>
                </div>
                <OpenMojiPicker
                  v-if="
                    activeEmojiPicker === `${group}:${index}:${optionIndex}`
                  "
                  class="mt-3"
                  @select="selectEmoji(group, index, optionIndex, $event)"
                  @close="activeEmojiPicker = ''"
                />
              </div>
            </details>
            <div class="flex flex-wrap items-center gap-4">
              <button
                v-if="pendingRemoval !== `${group}:${index}`"
                type="button"
                class="app-link"
                :aria-label="`Remove question ${label(category.key) || index + 1}`"
                @click="pendingRemoval = `${group}:${index}`"
              >
                Remove question
              </button>
              <template v-else>
                <span class="app-muted"
                  >Remove this question and its choices?</span
                >
                <button
                  type="button"
                  class="app-link"
                  @click="removeQuestion(group, index)"
                >
                  Yes, remove
                </button>
                <button
                  type="button"
                  class="app-link"
                  @click="pendingRemoval = ''"
                >
                  Cancel
                </button>
              </template>
            </div>
          </div>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.builder-question {
  background: #19131b;
  border: 1px solid #55434f;
  border-radius: 0.65rem;
  padding: 0.8rem 1rem;
}
</style>
