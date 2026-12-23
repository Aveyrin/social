<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  encodeFunctionData,
  formatEther,
  type Address,
  type Hash,
  type Hex,
} from "viem";
import Header from "./Header.vue";
import PublicationSelect from "./PublicationSelect.vue";
import SchemaFields from "./SchemaFields.vue";
import GeoPicker from "./GeoPicker.vue";
import ProfileCard from "./ProfileCard.vue";
import TransactionCost from "./TransactionCost.vue";
import {
  DEFAULT_SCHEMA,
  encodeFields,
  reconcileSelections,
  type PublicationSchema,
  type Selections,
} from "../../schema/publication";
import { publicationAbi } from "../../utils/publicationArtifact";
import { transactionFees } from "../../utils/transactionFees";
import {
  loadPublication,
  publicClientFor,
  publicationKey,
  publications,
  selectedPublication,
  transactionErrorMessage,
  walletClientFor,
} from "../../utils/publications";
import {
  CONTACT_PLATFORMS,
  contactValidationError,
  draftProfile,
  formatPublicContact,
  publishedProfileIndex,
  type ContactPlatform,
} from "../../utils/profile";

import { friendlyTransactionError } from "../../utils/friendlyError";

const selected = computed(() =>
  publications.value.find(
    (item) => publicationKey(item) === selectedPublication.value,
  ),
);
const schema = ref<PublicationSchema | null>(null);
const displaySchema = computed(() => schema.value ?? DEFAULT_SCHEMA);
const otherAttributeCategories = computed(() =>
  displaySchema.value.attributes.filter(
    (category) => category.key !== "photoLoc",
  ),
);
const fee = ref<bigint | null>(null);
const usdFeeCents = ref<bigint | null>(null);
const genome = ref<Selections>({});
const attributes = ref<Selections>({});
const geohash = ref("");
const hometown = ref("");
const mapResetKey = ref(0);
const contact = ref("");
const contactPlatform = ref<ContactPlatform>("Signal");
const publicContact = computed(() =>
  formatPublicContact(contactPlatform.value, contact.value),
);
const contactError = computed(() =>
  contactValidationError(contactPlatform.value, contact.value),
);
const photo = ref("");
const previewPhoto = ref("");
const mobilePreviewOpen = ref(false);
const consent = ref(false);
const consent2 = ref(false);
const busy = ref(false);
const error = ref("");
const status = ref("");
const schemaNotice = ref("");
const successDialog = ref<HTMLDialogElement | null>(null);
const publishedProfile = ref<{
  publication: Address;
  network: string;
  chainId: number;
  author: Address;
  transaction: Hash;
  index: bigint | null;
} | null>(null);
const preview = computed(() =>
  draftProfile(
    displaySchema.value,
    genome.value,
    attributes.value,
    geohash.value,
    publicContact.value,
    previewPhoto.value,
    hometown.value,
  ),
);
const previewSummary = computed(() =>
  [
    preview.value.contact || "Your public contact",
    ...Object.values(preview.value.genome).flat(),
    ...Object.values(preview.value.attributes).flat(),
  ]
    .slice(0, 3)
    .join(" · "),
);
const costNetwork = computed(() =>
  selected.value
    ? { ...selected.value, name: selected.value.networkName }
    : null,
);
const costTransaction = computed(() => {
  if (!selected.value || !schema.value || fee.value === null) return null;
  try {
    return {
      to: selected.value.address,
      data: encodeFunctionData({
        abi: publicationAbi,
        functionName: "publish",
        args: profileArguments(schema.value),
      }),
      value: fee.value,
    };
  } catch {
    return null;
  }
});
let loadId = 0;

watch(photo, (value, _oldValue, onCleanup) => {
  previewPhoto.value = "";
  if (!value.trim()) return;
  const timer = setTimeout(() => {
    previewPhoto.value = value;
  }, 600);
  onCleanup(() => clearTimeout(timer));
});

watch(
  [genome, attributes, geohash, hometown, contact, contactPlatform, photo],
  () => {
    consent.value = false;
  },
  { deep: true },
);

watch(
  selected,
  async (publication) => {
    const id = ++loadId;
    schema.value = null;
    fee.value = null;
    usdFeeCents.value = null;
    consent.value = false;
    error.value = "";
    status.value = "";
    schemaNotice.value = "";
    if (!publication) {
      applySchema(DEFAULT_SCHEMA);
      return;
    }
    try {
      const result = await loadPublication(publication);
      if (id !== loadId) return;
      applySchema(result.schema);
      schema.value = result.schema;
      const client = await publicClientFor({
        ...publication,
        name: publication.networkName,
      });
      const [currentFee, usdFee] = await Promise.all([
        client.readContract({
          address: publication.address,
          abi: publicationAbi,
          functionName: "publicationFee",
        }),
        client.readContract({
          address: publication.address,
          abi: publicationAbi,
          functionName: "usdFeeCents",
        }),
      ]);
      if (id === loadId) {
        fee.value = currentFee;
        usdFeeCents.value = usdFee;
      }
    } catch (e) {
      if (id === loadId)
        error.value = `Unable to load publication: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
  { immediate: true },
);

async function refreshFee() {
  const publication = selected.value;
  if (!publication) return;
  const id = loadId;
  try {
    const client = await publicClientFor({
      ...publication,
      name: publication.networkName,
    });
    const [currentFee, usdFee] = await Promise.all([
      client.readContract({
        address: publication.address,
        abi: publicationAbi,
        functionName: "publicationFee",
      }),
      client.readContract({
        address: publication.address,
        abi: publicationAbi,
        functionName: "usdFeeCents",
      }),
    ]);
    if (id !== loadId) return;
    fee.value = currentFee;
    usdFeeCents.value = usdFee;
    consent.value = false;
    error.value = "";
  } catch (e) {
    if (id !== loadId) return;
    fee.value = null;
    error.value = `Unable to refresh the publication fee: ${e instanceof Error ? e.message : String(e)}`;
  }
}

function applySchema(next: PublicationSchema) {
  const nextGenome = reconcileSelections(genome.value, next.genome);
  const nextAttributes = reconcileSelections(attributes.value, next.attributes);
  const removedGeohash = !next.geohash && !!geohash.value;
  const removedHometown = !next.hometown && !!hometown.value;
  genome.value = nextGenome.selections;
  attributes.value = nextAttributes.selections;
  if (removedGeohash) geohash.value = "";
  if (removedHometown) hometown.value = "";
  if (
    nextGenome.removed ||
    nextAttributes.removed ||
    removedGeohash ||
    removedHometown
  ) {
    schemaNotice.value =
      "Some selections are not available in this publication and were removed. Review your profile.";
  }
}

function profileArguments(
  activeSchema: PublicationSchema,
): [Hex, Hex, string, string] {
  const cleanContact = publicContact.value;
  if (contactError.value) throw new Error(contactError.value);
  let photoUrl = "";
  if (photo.value.trim()) {
    const url = new URL(photo.value.trim());
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error(
        "Photo URL must use HTTPS and must not contain credentials",
      );
    }
    photoUrl = url.href;
    if (new TextEncoder().encode(photoUrl).length > 2048)
      throw new Error("Photo URL is too long");
  }
  return [
    encodeFields(
      activeSchema.genome,
      genome.value,
      activeSchema.geohash ? geohash.value : undefined,
    ),
    encodeFields(
      activeSchema.attributes,
      attributes.value,
      activeSchema.hometown ? hometown.value : undefined,
    ),
    cleanContact,
    photoUrl,
  ];
}

async function publish() {
  if (
    !selected.value ||
    !schema.value ||
    fee.value === null ||
    !consent.value ||
    !consent2.value
  )
    return;
  const publication = selected.value;
  const activeSchema = schema.value;
  const expectedFee = fee.value;
  let submitted = false;
  try {
    busy.value = true;
    error.value = "";
    status.value = "";
    const args = profileArguments(activeSchema);
    const client = await publicClientFor({
      ...publication,
      name: publication.networkName,
    });
    const currentFee = await client.readContract({
      address: publication.address,
      abi: publicationAbi,
      functionName: "publicationFee",
    });
    if (currentFee !== expectedFee) {
      fee.value = currentFee;
      consent.value = false;
      throw new Error(
        "The USD-based fee changed with the exchange rate. Review the updated fee and consent again.",
      );
    }
    const fees = await transactionFees(client, {
      ...publication,
      name: publication.networkName,
    });
    const { wallet, account } = await walletClientFor({
      ...publication,
      name: publication.networkName,
    });
    if (
      !consent.value ||
      !consent2.value ||
      selectedPublication.value !== publicationKey(publication)
    ) {
      throw new Error(
        "Profile or publication changed; review and consent again",
      );
    }
    const hash = await wallet.writeContract({
      address: publication.address,
      abi: publicationAbi,
      functionName: "publish",
      args,
      account,
      value: currentFee,
      ...(fees
        ? {
            maxFeePerGas: fees.maxFeePerGas,
            maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
          }
        : {}),
    });
    submitted = true;
    status.value = `Transaction submitted to ${publication.address}: ${hash}. Waiting for confirmation.`;
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success")
      throw new Error(`Transaction reverted: ${hash}`);
    status.value = `Published successfully. Transaction: ${hash}`;
    consent.value = false;
    consent2.value = false;
    publishedProfile.value = {
      publication: publication.address,
      network: publication.networkName,
      chainId: publication.chainId,
      author: account,
      transaction: hash,
      index: publishedProfileIndex(receipt.logs, publication.address, account),
    };
    await nextTick();
    if (successDialog.value && !successDialog.value.open)
      successDialog.value.showModal();
  } catch (e) {
    error.value = submitted
      ? e instanceof Error
        ? e.message
        : String(e)
      : transactionErrorMessage(e, {
          ...publication,
          name: publication.networkName,
        });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Header />
  <main class="app-shell app-page">
    <div class="aveyrin-banner" aria-label="Aveyrin Social">
      <img
        class="aveyrin-banner-image"
        src="/images/pexels-kelly-28845652.jpg"
        alt=""
      />
      <div class="aveyrin-banner-content">
        <img src="/logo/simple%20logo.png" alt="" />
        <span class="qh1">Aveyrin Social</span>
      </div>
    </div>
    <div class="app-hero">
      <p class="app-eyebrow">A little more connection</p>
      <h1 class="app-title">Make a profile that feels like you.</h1>
      <p class="app-intro">
        Share what matters to you and discover others in a community you choose.
        Answer only what you feel comfortable sharing.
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
      <PublicationSelect :route="$route" :router="$router" />
      <p v-if="error" role="alert" class="app-error">{{ error }}</p>
      <p v-if="status" role="status" class="app-success">{{ status }}</p>
      <p v-if="!schema" role="status" class="app-notice">
        You're previewing the default questions. Choose a reachable publication
        above to see its questions and publish.
      </p>
      <p v-if="schemaNotice" role="status" class="app-notice">
        {{ schemaNotice }}
      </p>
      <div class="creation-layout">
        <div class="app-stack">
          <section class="app-card app-stack">
            <div>
              <p class="app-eyebrow">Your profile</p>
              <h2 class="app-heading">Start with the essentials</h2>
              <p class="app-muted">
                Choose a public way for others to find or contact you.
              </p>
            </div>
            <fieldset class="app-stack">
              <legend class="font-semibold">
                Where can people contact you?
              </legend>

              <div class="flex flex-wrap gap-2">
                <button
                  v-for="platform in CONTACT_PLATFORMS"
                  :key="platform"
                  type="button"
                  class="app-button app-button-secondary contact-platform"
                  :aria-pressed="contactPlatform === platform"
                  @click="contactPlatform = platform"
                >
                  {{ platform }}
                </button>
              </div>
            </fieldset>

            <p class="app-notice">
              DO NOT USE ANY OTHER PLATFORM OR USERNAME THAT CAN REVEAL YOUR
              IDENTITY OR CANNOT BE CHANGED IN AN INSTANT.
            </p>

            <label class="app-field">
              {{
                contactPlatform === "Other"
                  ? "Custom Platform and Username"
                  : `Public ${contactPlatform} Username`
              }}

              <input
                v-model="contact"
                class="app-input"
                autocomplete="off"
                maxlength="128"
                :aria-invalid="!!contact && !!contactError"
                :placeholder="
                  contactPlatform === 'Signal'
                    ? 'river.42'
                    : contactPlatform === 'Other'
                      ? 'Platform: username'
                      : 'Enter your username'
                "
              />

              <span class="app-muted opacity-30">
                {{
                  contactPlatform === "Other"
                    ? "Enter your platform and username, such as Telegram: username."
                    : contactPlatform === "Signal"
                      ? "Example for Signal: river.42."
                      : "Enter your username for the selected platform."
                }}
                Your chosen platform and username will both be public. Together
                they must fit in 128 UTF-8 bytes.
              </span>

              <span
                v-if="contact && contactError"
                role="status"
                class="app-error"
              >
                {{ contactError }}
              </span>

              <span
                v-else-if="contact && contactPlatform === 'Signal'"
                role="status"
                class="app-success"
              >
                Signal username format looks valid. Confirm it matches your
                username in Signal.
              </span>
            </label>
            <p class="app-notice">
              Do not use any identifiable information in your username. Signal
              is the only recommended contact username, assuming that phone
              number settings are set to "Nobody". Signal allows you to change
              your username at any time for additional privacy. However, a
              username published here remains permanently public on the
              blockchain, even if you change it in Signal; privacy is not
              guaranteed.
              <img
                src="/images/signal_privacy.jpg"
                alt=""
                style="
                  width: 180px;
                  height: auto;
                  display: block;
                  margin: 0 auto;
                "
              />
            </p>
            <label class="app-field"
              >Photo link <span class="app-muted">(optional)</span>
              <input
                v-model="photo"
                type="url"
                autocomplete="off"
                class="app-input"
                placeholder="https://example.com/photo.jpg"
              />
              <span class="app-muted opacity-30"
                >Use a direct HTTPS image link you control. The photo host can
                see requests from viewers, and the link and image may remain
                public.</span
              >
              <span class="app-notice"
                >Do not include a URL that contains identifiable information
                such as your name or username.</span
              >
            </label>
            <div v-if="displaySchema.geohash" class="space-y-3">
              <h3 class="font-bold">
                Approximate location <span class="app-muted">(optional)</span>
              </h3>
              <p class="app-muted">
                Move the map and select an area. A broad location code
                (Geohash), not your street address, will be published. Map tiles
                come from OpenStreetMap.
              </p>
              <p class="app-muted">
                Location Geohash: {{ geohash || "not selected" }}
                <button
                  v-if="geohash"
                  type="button"
                  class="app-link ml-2"
                  @click="
                    geohash = '';
                    mapResetKey++;
                  "
                >
                  Clear location
                </button>
              </p>
              <GeoPicker
                :key="mapResetKey"
                :geohash="geohash"
                @update:geohash="geohash = $event"
              />
            </div>
            <div v-if="displaySchema.hometown" class="space-y-3">
              <h3 class="font-bold">
                Hometown <span class="app-muted">(optional)</span>
              </h3>
              <p class="app-muted">
                Choose an approximate hometown area. Its three-character code is
                stored publicly and permanently on your profile, not in the
                searchable genome.
              </p>
              <p class="app-muted">
                Hometown Geohash: {{ hometown || "not selected" }}
                <button
                  v-if="hometown"
                  type="button"
                  class="app-link ml-2"
                  @click="hometown = ''"
                >
                  Clear hometown
                </button>
              </p>
              <GeoPicker
                :geohash="hometown"
                @update:geohash="hometown = $event"
              />
            </div>
          </section>
          <section class="app-card app-stack">
            <div>
              <p class="app-eyebrow">Get to know you</p>
              <h2 class="app-heading">About you</h2>
              <p class="app-muted">
                Open any question to choose an answer. Every question is
                optional.
              </p>
            </div>
            <SchemaFields
              v-model="genome"
              :categories="displaySchema.genome"
              group="genome"
            />
          </section>
          <section class="app-card app-stack">
            <div>
              <h2 class="app-heading">More about you</h2>
              <p class="app-muted">
                Share only what you're happy to make public.
              </p>
            </div>
            <SchemaFields
              v-model="attributes"
              :categories="otherAttributeCategories"
              group="attributes"
            />
          </section>
          <section class="app-card app-stack">
            <h2 class="app-heading">Review before publishing</h2>
            <p v-if="selected && fee !== null" class="app-muted !text-xl">
              Publication fee: ${{
                usdFeeCents !== null
                  ? `${usdFeeCents / 100n}.${String(usdFeeCents % 100n).padStart(2, "0")}`
                  : "?"
              }}
              USD <br />
              currently {{ formatEther(fee) }} {{ selected.symbol }}, plus a
              network fee shown in MetaMask.
            </p>
            <p v-else class="app-muted">
              {{
                selected
                  ? "The current publication fee is unavailable."
                  : "Select a publication to see its fee."
              }}
            </p>
            <p v-if="selected?.chainId === 80002" class="app-muted opacity-30">
              Amoy transactions suggest a priority fee of at least 30 gwei.
              Review the final network fee in MetaMask.
            </p>
            <button
              v-if="selected && schema"
              type="button"
              class="app-link"
              @click="refreshFee"
            >
              Refresh publication fee
            </button>
            <div class="app-notice">
              <p>
                You are about to publish information to a public blockchain.
                This information may be permanently accessible and cannot
                necessarily be edited, deleted, or recalled. Do not publish
                private or sensitive information.
                <br /><br />
                Everything you submit, including location, contact, photo link
                and sensitive answers, is public, permanent and linked to your
                wallet. It can never be deleted so long as the blockchain
                exists. Encoding is not encryption. A photo host or anyone else
                may retain copies. Do not publish information you want to keep
                private.
                <br /><br />
                By continuing, you acknowledge and accept these limitations.
              </p>
              <label class="app-check mt-3"
                ><input v-model="consent" type="checkbox" />
                <span
                  >I am at least 18 years of age and understand and consent to
                  permanent public publication & the associated risks.</span
                ></label
              >
              <label class="app-check mt-3">
                <input v-model="consent2" type="checkbox" />
                <span>
                  I agree to the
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
              </label>
            </div>
            <TransactionCost
              :network="costNetwork"
              :transaction="costTransaction"
              :auto-connect="!!publicContact && !contactError"
              :reason="
                !selected || !schema
                  ? 'Choose a reachable publication to estimate the cost.'
                  : 'Enter a valid contact and photo link to estimate the cost.'
              "
              profile
            />
            <button
              class="app-button"
              :disabled="
                !selected ||
                !schema ||
                fee === null ||
                !consent ||
                !consent2 ||
                !!contactError ||
                busy
              "
              @click="publish"
            >
              {{
                busy
                  ? "Waiting for wallet or confirmation..."
                  : "Publish with MetaMask"
              }}
            </button>
          </section>
        </div>
        <aside
          class="creation-preview app-card"
          aria-labelledby="preview-title"
        >
          <div class="preview-header">
            <div class="preview-heading">
              <h2 id="preview-title" class="app-heading">
                Live discovery preview
              </h2>
              <p class="app-muted preview-summary">{{ previewSummary }}</p>
            </div>
            <button
              type="button"
              class="app-button app-button-secondary preview-toggle"
              :aria-label="
                mobilePreviewOpen
                  ? 'Close live discovery preview'
                  : 'Show live discovery preview'
              "
              :aria-expanded="mobilePreviewOpen"
              aria-controls="preview-content"
              @click="mobilePreviewOpen = !mobilePreviewOpen"
            >
              {{ mobilePreviewOpen ? "Close" : "Show" }}
            </button>
          </div>
          <div
            id="preview-content"
            class="preview-content"
            :class="{ 'preview-open': mobilePreviewOpen }"
          >
            <p class="app-muted">
              This is a live preview, not a published profile. The profile link
              and publication details appear after publishing. Photo previews
              update after you pause typing.
            </p>
            <ProfileCard
              :card="preview"
              :schema="displaySchema"
              preview
              class="mt-3"
            />
          </div>
        </aside>
      </div>
    </div>
  </main>
  <dialog
    ref="successDialog"
    class="success-dialog"
    aria-labelledby="publication-success-title"
    @close="publishedProfile = null"
  >
    <div v-if="publishedProfile" class="app-stack">
      <h2 id="publication-success-title" class="app-heading">
        Profile published
      </h2>
      <p>
        Your profile was confirmed on {{ publishedProfile.network }} (chain
        {{ publishedProfile.chainId }}).
      </p>
      <p class="app-muted">
        Profiles are numbered records in the publication contract; they do not
        have individual blockchain addresses.
      </p>
      <div class="break-all">
        <p>
          <strong>Publication contract address:</strong>
          {{ publishedProfile.publication }}
        </p>
        <p>
          <strong>Profile record:</strong>
          {{
            publishedProfile.index !== null
              ? publishedProfile.index
              : "Unavailable in the transaction receipt"
          }}
        </p>
        <p><strong>Author wallet:</strong> {{ publishedProfile.author }}</p>
        <p><strong>Transaction:</strong> {{ publishedProfile.transaction }}</p>
      </div>
      <button type="button" class="app-button" @click="successDialog?.close()">
        Close
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.success-dialog {
  width: min(100% - 2rem, 42rem);
  max-height: 90vh;
  overflow-y: auto;
  margin: auto;
  padding: 1.25rem;
  border: 1px solid #783838;
  border-radius: 1rem;
  background: #111;
  color: #fff;
}
.success-dialog::backdrop {
  background: rgb(0 0 0 / 80%);
}
.aveyrin-banner {
  position: relative;
  overflow: hidden;
  border-radius: 1.5rem;
  height: 160px;
  margin-bottom: 2rem;
}
.contact-platform[aria-pressed="true"] {
  border-color: #fff;
  box-shadow: 0 0 10px #ffffff40;
}
.aveyrin-banner-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.8;
}
.aveyrin-banner-content {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 1.5rem;
  text-shadow: 0 1px 5px #000;
}
.aveyrin-banner-content img {
  width: 60px;
  height: 60px;
  object-fit: contain;
}
.creation-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 320px);
  align-items: start;
  gap: 1.25rem;
}
.creation-preview {
  position: sticky;
  top: 1rem;
  max-height: calc(100vh - 2rem);
  overflow-y: auto;
}
.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.preview-heading {
  min-width: 0;
}
.preview-summary {
  display: none;
}
.preview-toggle {
  display: none;
}
.preview-content {
  margin-top: 0.75rem;
}
@media (max-width: 1023px) {
  .creation-layout {
    display: block;
    padding-bottom: 5rem;
  }
  .creation-preview {
    position: fixed;
    z-index: 20;
    left: 0.75rem;
    right: 0.75rem;
    bottom: 0.75rem;
    top: auto;
    max-height: min(60vh, 32rem);
    padding: 0.7rem 1rem;
    box-shadow: 0 0 1.5rem #000;
  }
  .preview-header {
    position: sticky;
    z-index: 1;
    top: -0.7rem;
    background: #0c0c0c;
    padding-block: 0.25rem;
  }
  .preview-summary {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .preview-toggle {
    display: inline-flex;
    flex: none;
  }
  .preview-content {
    display: none;
  }
  .preview-content.preview-open {
    display: block;
  }
}
</style>
