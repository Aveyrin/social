// useHashIterator.ts
import { type Ref, ref, watch, isRef } from "vue";
import { encodeGenome } from "../hashables/encode";

export type HashSelections = Record<string, string[]>;

type FieldDef = {
  key: string;
  type: "single" | "multi";
};

type GenomeIteratorState = {
  // only single-select keys are iterated
  singleKeys: string[];
  singleChoices: string[][];
  indices: number[];
  done: boolean;
};

function getSelectedItems(
  selectedItems: HashSelections | Ref<HashSelections>,
): HashSelections {
  return isRef(selectedItems) ? selectedItems.value : selectedItems;
}

// ------------------------------------------------------------
// 1. Build a fresh iterator state from selectedItems
//    Only SINGLE selects participate in the cartesian product
// ------------------------------------------------------------
function createIteratorState(
  selectedItems: HashSelections | Ref<HashSelections>,
  fields: FieldDef[],
): GenomeIteratorState {
  const items = getSelectedItems(selectedItems);
  const singleFields = fields.filter((f) => f.type === "single");

  const singleKeys = singleFields.map((f) => f.key);
  const singleChoices = singleKeys.map((k) => items[k] ?? []);

  const allEmpty = singleChoices.every((arr) => arr.length === 0);

  return {
    singleKeys,
    singleChoices,
    indices: singleChoices.map(() => 0),
    done: allEmpty,
  };
}

// ------------------------------------------------------------
// 2. Build a "comboSelectedItems" object for encodeGenome()
//    - single: one option per key (from iterator)
//    - multi: ALL selected options for that key
// ------------------------------------------------------------
function buildCombo(
  state: GenomeIteratorState,
  selectedItems: HashSelections | Ref<HashSelections>,
  fields: FieldDef[],
): Record<string, string[]> {
  const items = getSelectedItems(selectedItems);
  const combo: Record<string, string[]> = {};

  for (const field of fields) {
    const { key, type } = field;
    const selected = items[key] ?? [];

    if (type === "multi") {
      // Multi-select: include ALL selected options
      combo[key] = [...selected];
    } else {
      // Single-select: use iterator index
      const idx = state.singleKeys.indexOf(key);
      if (idx === -1) {
        combo[key] = [];
        continue;
      }

      const arr = state.singleChoices[idx];
      combo[key] = arr.length ? [arr[state.indices[idx]]] : [];
    }
  }

  return combo;
}

// ------------------------------------------------------------
// 3. Advance the iterator lexicographically (only singles)
// ------------------------------------------------------------
function advance(state: GenomeIteratorState) {
  if (state.done) return;

  for (let i = state.indices.length - 1; i >= 0; i--) {
    const max = state.singleChoices[i].length;
    if (!max) continue;

    state.indices[i]++;

    if (state.indices[i] < max) {
      return;
    } else {
      state.indices[i] = 0;
    }
  }

  state.done = true;
}

// ------------------------------------------------------------
// 4. PERSISTENT ITERATOR
// ------------------------------------------------------------
export function usePersistentGenomeIterator(
  selectedItems: HashSelections | Ref<HashSelections>,
  selectedGeohash: Ref<string>,
  fields: FieldDef[], // <-- pass your schema in here
) {
  const seenHashes = ref<Set<string>>(new Set());
  const iterator = ref<GenomeIteratorState | null>(null);

  function rebuildIterator() {
    const newState = createIteratorState(selectedItems, fields);

    // Fast-forward past all previously-seen hashes
    while (!newState.done) {
      const combo = buildCombo(newState, selectedItems, fields);
      const hash = encodeGenome(combo, selectedGeohash.value);

      if (!seenHashes.value.has(hash)) {
        break;
      }

      advance(newState);
    }

    iterator.value = newState;
  }

  const selectedItemsSource = isRef(selectedItems)
    ? selectedItems
    : () => selectedItems;

  watch(
    [selectedItemsSource, selectedGeohash],
    () => {
      rebuildIterator();
    },
    { deep: true },
  );

  rebuildIterator();

  function nextGenomeHash(): {
    hash: string;
    combo: Record<string, string[]>;
  } | null {
    const state = iterator.value;
    if (!state || state.done) return null;

    const combo = buildCombo(state, selectedItems, fields);
    const hash = encodeGenome(combo, selectedGeohash.value);

    seenHashes.value.add(hash);
    advance(state);

    return { hash, combo };
  }

  function resetAllProgress() {
    seenHashes.value = new Set();
    rebuildIterator();
  }

  return {
    nextGenomeHash,
    resetAllProgress,
    seenHashes,
    iterator,
  };
}
