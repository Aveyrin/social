<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

import { parseAbi } from "viem";

import Header from "./Header.vue";
import PublicationSelect from "./PublicationSelect.vue";
import SchemaFields from "./SchemaFields.vue";
import GeoPicker from "./GeoPicker.vue";
import OpenMojiIcon from "./OpenMojiIcon.vue";
import ProfileCard from "./ProfileCard.vue";

import {
  DEFAULT_SCHEMA,
  decodeProfileSelections,
  matchesProfileSelections,
  reconcileSelections,
  type PublicationSchema,
  type Selections,
} from "../../schema/publication";

import { publicationAbi } from "../../utils/publicationArtifact";
import { genomePublicationAbi } from "../../utils/genomePublicationArtifact";

import {
  GenomeDiscoverySession,
  type GenomeBankReader,
  type DiscoveryProgress,
  type DiscoveryProfile,
} from "../../utils/discovery/genomeBankSearch";

import {
  loadPublication,
  publicClientFor,
  publicationKey,
  publications,
  selectedPublication,
  type Publication,
} from "../../utils/publications";

import {
  optionEmoji,
  profileLabel,
  publishedAt,
  safePhoto,
  sexArtwork,
} from "../../utils/profile";

import questionsData from "../../schema/questions.json";

// ==================================================
// CONTRACT COMPATIBILITY
// ==================================================

const legacyChoiceBankAbi = parseAbi([
  "function choiceBankPage(uint8 group, uint16 field, uint16 option, uint256 offset, uint256 limit) view returns (bytes32[] result, bool more)",
]);

// ==================================================
// TYPES
// ==================================================

type Client = Awaited<ReturnType<typeof publicClientFor>>;

type Hex = `0x${string}`;

type Card = {
  index: bigint;

  contact: string;
  photoUrl: string;

  author: string;
  createdAt: bigint;

  geohash: string;
  hometown: string;

  genome: Selections;
  attributes: Selections;

  rawGenome?: Hex;
  rawAttributes?: Hex;

  example?: boolean;
  error?: string;
};

type RawProfile = DiscoveryProfile;

type Session = GenomeDiscoverySession<RawProfile>;

// ==================================================
// CONFIGURATION
// ==================================================

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE = 350;

const LEGACY_BATCH_SIZE = 25;

// ==================================================
// PUBLICATION STATE
// ==================================================

const selected = computed(() =>
  publications.value.find(
    (item) => publicationKey(item) === selectedPublication.value,
  ),
);

const schema = ref<PublicationSchema | null>(null);

const displaySchema = computed(() => schema.value ?? DEFAULT_SCHEMA);

const totalProfiles = ref(0n);

let activeClient: Client | null = null;

// ==================================================
// DISCOVERY STATE
// ==================================================

const cards = ref<Card[]>([]);

const loading = ref(false);
const searchingBanks = ref(false);

const searchComplete = ref(true);

const error = ref("");

const currentPage = ref(1);

let discoverySession: Session | null = null;

let legacyOffset = 0n;

const searchProgress = ref<DiscoveryProgress>({
  phase: "genomes",
  scannedPages: 0,
  discoveredProfiles: 0,
  discoveredBanks: 0,
  examinedProfiles: 0,
});

// ==================================================
// PROFILE CACHE
// ==================================================

const profileCache = new Map<string, Card>();

// ==================================================
// REQUEST MANAGEMENT
// ==================================================

let generation = 0;

let searchTimer: ReturnType<typeof setTimeout> | undefined;

let applyingSchema = false;

function invalidateRequests(): number {
  generation++;

  if (searchTimer !== undefined) {
    clearTimeout(searchTimer);
    searchTimer = undefined;
  }

  return generation;
}

function isCurrent(request: number): boolean {
  return request === generation;
}

// ==================================================
// AGE CONFIRMATION
// ==================================================

const ageStorageKey = "aveyrin.discovery.ageConfirmed";

const ageReady = ref(false);
const ageConfirmed = ref(false);
const ageDeclined = ref(false);

const ageStorageError = ref("");

function confirmAge() {
  try {
    localStorage.setItem(ageStorageKey, "yes");

    ageStorageError.value = "";
  } catch (cause) {
    ageStorageError.value = `Unable to remember your age confirmation: ${
      cause instanceof Error ? cause.message : String(cause)
    }. You will need to confirm again next time.`;
  }

  ageConfirmed.value = true;
}

// ==================================================
// FILTER STATE
// ==================================================

const query = ref("");
const geohashFilter = ref("");

const genomeFilters = ref<Selections>({});
const attributeFilters = ref<Selections>({});

const showMap = ref(false);

const filterNotice = ref("");

const hasIndexedFilters = computed(
  () =>
    Boolean(geohashFilter.value.trim()) ||
    Object.values(genomeFilters.value).some((values) => values.length > 0) ||
    Object.values(attributeFilters.value).some((values) => values.length > 0),
);

const hasFilters = computed(
  () => Boolean(query.value.trim()) || hasIndexedFilters.value,
);

// ==================================================
// EXAMPLE PROFILES
// ==================================================

const examples: Card[] = [
  {
    index: 0n,

    contact: "Signal: river_example.42",

    photoUrl:
      "https://images.pexels.com/photos/19927175/pexels-photo-19927175.jpeg",

    author: "Example wallet",

    createdAt: 1735689600n,

    geohash: "dpz",
    hometown: "9q8",

    genome: {
      type: ["Artist"],
      age: ["24 - 30"],
      quorum: ["Solo"],
      quroumDynamic: ["M"],
    },

    attributes: {
      pronouns: ["They/them"],
      onlineBoundaries: ["Respect for Privacy"],
      weight: ["135"],
      lovable: ["Physical", "Presence"],
      everydayRhythm: ["Slow Mornings", "Late Nights"],
    },

    example: true,
  },

  {
    index: 1n,

    contact: "Signal: jules_example.32",

    photoUrl:
      "https://images.pexels.com/photos/37876894/pexels-photo-37876894.jpeg",

    author: "Example wallet",

    createdAt: 1735776000n,

    geohash: "9q8",
    hometown: "",

    genome: {
      type: ["Social"],
      age: ["31 - 37"],
      religion: ["Atheist"],
    },

    attributes: {
      pronouns: ["She/her"],
    },

    example: true,
  },

  {
    index: 2n,

    contact: "Signal: alex_example.13",

    photoUrl: "",

    author: "Example wallet",

    createdAt: 1735862400n,

    geohash: "gcp",
    hometown: "",

    genome: {
      type: ["Creators"],
      age: ["38 - 44"],
    },

    attributes: {
      pronouns: ["He/him"],
      dietary: ["Vegetarian"],
    },

    example: true,
  },
];

// ==================================================
// FILTER MATCHING
// ==================================================

function matchesCard(card: Card): boolean {
  const term = query.value.trim().toLowerCase();

  const location = geohashFilter.value.trim().toLowerCase();

  if (location && card.geohash.toLowerCase() !== location) {
    return false;
  }

  if (
    !matchesProfileSelections(card, {
      genome: genomeFilters.value,
      attributes: attributeFilters.value,
    })
  ) {
    return false;
  }

  if (!term) {
    return true;
  }

  const searchable = [
    card.contact,
    card.geohash,
    card.hometown,

    ...Object.values(card.genome).flat(),
    ...Object.values(card.attributes).flat(),
  ];

  return searchable.some((value) => value.toLowerCase().includes(term));
}

// ==================================================
// PAGINATION STATE
// ==================================================

const pageCount = computed(() =>
  Math.max(1, Math.ceil(cards.value.length / PAGE_SIZE)),
);

const showExamples = computed(
  () =>
    ageConfirmed.value &&
    !loading.value &&
    !error.value &&
    searchComplete.value &&
    !hasFilters.value &&
    cards.value.length === 0,
);

const visibleCards = computed(() => {
  if (showExamples.value) {
    return examples;
  }

  const start = (currentPage.value - 1) * PAGE_SIZE;

  return cards.value.slice(start, start + PAGE_SIZE);
});

const canGoNext = computed(
  () =>
    cards.value.length > currentPage.value * PAGE_SIZE || !searchComplete.value,
);

// ==================================================
// SCHEMA MANAGEMENT
// ==================================================

function applySchema(next: PublicationSchema) {
  applyingSchema = true;

  const genome = reconcileSelections(genomeFilters.value, next.genome);

  const attributes = reconcileSelections(
    attributeFilters.value,
    next.attributes,
  );

  const removedGeohash = !next.geohash && Boolean(geohashFilter.value);

  genomeFilters.value = genome.selections;

  attributeFilters.value = attributes.selections;

  if (removedGeohash) {
    geohashFilter.value = "";
  }

  if (genome.removed || attributes.removed || removedGeohash) {
    filterNotice.value =
      "Some filters are not available in this publication and were removed.";
  }

  void nextTick(() => {
    applyingSchema = false;
  });
}

// ==================================================
// CONTRACT READER
// ==================================================

function createGenomeReader(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
): GenomeBankReader {
  const address = publication.address;

  return {
    choiceBanks: (group, field, option, offset) => {
      if (activeSchema.discoveryIndex === "genome-banks-v1") {
        return client.readContract({
          address,
          abi: legacyChoiceBankAbi,
          functionName: "choiceBankPage",
          args: [group, field, option, offset, 100n],
        });
      }

      return client.readContract({
        address,
        abi: genomePublicationAbi,
        functionName: "choiceBankPage",
        args: [group, field, option, offset, 100n],
      });
    },

    locationBanks: (location, offset) =>
      client.readContract({
        address,
        abi: genomePublicationAbi,
        functionName: "locationBankPage",
        args: [location, offset, 100n],
      }),

    bankProfiles: (genome, offset) =>
      client.readContract({
        address,
        abi: genomePublicationAbi,
        functionName: "bankProfilePage",
        args: [genome, offset, 100n],
      }),

    attributeProfiles: (field, option, location, offset) =>
      client.readContract({
        address,
        abi: genomePublicationAbi,
        functionName: "attributeProfilePage",
        args: [field, option, location, offset, 100n],
      }),

    allBanks: (offset) =>
      client.readContract({
        address,
        abi: genomePublicationAbi,
        functionName: "bankPage",
        args: [offset, 100n],
      }),
  };
}

// ==================================================
// PROFILE RETRIEVAL
// ==================================================

async function readProfile(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  index: bigint,
  request: number,
): Promise<RawProfile> {
  const key = index.toString();

  const cached = profileCache.get(key);

  if (cached?.rawGenome && cached.rawAttributes) {
    return {
      index,
      genome: cached.rawGenome,
      attributes: cached.rawAttributes,
    };
  }

  const profile = await client.readContract({
    address: publication.address,
    abi: publicationAbi,
    functionName: "getProfile",
    args: [index],
  });

  const raw: RawProfile = {
    index,
    genome: profile.genome,
    attributes: profile.attributes,
  };

  const card: Card = {
    index,

    contact: profile.contact,
    photoUrl: profile.photoUrl,

    author: profile.author,
    createdAt: profile.createdAt,

    rawGenome: profile.genome,
    rawAttributes: profile.attributes,

    ...decodeProfileSelections(
      activeSchema,
      profile.genome,
      profile.attributes,
    ),
  };

  if (isCurrent(request)) {
    profileCache.set(key, card);
  }

  return raw;
}

// ==================================================
// READ AND DECODE CARD
// ==================================================

async function getCard(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  index: bigint,
  request: number,
): Promise<Card | null> {
  const key = index.toString();

  const cached = profileCache.get(key);

  if (cached) {
    return cached;
  }

  await readProfile(client, publication, activeSchema, index, request);

  if (!isCurrent(request)) {
    return null;
  }

  return profileCache.get(key) ?? null;
}

// ==================================================
// CREATE DISCOVERY SESSION
// ==================================================

function createDiscoverySession(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  request: number,
): Session {
  const reader = createGenomeReader(client, publication, activeSchema);

  return new GenomeDiscoverySession<RawProfile>({
    reader,

    schema: activeSchema,

    filters: {
      genome: Object.fromEntries(
        Object.entries(genomeFilters.value).map(([key, values]) => [
          key,
          [...values],
        ]),
      ),

      attributes: Object.fromEntries(
        Object.entries(attributeFilters.value).map(([key, values]) => [
          key,
          [...values],
        ]),
      ),
    },

    geohash: geohashFilter.value,

    current: () => isCurrent(request),

    readProfile: (index) =>
      readProfile(client, publication, activeSchema, index, request),

    onProgress: (progress) => {
      if (!isCurrent(request)) {
        return;
      }

      searchProgress.value = progress;

      searchingBanks.value = progress.phase === "genomes";
    },
  });
}

// ==================================================
// RESET SEARCH
// ==================================================

function resetSearchState() {
  discoverySession = null;

  legacyOffset = 0n;

  cards.value = [];

  currentPage.value = 1;

  searchComplete.value = false;

  searchingBanks.value = false;

  error.value = "";

  searchProgress.value = {
    phase: "genomes",
    scannedPages: 0,
    discoveredProfiles: 0,
    discoveredBanks: 0,
    examinedProfiles: 0,
  };
}

// ==================================================
// LEGACY DISCOVERY
// ==================================================

async function loadLegacyBatch(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  request: number,
): Promise<Card[]> {
  const result: Card[] = [];

  const remaining = totalProfiles.value - legacyOffset;

  if (remaining <= 0n) {
    searchComplete.value = true;
    return result;
  }

  const count =
    remaining < BigInt(LEGACY_BATCH_SIZE)
      ? remaining
      : BigInt(LEGACY_BATCH_SIZE);

  for (let i = 0n; i < count; i++) {
    if (!isCurrent(request)) {
      return [];
    }

    const index = totalProfiles.value - legacyOffset - i - 1n;

    const card = await getCard(
      client,
      publication,
      activeSchema,
      index,
      request,
    );

    if (!isCurrent(request)) {
      return [];
    }

    if (card && matchesCard(card)) {
      result.push(card);
    }
  }

  if (!isCurrent(request)) {
    return [];
  }

  legacyOffset += count;

  if (legacyOffset >= totalProfiles.value) {
    searchComplete.value = true;
  }

  return result;
}

// ==================================================
// INDEXED DISCOVERY
// ==================================================

async function loadIndexedBatch(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  request: number,
): Promise<Card[]> {
  const session = discoverySession;

  if (!session) {
    return [];
  }

  const rawProfiles = await session.next(PAGE_SIZE);

  if (!isCurrent(request)) {
    return [];
  }

  const result: Card[] = [];

  for (const raw of rawProfiles) {
    const card = await getCard(
      client,
      publication,
      activeSchema,
      raw.index,
      request,
    );

    if (!isCurrent(request)) {
      return [];
    }

    if (card && matchesCard(card)) {
      result.push(card);
    }
  }

  searchComplete.value = !session.hasMore;

  return result;
}

async function loadNewestBatch(
  client: Client,
  publication: Publication,
  activeSchema: PublicationSchema,
  request: number,
): Promise<Card[]> {
  const result: Card[] = [];

  while (
    isCurrent(request) &&
    legacyOffset < totalProfiles.value &&
    result.length < PAGE_SIZE
  ) {
    const index = totalProfiles.value - legacyOffset - 1n;

    legacyOffset++;

    const card = await getCard(
      client,
      publication,
      activeSchema,
      index,
      request,
    );

    if (!isCurrent(request)) return [];

    if (card && matchesCard(card)) {
      result.push(card);
    }
  }

  if (legacyOffset >= totalProfiles.value) {
    searchComplete.value = true;
  }

  return result;
}

// ==================================================
// LOAD NEXT BATCH
// ==================================================

async function loadNextBatch(request: number): Promise<Card[]> {
  if (!isCurrent(request)) {
    return [];
  }

  const publication = selected.value;
  const activeSchema = schema.value;
  const client = activeClient;

  if (!publication || !activeSchema || !client) {
    return [];
  }

  return loadNewestBatch(client, publication, activeSchema, request);
}

// ==================================================
// ENSURE PAGE
// ==================================================

async function ensurePage(page: number, request: number): Promise<void> {
  if (!isCurrent(request)) {
    return;
  }

  const required = page * PAGE_SIZE;

  loading.value = true;

  try {
    while (
      isCurrent(request) &&
      !searchComplete.value &&
      cards.value.length < required
    ) {
      const batch = await loadNextBatch(request);

      if (!isCurrent(request)) {
        return;
      }

      cards.value.push(...batch);
    }
  } catch (cause) {
    if (isCurrent(request)) {
      error.value = `Unable to load profiles: ${
        cause instanceof Error ? cause.message : String(cause)
      }`;
    }
  } finally {
    if (isCurrent(request)) {
      loading.value = false;
      searchingBanks.value = false;
    }
  }
}

// ==================================================
// EXECUTE SEARCH
// ==================================================

async function executeSearch(): Promise<void> {
  const publication = selected.value;
  const activeSchema = schema.value;
  const client = activeClient;

  if (!publication || !activeSchema || !client || !ageConfirmed.value) {
    return;
  }

  const request = invalidateRequests();

  resetSearchState();

  loading.value = true;

  try {
    if (activeSchema.discoveryIndex) {
      discoverySession = createDiscoverySession(
        client,
        publication,
        activeSchema,
        request,
      );
    }

    await ensurePage(1, request);
  } catch (cause) {
    if (isCurrent(request)) {
      error.value = `Unable to search profiles: ${
        cause instanceof Error ? cause.message : String(cause)
      }`;
    }
  } finally {
    if (isCurrent(request)) {
      loading.value = false;
      searchingBanks.value = false;
    }
  }
}

// ==================================================
// DEBOUNCED SEARCH
// ==================================================

function scheduleSearch() {
  if (applyingSchema) {
    return;
  }

  invalidateRequests();

  loading.value = true;

  searchTimer = setTimeout(() => {
    searchTimer = undefined;

    void executeSearch();
  }, SEARCH_DEBOUNCE);
}

// ==================================================
// PUBLICATION LOADING
// ==================================================

async function loadSelected(publication: Publication | undefined) {
  const request = invalidateRequests();

  closeProfile();

  schema.value = null;

  activeClient = null;
  discoverySession = null;

  cards.value = [];

  profileCache.clear();

  legacyOffset = 0n;

  totalProfiles.value = 0n;

  currentPage.value = 1;

  searchComplete.value = true;

  error.value = "";
  filterNotice.value = "";

  if (!publication || !ageConfirmed.value) {
    loading.value = false;
    return;
  }

  loading.value = true;

  try {
    const loaded = await loadPublication(publication);

    if (!isCurrent(request)) {
      return;
    }

    const client = await publicClientFor({
      ...publication,
      name: publication.networkName,
    });

    if (!isCurrent(request)) {
      return;
    }

    const count = await client.readContract({
      address: publication.address,
      abi: publicationAbi,
      functionName: "profileCount",
    });

    if (!isCurrent(request)) {
      return;
    }

    applySchema(loaded.schema);

    schema.value = loaded.schema;

    activeClient = client;

    totalProfiles.value = count;

    if (count === 0n) {
      searchComplete.value = true;
      return;
    }

    /*
     * executeSearch creates its own request
     * generation. Do not use the old request
     * identifier after this handoff.
     */
    await executeSearch();
  } catch (cause) {
    if (isCurrent(request)) {
      error.value = `Unable to load publication: ${
        cause instanceof Error ? cause.message : String(cause)
      }`;
    }
  } finally {
    if (isCurrent(request) && countIsEmpty()) {
      loading.value = false;
    }
  }
}

function countIsEmpty(): boolean {
  return totalProfiles.value === 0n;
}

// ==================================================
// PAGINATION
// ==================================================

async function nextPage() {
  if (loading.value || error.value) {
    return;
  }

  const next = currentPage.value + 1;

  const start = (next - 1) * PAGE_SIZE;

  if (cards.value.length <= start && searchComplete.value) {
    return;
  }

  const request = generation;

  if (cards.value.length <= start && !searchComplete.value) {
    await ensurePage(next, request);
  }

  if (isCurrent(request) && cards.value.length > start) {
    currentPage.value = next;
  }
}

function previousPage() {
  currentPage.value = Math.max(1, currentPage.value - 1);
}

// ==================================================
// FILTER ACTIONS
// ==================================================

function clearFilters() {
  query.value = "";
  geohashFilter.value = "";

  genomeFilters.value = {};
  attributeFilters.value = {};

  filterNotice.value = "";
}

async function retry() {
  if (!selected.value || loading.value) {
    return;
  }

  if (!schema.value || !activeClient) {
    await loadSelected(selected.value);

    return;
  }

  await executeSearch();
}

// ==================================================
// PROFILE DIALOG
// ==================================================

const profileDialog = ref<HTMLDialogElement | null>(null);

const activeCard = ref<Card | null>(null);

const detailMapVisible = ref(false);

const suggestedQuestions = ref<string[]>([]);

function pickRandomQuestions(count = 3): string[] {
  const questions = questionsData.categories.flatMap((category) =>
    category.questions.map((question) => question.text),
  );

  const shuffled = [...questions];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.max(0, count));
}

async function openProfile(card: Card) {
  activeCard.value = card;

  suggestedQuestions.value = pickRandomQuestions(questionsData.displayCount);

  await nextTick();

  if (activeCard.value && profileDialog.value && !profileDialog.value.open) {
    profileDialog.value.showModal();

    detailMapVisible.value = true;
  }
}

function closeProfile() {
  if (profileDialog.value?.open) {
    profileDialog.value.close();
  }

  detailMapVisible.value = false;
  activeCard.value = null;
}

function handleProfileClosed() {
  detailMapVisible.value = false;
  activeCard.value = null;
}

// ==================================================
// MOBILE FILTERS
// ==================================================

const filterPanel = ref<HTMLElement | null>(null);

const mobileFiltersOpen = ref(false);

const isMobile = ref(false);

let mobileMedia: MediaQueryList | undefined;

function updateMobileLayout(event: MediaQueryList | MediaQueryListEvent) {
  if (!event.matches && filterPanel.value instanceof HTMLDialogElement) {
    if (filterPanel.value.open) {
      filterPanel.value.close();
    }

    mobileFiltersOpen.value = false;
  }

  isMobile.value = event.matches;
}

async function openMobileFilters() {
  await nextTick();

  if (
    filterPanel.value instanceof HTMLDialogElement &&
    !filterPanel.value.open
  ) {
    filterPanel.value.showModal();

    mobileFiltersOpen.value = true;
  }
}

function closeMobileFilters() {
  if (
    filterPanel.value instanceof HTMLDialogElement &&
    filterPanel.value.open
  ) {
    filterPanel.value.close();
  }
}

function handleMobileFiltersClosed() {
  mobileFiltersOpen.value =
    filterPanel.value instanceof HTMLDialogElement && filterPanel.value.open;
}

// ==================================================
// WATCHERS
// ==================================================

watch(
  [selected, ageConfirmed],
  ([publication, confirmed]) => {
    void loadSelected(confirmed ? publication : undefined);
  },
  {
    immediate: true,
  },
);

watch(
  () =>
    JSON.stringify([
      query.value,
      geohashFilter.value,
      genomeFilters.value,
      attributeFilters.value,
    ]),
  () => {
    if (
      !selected.value ||
      !schema.value ||
      !ageConfirmed.value ||
      applyingSchema
    ) {
      return;
    }

    scheduleSearch();
  },
);

// ==================================================
// LIFECYCLE
// ==================================================

onMounted(() => {
  mobileMedia = window.matchMedia("(max-width: 767px)");

  updateMobileLayout(mobileMedia);

  mobileMedia.addEventListener("change", updateMobileLayout);

  try {
    ageConfirmed.value = localStorage.getItem(ageStorageKey) === "yes";
  } catch (cause) {
    ageStorageError.value = `Unable to remember your age confirmation: ${
      cause instanceof Error ? cause.message : String(cause)
    }`;
  } finally {
    ageReady.value = true;
  }
});

onBeforeUnmount(() => {
  invalidateRequests();

  mobileMedia?.removeEventListener("change", updateMobileLayout);
});
</script>

<template>
  <Header />

  <!-- AGE CHECK -->

  <main v-if="!ageReady" class="app-shell app-page">
    <p role="status">Checking your preference...</p>
  </main>

  <!-- AGE GATE -->

  <main v-else-if="!ageConfirmed" class="app-shell app-page">
    <section class="app-card app-stack age-gate" aria-labelledby="age-title">
      <p class="app-eyebrow">Before you explore</p>

      <h1 id="age-title" class="app-title">Are you 18 or older?</h1>

      <p>
        Discovery is intended for adults. Please confirm your age to continue.
      </p>

      <p v-if="ageStorageError" role="alert" class="app-error">
        {{ ageStorageError }}
      </p>

      <template v-if="!ageDeclined">
        <button type="button" class="app-button mr-8" @click="confirmAge">
          Yes, I am 18 or older
        </button>

        <button
          type="button"
          class="app-button app-button-secondary"
          @click="ageDeclined = true"
        >
          No, I am under 18
        </button>
      </template>

      <template v-else>
        <p role="status" class="app-notice">
          Discovery is only available to adults.
        </p>

        <router-link class="app-button app-button-secondary" to="/">
          Leave Discovery
        </router-link>
      </template>

      <p class="app-muted">
        <span>
          By using this site & service, you agree to the
          <a
            href="https://aveyrin.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Terms of Service</a
          >
          &
          <a
            href="https://aveyrin.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Privacy Policy</a
          >
          &
          <a
            href="https://aveyrin.com/constitution"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >The Constitution of Aveyrin</a
          >.
        </span>
      </p>
    </section>
  </main>

  <!-- DISCOVERY -->

  <main v-else class="app-shell app-page discovery-page">
    <div class="app-hero">
      <p class="app-eyebrow">Find your people</p>

      <h1 class="app-title">Discover connections.</h1>

      <p class="app-intro">
        Explore public profiles, discover shared interests, and find people
        worth knowing.
      </p>

      <p class="!text-[12px]">
        <span>
          By using this site & service, you agree to the
          <a
            href="https://aveyrin.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Terms of Service</a
          >
          ,
          <a
            href="https://aveyrin.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >Privacy Policy</a
          >
          , &
          <a
            href="https://aveyrin.com/constitution"
            target="_blank"
            rel="noopener noreferrer"
            class="text-red-900 underline hover:text-red-950"
            @click.stop
            >The Constitution of Aveyrin</a
          >.
        </span>
      </p>
    </div>

    <div class="app-stack">
      <!-- PUBLICATION -->

      <PublicationSelect compact :route="$route" :router="$router" />

      <p class="app-muted">
        Profiles are public and unverified. Photo hosts may see your IP address.
      </p>

      <!-- LEGACY NOTICE -->

      <p v-if="schema && !schema.discoveryIndex" class="app-notice">
        This publication does not support indexed discovery. Profiles will be
        examined incrementally when searching.
      </p>

      <!-- ERRORS -->

      <div v-if="error" role="alert" class="app-error">
        <p>{{ error }}</p>

        <button
          v-if="selected"
          type="button"
          class="app-link mt-2"
          @click="retry"
        >
          Try again
        </button>
      </div>

      <p v-if="filterNotice" role="status" class="app-notice">
        {{ filterNotice }}
      </p>

      <!-- TEXT SEARCH -->

      <label class="app-field">
        Search profiles

        <input
          v-model="query"
          class="app-input"
          placeholder="Search a username, location, or answer"
        />
      </label>

      <!-- SEARCH PROGRESS -->

      <div
        v-if="searchingBanks"
        class="app-card app-stack"
        role="status"
        aria-live="polite"
      >
        <p class="app-heading">Searching profiles</p>

        <p class="app-muted">
          {{
            searchProgress.phase === "genomes"
              ? "Finding matching genomes..."
              : searchProgress.phase === "profiles"
                ? "Checking matching profiles..."
                : "Preparing results..."
          }}
        </p>

        <p class="app-muted">
          {{ searchProgress.scannedPages }}
          index pages processed.
        </p>

        <p class="app-muted">
          {{ searchProgress.discoveredBanks }}
          genome banks discovered.
        </p>

        <p class="app-muted">
          {{ searchProgress.examinedProfiles }}
          profiles examined.
        </p>
      </div>

      <p v-else-if="loading" role="status" class="app-muted">
        Loading profiles...
      </p>

      <!-- MOBILE FILTER BUTTON -->

      <button
        v-if="isMobile"
        type="button"
        class="app-button app-button-secondary"
        aria-haspopup="dialog"
        aria-controls="discovery-filters"
        :aria-expanded="mobileFiltersOpen"
        @click="openMobileFilters"
      >
        Profile filters
      </button>

      <!-- MAIN LAYOUT -->

      <div
        class="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
      >
        <!-- FILTER PANEL -->

        <component
          :is="isMobile ? 'dialog' : 'aside'"
          id="discovery-filters"
          ref="filterPanel"
          class="app-card filter-panel order-2 space-y-4 md:order-1"
          :aria-labelledby="isMobile ? 'discovery-filters-title' : undefined"
          @close="handleMobileFiltersClosed"
          @keydown.esc.stop.prevent="closeMobileFilters"
        >
          <div
            class="filter-panel-header flex flex-wrap items-center justify-between gap-2"
          >
            <h2 id="discovery-filters-title" class="app-heading">
              Profile filters
            </h2>

            <button type="button" class="app-link" @click="clearFilters">
              Clear filters
            </button>

            <button
              v-if="isMobile"
              type="button"
              class="app-button app-button-secondary"
              autofocus
              @click="closeMobileFilters"
            >
              Close filters
            </button>
          </div>

          <p class="app-muted">
            Select multiple choices within a category to match any of them.
            Different categories must all match.
          </p>

          <p v-if="displaySchema.discoveryIndex" class="app-muted">
            Genome and location filters use the publication's on-chain indexes.
            Attribute selections are checked against candidate profiles.
          </p>

          <!-- LOCATION -->

          <div v-if="displaySchema.geohash" class="space-y-3">
            <label class="app-field">
              Location Geohash

              <input
                v-model="geohashFilter"
                maxlength="3"
                class="app-input"
                placeholder="Three-character geohash"
              />
            </label>

            <button
              type="button"
              class="app-button app-button-secondary"
              :aria-expanded="showMap"
              @click="showMap = !showMap"
            >
              {{ showMap ? "Close map" : "Choose location on map" }}
            </button>

            <GeoPicker
              v-if="showMap"
              :geohash="geohashFilter"
              @update:geohash="geohashFilter = $event"
            />
          </div>

          <!-- GENOME FILTERS -->

          <details open>
            <summary class="cursor-pointer font-bold">About people</summary>

            <div class="mt-3">
              <SchemaFields
                v-model="genomeFilters"
                :categories="displaySchema.genome"
                group="genome"
                empty-label="Any"
              />
            </div>
          </details>

          <!-- ATTRIBUTE FILTERS -->

          <details open>
            <summary class="cursor-pointer font-bold">
              More about people
            </summary>

            <div class="mt-3">
              <SchemaFields
                v-model="attributeFilters"
                :categories="displaySchema.attributes"
                group="attributes"
                empty-label="Any"
              />
            </div>
          </details>
        </component>

        <!-- RESULTS -->

        <div class="order-1 space-y-4 md:order-2">
          <p v-if="!selected" class="app-muted">
            Choose a Publication above to see its profiles.
          </p>

          <!-- EMPTY PUBLICATION -->

          <p
            v-else-if="schema && !loading && !error && totalProfiles === 0n"
            class="app-muted"
          >
            No profiles yet.

            <router-link class="app-link" to="/"> Create a profile </router-link
            >.
          </p>

          <!-- NO MATCHES -->

          <p
            v-if="
              hasFilters &&
              searchComplete &&
              !loading &&
              !error &&
              cards.length === 0
            "
            class="app-card app-muted"
          >
            No profiles match these filters. Try changing or clearing them.
          </p>

          <!-- EXAMPLES -->

          <p v-if="showExamples" class="app-muted">
            Example profiles only. These people and details are fictional.
          </p>

          <!-- RESULT COUNT -->

          <p
            v-else-if="schema && !error && totalProfiles > 0n"
            class="app-muted"
            role="status"
          >
            {{ cards.length }}
            matching
            {{ cards.length === 1 ? "profile" : "profiles" }}
            loaded.

            <span v-if="!searchComplete"> More results may be available. </span>
          </p>

          <!-- PROFILE GRID -->

          <div class="profile-grid">
            <ProfileCard
              v-for="card in visibleCards"
              :key="`${card.example ? 'example' : 'profile'}-${card.index}`"
              :card="card"
              :schema="displaySchema"
              @open="openProfile(card)"
            />
          </div>

          <!-- PAGINATION -->

          <nav
            v-if="
              !showExamples &&
              !error &&
              schema &&
              totalProfiles > 0n &&
              (currentPage > 1 || canGoNext)
            "
            aria-label="Profile pages"
            class="flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              class="app-button app-button-secondary"
              :disabled="currentPage === 1 || loading"
              @click="previousPage"
            >
              Previous
            </button>

            <span role="status">
              Page {{ currentPage }}

              <template v-if="searchComplete"> of {{ pageCount }} </template>
            </span>

            <button
              type="button"
              class="app-button app-button-secondary"
              :disabled="loading || !canGoNext"
              @click="nextPage"
            >
              Next
            </button>
          </nav>
        </div>
      </div>
    </div>
  </main>

  <!-- PROFILE DETAILS -->

  <dialog
    v-if="ageConfirmed"
    ref="profileDialog"
    class="profile-dialog"
    aria-labelledby="profile-dialog-title"
    @close="handleProfileClosed"
    @keydown.esc.stop.prevent="closeProfile"
  >
    <div v-if="activeCard" class="app-stack">
      <!-- PHOTO -->

      <img
        v-if="safePhoto(activeCard.photoUrl)"
        :src="safePhoto(activeCard.photoUrl)"
        alt="Profile photo"
        referrerpolicy="no-referrer"
        class="max-h-96 w-full object-contain"
      />

      <div v-else class="profile-placeholder" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none">
          <circle
            cx="32"
            cy="24"
            r="11"
            stroke="currentColor"
            stroke-width="2"
          />

          <path
            d="M12 56c2-12 10-18 20-18s18 6 20 18"
            stroke="currentColor"
            stroke-width="2"
          />
        </svg>
      </div>

      <p v-if="activeCard.error" class="app-error">
        {{ activeCard.error }}
      </p>

      <!-- HEADER -->

      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="app-eyebrow">
            {{ activeCard.example ? "Example profile" : "Public profile" }}
          </p>

          <h2 id="profile-dialog-title" class="app-heading break-words">
            {{ activeCard.contact }}
          </h2>
        </div>

        <button
          type="button"
          class="app-button app-button-secondary"
          @click="closeProfile"
        >
          Close
        </button>
      </div>

      <p v-if="activeCard.example" class="app-notice">
        This profile and its details are fictional. It is not published on a
        contract.
      </p>

      <!-- SUGGESTED QUESTIONS -->

      <section class="suggested-questions">
        <h3 class="app-heading">Suggested Questions</h3>

        <ul>
          <li v-for="(question, index) in suggestedQuestions" :key="index">
            {{ question }}
          </li>
        </ul>
      </section>

      <!-- PROFILE METADATA -->

      <dl class="profile-details">
        <div>
          <dt>Approximate Location Geohash</dt>

          <dd>
            {{ activeCard.geohash || "Not provided" }}
          </dd>
        </div>

        <div>
          <dt>Hometown Geohash</dt>

          <dd>
            {{ activeCard.hometown || "Not provided" }}
          </dd>
        </div>

        <div>
          <dt>Photo URL</dt>

          <dd>
            {{ activeCard.photoUrl || "Not provided" }}
          </dd>
        </div>

        <div>
          <dt>Author</dt>
          <dd>{{ activeCard.author }}</dd>
        </div>

        <div>
          <dt>Record</dt>
          <dd>{{ activeCard.index }}</dd>
        </div>

        <div>
          <dt>Published</dt>

          <dd>
            {{ publishedAt(activeCard.createdAt) }}
          </dd>
        </div>
      </dl>

      <!-- LOCATION MAP -->

      <section v-if="detailMapVisible && activeCard.geohash">
        <h3 class="app-heading">Approximate area</h3>

        <GeoPicker :geohash="activeCard.geohash" view-only class="mt-3" />
      </section>

      <!-- HOMETOWN MAP -->

      <section v-if="detailMapVisible && activeCard.hometown">
        <h3 class="app-heading">Approximate hometown area</h3>

        <GeoPicker :geohash="activeCard.hometown" view-only class="mt-3" />
      </section>

      <!-- PROFILE ANSWERS -->

      <section
        v-for="(group, index) in [activeCard.genome, activeCard.attributes]"
        :key="index"
      >
        <h3 class="app-heading">
          {{ index === 0 ? "About this person" : "More about this person" }}
        </h3>

        <dl
          v-if="Object.values(group).some((values) => values.length)"
          class="profile-details"
        >
          <template v-for="(values, key) in group" :key="key">
            <div v-if="values.length">
              <dt class="capitalize">
                {{ profileLabel(String(key)) }}
              </dt>

              <dd>
                <template v-for="(value, valueIndex) in values" :key="value">
                  <span v-if="valueIndex"> , </span>

                  <img
                    v-if="sexArtwork(index, String(key), value)"
                    :src="sexArtwork(index, String(key), value)"
                    :alt="value"
                    class="profile-sex-art"
                  />

                  <template v-else>
                    <OpenMojiIcon
                      v-if="
                        optionEmoji(displaySchema, index, String(key), value)
                      "
                      :code="
                        optionEmoji(displaySchema, index, String(key), value)
                      "
                      class="profile-emoji"
                    />

                    {{ value }}
                  </template>
                </template>
              </dd>
            </div>
          </template>
        </dl>

        <p v-else class="app-muted">
          {{
            activeCard.error
              ? "Answers may be unavailable because some data could not be decoded."
              : "No answers provided."
          }}
        </p>
      </section>

      <!-- RAW CONTRACT DATA -->

      <details v-if="!activeCard.example">
        <summary class="cursor-pointer font-bold">
          Encoded contract data
        </summary>

        <dl class="profile-details">
          <div>
            <dt>Genome</dt>

            <dd>
              {{ activeCard.rawGenome }}
            </dd>
          </div>

          <div>
            <dt>Attributes</dt>

            <dd>
              {{ activeCard.rawAttributes }}
            </dd>
          </div>
        </dl>
      </details>
    </div>
  </dialog>
</template>

<style scoped>
.age-gate {
  max-width: 34rem;
  margin: 3rem auto;
}

.discovery-page {
  padding-top: 1.5rem;
}

.discovery-page .app-hero {
  margin-bottom: 1rem;
}

.discovery-page .app-title {
  font-size: clamp(1.8rem, 4vw, 2.5rem);
  margin-block: 0.25rem 0.4rem;
}

.discovery-page .app-stack > * + * {
  margin-top: 0.8rem;
}

/* MOBILE FILTER PANEL */

@media (max-width: 767px) {
  .filter-panel {
    position: fixed;
    inset: 0;

    width: 100%;
    max-width: none;

    height: 100%;
    max-height: 100dvh;

    margin: 0;

    overflow-y: auto;
    overscroll-behavior: contain;

    border-radius: 0;
    color: #fff;
  }

  .filter-panel::backdrop {
    background: rgb(0 0 0 / 80%);
  }

  .filter-panel-header {
    position: sticky;
    top: -1rem;
    z-index: 1;

    padding-block: 1rem;

    background: #0c0c0c;
  }
}

/* PROFILE GRID */

.profile-grid {
  display: grid;

  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));

  gap: 1rem;
}

/* PROFILE PLACEHOLDER */

.profile-placeholder {
  display: grid;
  place-items: center;

  height: 190px;

  color: #777;

  background: linear-gradient(145deg, #211616, #111);
}

.profile-placeholder svg {
  width: 70px;
  height: 70px;
}

/* PROFILE DIALOG */

.profile-dialog {
  width: min(100% - 2rem, 42rem);

  max-height: min(90vh, 60rem);

  margin: auto;

  overflow-y: auto;

  border: 1px solid #725151;
  border-radius: 1rem;

  background: #111;
  color: #fff;

  padding: 1.25rem;
}

.profile-dialog::backdrop {
  background: rgb(0 0 0 / 80%);
}

/* PROFILE DETAILS */

.profile-details {
  display: grid;
  gap: 0.75rem;

  margin-top: 0.75rem;
}

.profile-details dt {
  color: #c9c9c9;
  font-size: 0.9rem;
}

.profile-details dd {
  overflow-wrap: anywhere;
}

/* PROFILE EMOJI */

.profile-emoji {
  display: inline-block;

  width: 1.4em;
  height: 1.4em;

  margin-right: 0.25em;

  vertical-align: middle;
}

.profile-sex-art {
  display: inline-block;

  width: 3rem;
  height: 3rem;

  object-fit: contain;
  vertical-align: middle;
}

.profile-emoji.emoji-error {
  width: auto;
  height: auto;
}

/* SUGGESTED QUESTIONS */

.suggested-questions {
  margin-top: 1rem;
}

.suggested-questions ul {
  display: grid;
  gap: 0.75rem;

  margin-top: 0.75rem;
}

.suggested-questions li {
  padding: 0.75rem 1rem;

  border-radius: 0.5rem;

  background: #211616;
  border: 1px solid #725151;

  font-size: 0.9rem;
}
</style>
