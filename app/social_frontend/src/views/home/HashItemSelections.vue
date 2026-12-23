<script setup>
import { ref } from "vue";
import { GENOME_SCHEMA } from "../../schema/genome_schema";
import ImageSelector from "./ImageSelector.vue";
import GeoPicker from "./GeoPicker.vue";

const openGeoModal = ref(false);
const geohashSelection = ref("");
const emit = defineEmits(["update:geohash"]);

defineProps({
  selectedItems: Object,
  geohash: String,
});

//=========================//
//
// Schema
//
//=========================//

const schema_type = GENOME_SCHEMA.find((c) => c.key === "type");
const schema_sex = GENOME_SCHEMA.find((c) => c.key === "sex");
const schema_age = GENOME_SCHEMA.find((c) => c.key === "age");
const schema_presentation = GENOME_SCHEMA.find((c) => c.key === "presentation");
const schema_tribi = GENOME_SCHEMA.find((c) => c.key === "tribi");
const schema_virelos = GENOME_SCHEMA.find((c) => c.key === "virelos");
const schema_physique = GENOME_SCHEMA.find((c) => c.key === "physique");
const schema_relationality = GENOME_SCHEMA.find(
  (c) => c.key === "relationality",
);
const schema_seriosity = GENOME_SCHEMA.find((c) => c.key === "seriosity");
const schema_drugs = GENOME_SCHEMA.find((c) => c.key === "drugs");
const schema_religion = GENOME_SCHEMA.find((c) => c.key === "religion");
const schema_politics = GENOME_SCHEMA.find((c) => c.key === "politics");
const schema_quorum = GENOME_SCHEMA.find((c) => c.key === "quorum");
const schema_quorum_dynamic = GENOME_SCHEMA.find(
  (c) => c.key === "quorumDynamic",
);
const schema_ethnicity = GENOME_SCHEMA.find((c) => c.key === "ethnicity");
</script>

<template>
  <div class="flex justify-center">
    <button class="geohash-button text-white mb-2" @click="openGeoModal = true">
      GeoHash :
      <span v-if="geohash">{{ geohash.toUpperCase() }}</span>
      <span v-else>Click To Select</span>
    </button>
  </div>

  <!-- Type -->
  <!-- Single Selection -->
  <div class="filter-section">
    <h4>Type</h4>
    <div class="chips" v-if="schema_type">
      <button
        v-for="t in schema_type.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.type.includes(t) }"
        @click="selectedItems.type = [t]"
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Sex -->
  <div class="filter-section">
    <h4>Sex</h4>
    <ImageSelector
      v-model:selected="selectedItems.sex"
      :options="[
        {
          id: '',
          color: '/images/xx_color.png',
          grey: '/images/xx_grey.png',
        },
        {
          id: 'Sex',
          color: '/images/xy_color.png',
          grey: '/images/xy_grey.png',
        },
      ]"
      size="w-17 h-17"
    />
  </div>

  <!-- Age -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Age</h4>
    <div class="chips" v-if="schema_age">
      <button
        v-for="t in schema_age.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.age.includes(t) }"
        @click="
          selectedItems.age = selectedItems.age.includes(t)
            ? selectedItems.age.filter((x) => x !== t)
            : [...selectedItems.age, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Presentation -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Presentation</h4>
    <div class="chips" v-if="schema_presentation">
      <button
        v-for="t in schema_presentation.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.presentation.includes(t) }"
        @click="
          selectedItems.presentation = selectedItems.presentation.includes(t)
            ? selectedItems.presentation.filter((x) => x !== t)
            : [...selectedItems.presentation, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Tribi -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Tribi</h4>
    <div class="chips" v-if="schema_tribi">
      <button
        v-for="t in schema_tribi.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.tribi.includes(t) }"
        @click="
          selectedItems.tribi = selectedItems.tribi.includes(t)
            ? selectedItems.tribi.filter((x) => x !== t)
            : [...selectedItems.tribi, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Virelos -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Virelos</h4>
    <div class="chips" v-if="schema_virelos">
      <button
        v-for="t in schema_virelos.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.virelos.includes(t) }"
        @click="
          selectedItems.virelos = selectedItems.virelos.includes(t)
            ? selectedItems.virelos.filter((x) => x !== t)
            : [...selectedItems.virelos, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Physique -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Physique</h4>
    <div class="chips" v-if="schema_physique">
      <button
        v-for="t in schema_physique.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.physique.includes(t) }"
        @click="
          selectedItems.physique = selectedItems.physique.includes(t)
            ? selectedItems.physique.filter((x) => x !== t)
            : [...selectedItems.physique, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Relationality -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Relationality</h4>
    <div class="chips" v-if="schema_relationality">
      <button
        v-for="t in schema_relationality.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.relationality.includes(t) }"
        @click="
          selectedItems.relationality = selectedItems.relationality.includes(t)
            ? selectedItems.relationality.filter((x) => x !== t)
            : [...selectedItems.relationality, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Seriosity -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Seriosity</h4>
    <div class="chips" v-if="schema_seriosity">
      <button
        v-for="t in schema_seriosity.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.seriosity.includes(t) }"
        @click="
          selectedItems.seriosity = selectedItems.seriosity.includes(t)
            ? selectedItems.seriosity.filter((x) => x !== t)
            : [...selectedItems.seriosity, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Drugs -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Drugs</h4>
    <div class="chips" v-if="schema_drugs">
      <button
        v-for="t in schema_drugs.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.drugs.includes(t) }"
        @click="
          selectedItems.drugs = selectedItems.drugs.includes(t)
            ? selectedItems.drugs.filter((x) => x !== t)
            : [...selectedItems.drugs, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Religion -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Religion</h4>
    <div class="chips" v-if="schema_religion">
      <button
        v-for="t in schema_religion.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.religion.includes(t) }"
        @click="
          selectedItems.religion = selectedItems.religion.includes(t)
            ? selectedItems.religion.filter((x) => x !== t)
            : [...selectedItems.religion, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Politics -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Politics</h4>
    <div class="chips" v-if="schema_politics">
      <button
        v-for="t in schema_politics.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.politics.includes(t) }"
        @click="
          selectedItems.politics = selectedItems.politics.includes(t)
            ? selectedItems.politics.filter((x) => x !== t)
            : [...selectedItems.politics, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Quorum -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Quorum</h4>
    <div class="chips" v-if="schema_quorum">
      <button
        v-for="t in schema_quorum.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.quorum.includes(t) }"
        @click="
          selectedItems.quorum = selectedItems.quorum.includes(t)
            ? selectedItems.quorum.filter((x) => x !== t)
            : [...selectedItems.quorum, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Quorum Dynamic -->
  <!-- Multi Selection -->
  <div class="filter-section">
    <h4>Quorum Dynamic</h4>
    <div class="chips" v-if="schema_quorum_dynamic">
      <button
        v-for="t in schema_quorum_dynamic.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.quorum_dynamic.includes(t) }"
        @click="
          selectedItems.quorum_dynamic = selectedItems.quorum_dynamic.includes(
            t,
          )
            ? selectedItems.quorum_dynamic.filter((x) => x !== t)
            : [...selectedItems.quorum_dynamic, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <!-- Ethnicity -->
  <!-- Multi Select -->
  <div class="filter-section">
    <h4>Ethnicity</h4>
    <div class="chips" v-if="schema_ethnicity">
      <button
        v-for="t in schema_ethnicity.options"
        :key="t"
        class="chip"
        :class="{ active: selectedItems.ethnicity.includes(t) }"
        @click="
          selectedItems.ethnicity = selectedItems.ethnicity.includes(t)
            ? selectedItems.ethnicity.filter((x) => x !== t)
            : [...selectedItems.ethnicity, t]
        "
      >
        {{ t }}
      </button>
    </div>
  </div>

  <div class="mb-50"></div>

  <!-- Bottom Sheet Modal -->
  <Teleport to="body">
    <div
      v-if="openGeoModal"
      class="fixed inset-0 backdrop-blur-sm flex items-end z-50"
      @click.self="openGeoModal = false"
    >
      <div
        class="text-white w-full rounded-t-2xl p-4 shadow-xl max-h-[80vh] overflow-y-auto"
      >
        <h3 class="text-lg font-semibold mb-4">Select Location</h3>

        <GeoPicker
          :geohash="geohash"
          @update:geohash="emit('update:geohash', $event)"
          @close="openGeoModal = false"
        />
      </div></div
  ></Teleport>
</template>

<style scoped>
/* Filters */
.filters {
  width: 30%;
  padding: 16px;
  border-right: 1px solid #222;
  overflow-y: auto;
  background: #080808;
}
.filter-section + .filter-section {
  margin-top: 16px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid #444;
  background: #111;
  color: #eee;
  font-size: 12px;
  cursor: pointer;
}
.chip.active {
  background: #5e0b0b;
  border-color: #5e0b0b;
}

.geohash-button {
  padding: 10px 15px;
  border-radius: 999px;
  border: 1px solid #444;
  background: #111;
  color: #eee;
  font-size: 14px;
  cursor: pointer;
}
</style>
