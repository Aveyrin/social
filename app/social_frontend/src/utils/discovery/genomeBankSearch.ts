import {
  encodeGeohash,
  genomeBankLayout,
  matchesProfileSelections,
  type PublicationSchema,
  type Selections,
} from "../../schema/publication";

export type Genome = `0x${string}`;

export type Page<T> = readonly [readonly T[], boolean, bigint?];

export type DiscoveryFilters = {
  genome: Selections;
  attributes: Selections;
};

export type DiscoveryProfile = {
  index: bigint;
  genome: Genome;
  attributes: Genome;
};

export type GenomeBankReader = {
  choiceBanks(
    group: number,
    field: number,
    option: number,
    offset: bigint,
  ): Promise<Page<Genome>>;

  locationBanks(location: number, offset: bigint): Promise<Page<Genome>>;

  bankProfiles(genome: Genome, offset: bigint): Promise<Page<bigint>>;

  attributeProfiles(
    field: number,
    option: number,
    location: number,
    offset: bigint,
  ): Promise<Page<bigint>>;

  allBanks(offset: bigint): Promise<Page<Genome>>;
};

export type DiscoveryProgress = {
  phase: "genomes" | "profiles" | "complete";

  scannedPages: number;
  discoveredProfiles: number;
  discoveredBanks: number;
  examinedProfiles: number;
};

export type DiscoverySessionOptions<T extends DiscoveryProfile> = {
  reader: GenomeBankReader;

  schema: PublicationSchema;

  filters: DiscoveryFilters;

  geohash: string;

  readProfile(index: bigint): Promise<T>;

  current?: () => boolean;

  onProgress?: (progress: DiscoveryProgress) => void;
};

type SelectedField = {
  field: number;
  options: number[];
};

type GenomeSource = {
  field: number;
  option: number;

  offset: bigint;
  exhausted: boolean;
};

type BankState = {
  genome: Genome;

  offset: bigint;
  exhausted: boolean;

  pending: bigint[];
};

const BANK_PAGE_SIZE = 100;
const MAX_BANK_DISCOVERY_PAGES_PER_STEP = 4;
const MAX_PROFILE_READS_PER_STEP = 100;

function selectedFields(
  categories: PublicationSchema["genome"],
  selections: Selections,
): SelectedField[] {
  const result: SelectedField[] = [];

  for (const [key, values] of Object.entries(selections)) {
    if (!values.length) continue;

    const field = categories.findIndex((category) => category.key === key);

    if (field < 0) {
      throw new Error(`Unknown category: ${key}`);
    }

    const options = new Set<number>();

    for (const value of values) {
      const option = categories[field].options.indexOf(value);

      if (option < 0) {
        throw new Error(`Unknown choice: ${value}`);
      }

      options.add(option);
    }

    result.push({
      field,
      options: [...options],
    });
  }

  return result;
}

function fieldValue(data: bigint, shift: number, width: number): bigint {
  const mask = (1n << BigInt(width)) - 1n;

  return (data >> BigInt(shift)) & mask;
}

function matchesEncodedFields(
  data: bigint,
  layout: ReturnType<typeof genomeBankLayout>["genome"],
  fields: SelectedField[],
): boolean {
  return fields.every((selected) => {
    const field = layout.fields[selected.field];

    if (!field) return false;

    const value = fieldValue(data, field.shift, field.width);

    return selected.options.some((option) => {
      if (field.multi) {
        const mask = 1n << BigInt(field.width - option - 1);

        return (value & mask) !== 0n;
      }

      return value === BigInt(option + 1);
    });
  });
}

function locationFromGenome(genome: Genome, genomeBits: number): number {
  return Number((BigInt(genome) >> BigInt(genomeBits - 16)) & 0xffffn);
}

export class GenomeDiscoverySession<T extends DiscoveryProfile> {
  private readonly reader: GenomeBankReader;

  private readonly schema: PublicationSchema;

  private readonly filters: DiscoveryFilters;

  private readonly readProfile: (index: bigint) => Promise<T>;

  private readonly current: () => boolean;

  private readonly onProgress?: (progress: DiscoveryProgress) => void;

  private readonly genomeFields: SelectedField[];

  private readonly layout: ReturnType<typeof genomeBankLayout>;

  private readonly location: number;

  private readonly sources: GenomeSource[] = [];

  private readonly banks: BankState[] = [];

  private readonly knownBanks = new Set<Genome>();

  private readonly emitted = new Set<bigint>();

  private sourceCursor = 0;

  private bankCursor = 0;

  private directOffset = 0n;

  private directExhausted = false;

  private phase: DiscoveryProgress["phase"] = "genomes";

  private scannedPages = 0;

  private examinedProfiles = 0;

  private completed = false;

  private busy = false;

  constructor(options: DiscoverySessionOptions<T>) {
    this.reader = options.reader;
    this.schema = options.schema;
    this.filters = options.filters;

    this.readProfile = options.readProfile;

    this.current = options.current ?? (() => true);

    this.onProgress = options.onProgress;

    this.layout = genomeBankLayout(this.schema);

    this.genomeFields = selectedFields(this.schema.genome, this.filters.genome);

    const normalized = options.geohash.trim().toLowerCase();

    if (normalized && !this.schema.geohash) {
      throw new Error("This publication does not support location filtering");
    }

    this.location = normalized ? encodeGeohash(normalized) : 0;

    /*
     * Choose the first selected genome field as
     * the index source.
     *
     * Every matching genome must satisfy at least
     * one option in that field.
     *
     * Remaining fields are checked directly
     * against the encoded genome.
     */
    const primary = this.genomeFields[0];

    if (primary) {
      for (const option of primary.options) {
        this.sources.push({
          field: primary.field,
          option,
          offset: 0n,
          exhausted: false,
        });
      }
    }
  }

  get hasMore(): boolean {
    return !this.completed;
  }

  get progress(): DiscoveryProgress {
    return {
      phase: this.phase,
      scannedPages: this.scannedPages,
      discoveredProfiles: this.emitted.size,
      discoveredBanks: this.knownBanks.size,
      examinedProfiles: this.examinedProfiles,
    };
  }

  private report(): void {
    this.onProgress?.(this.progress);
  }

  private assertCurrent(): void {
    if (!this.current()) {
      throw new Error("Discovery search was superseded");
    }
  }

  private get bankDiscoveryComplete(): boolean {
    if (!this.sources.length) {
      return this.directExhausted;
    }

    return this.sources.every((source) => source.exhausted);
  }

  private matchesGenome(genome: Genome): boolean {
    const data = BigInt(genome);

    if (this.location) {
      if (
        locationFromGenome(genome, this.layout.genome.bits) !== this.location
      ) {
        return false;
      }
    }

    return matchesEncodedFields(data, this.layout.genome, this.genomeFields);
  }

  private matchesAttributes(profile: T): boolean {
    /*
     * Verify attribute bits directly.
     *
     * This avoids collecting every matching
     * attributeProfilePage result before the
     * discovery feed can begin.
     */
    const attributeFields = selectedFields(
      this.schema.attributes,
      this.filters.attributes,
    );

    return matchesEncodedFields(
      BigInt(profile.attributes),
      this.layout.attributes,
      attributeFields,
    );
  }

  private registerBank(genome: Genome): void {
    if (this.knownBanks.has(genome)) {
      return;
    }

    if (!this.matchesGenome(genome)) {
      return;
    }

    this.knownBanks.add(genome);

    this.banks.push({
      genome,
      offset: 0n,
      exhausted: false,
      pending: [],
    });
  }

  private async discoverBanks(): Promise<boolean> {
    this.assertCurrent();

    if (this.bankDiscoveryComplete) {
      return false;
    }

    this.phase = "genomes";

    let pages = 0;
    let discovered = false;

    while (
      pages < MAX_BANK_DISCOVERY_PAGES_PER_STEP &&
      !this.bankDiscoveryComplete
    ) {
      this.assertCurrent();

      if (this.sources.length) {
        const available = this.sources.filter((source) => !source.exhausted);

        if (!available.length) break;

        const source = available[this.sourceCursor % available.length];

        this.sourceCursor++;

        const previousOffset = source.offset;

        const [genomes, more, nextOffset] = await this.reader.choiceBanks(
          0,
          source.field,
          source.option,
          source.offset,
        );

        this.assertCurrent();

        source.offset = nextOffset ?? source.offset + BigInt(genomes.length);

        if (more && source.offset <= previousOffset) {
          throw new Error("Invalid genome search cursor");
        }

        source.exhausted = !more;

        for (const genome of genomes) {
          const before = this.knownBanks.size;

          this.registerBank(genome);

          if (this.knownBanks.size > before) {
            discovered = true;
          }
        }
      } else {
        const previousOffset = this.directOffset;

        const [genomes, more, nextOffset] = this.location
          ? await this.reader.locationBanks(this.location, this.directOffset)
          : await this.reader.allBanks(this.directOffset);

        this.assertCurrent();

        this.directOffset =
          nextOffset ?? this.directOffset + BigInt(genomes.length);

        if (more && this.directOffset <= previousOffset) {
          throw new Error("Invalid bank pagination cursor");
        }

        this.directExhausted = !more;

        for (const genome of genomes) {
          const before = this.knownBanks.size;

          this.registerBank(genome);

          if (this.knownBanks.size > before) {
            discovered = true;
          }
        }
      }

      pages++;
      this.scannedPages++;

      this.report();

      /*
       * Start reading profiles once a useful
       * collection of banks is available.
       */
      if (this.banks.length >= BANK_PAGE_SIZE) {
        break;
      }
    }

    return discovered;
  }

  private get activeBanks(): BankState[] {
    return this.banks.filter(
      (bank) => !bank.exhausted || bank.pending.length > 0,
    );
  }

  private async nextBankProfileId(): Promise<bigint | null> {
    this.assertCurrent();

    /*
     * Snapshot the number of registered banks.
     *
     * Each call attempts every currently available bank
     * at most once before returning null.
     *
     * The cursor persists between calls so the search
     * continues where it previously stopped.
     */
    const totalBanks = this.banks.length;

    if (totalBanks === 0) {
      return null;
    }

    let examined = 0;

    while (examined < totalBanks) {
      this.assertCurrent();

      const index = this.bankCursor % totalBanks;

      // Advance immediately so an empty bank cannot
      // cause the next attempt to revisit it.
      this.bankCursor = (index + 1) % totalBanks;

      examined++;

      const bank = this.banks[index];

      /*
       * A bank is finished only when:
       *
       * - The contract reports no more pages.
       * - Its locally buffered profile IDs are empty.
       */
      if (bank.exhausted && bank.pending.length === 0) {
        continue;
      }

      /*
       * Refill this bank only when its local buffer
       * has been consumed.
       */
      if (bank.pending.length === 0 && !bank.exhausted) {
        const previousOffset = bank.offset;

        const [ids, more, nextOffset] = await this.reader.bankProfiles(
          bank.genome,
          bank.offset,
        );

        this.assertCurrent();

        const next = nextOffset ?? previousOffset + BigInt(ids.length);

        /*
         * A contract reporting more pages must
         * advance its cursor.
         */
        if (more && next <= previousOffset) {
          throw new Error("Invalid bank profile cursor");
        }

        bank.offset = next;
        bank.exhausted = !more;

        bank.pending.push(...ids);

        this.scannedPages++;
        this.report();
      }

      /*
       * An empty page is not necessarily the end
       * of the bank.
       *
       * Continue to another bank rather than
       * prematurely returning null.
       */
      if (bank.pending.length === 0) {
        continue;
      }

      /*
       * Return exactly one profile ID.
       *
       * The next call resumes at the next bank,
       * producing round-robin discovery.
       */
      return bank.pending.shift()!;
    }

    /*
     * No profile was available from the banks
     * examined during this call.
     *
     * Some banks may still have additional pages,
     * so null does not automatically mean the
     * entire discovery session is complete.
     */
    return null;
  }

  async next(limit = 25): Promise<T[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error("Discovery page size must be between 1 and 100");
    }

    if (this.busy) {
      throw new Error("A discovery request is already running");
    }

    if (this.completed) {
      return [];
    }

    this.busy = true;

    const results: T[] = [];

    let reads = 0;

    try {
      this.assertCurrent();

      while (results.length < limit && reads < MAX_PROFILE_READS_PER_STEP) {
        this.assertCurrent();

        /*
         * Discover additional banks progressively.
         *
         * We do not exhaust every genome index
         * before returning profiles.
         */
        if (
          !this.bankDiscoveryComplete &&
          (this.activeBanks.length === 0 || this.activeBanks.length < 4)
        ) {
          await this.discoverBanks();
        }

        const id = await this.nextBankProfileId();

        if (id === null) {
          /*
           * First determine whether any registered bank
           * can still produce profile IDs.
           */
          const banksHaveMore = this.banks.some(
            (bank) => bank.pending.length > 0 || !bank.exhausted,
          );

          if (banksHaveMore) {
            // Continue trying existing banks.
            continue;
          }

          /*
           * All currently registered banks are exhausted.
           *
           * If more genomes can be discovered, continue
           * discovering them.
           */
          if (!this.bankDiscoveryComplete) {
            await this.discoverBanks();
            continue;
          }

          /*
           * No additional genome banks exist, and all
           * registered banks have been exhausted.
           */
          this.completed = true;
          break;
        }

        if (this.emitted.has(id)) {
          continue;
        }

        const profile = await this.readProfile(id);

        this.assertCurrent();

        reads++;
        this.examinedProfiles++;

        if (!this.matchesAttributes(profile)) {
          continue;
        }

        this.emitted.add(id);

        results.push(profile);

        this.phase = "profiles";
        this.report();
      }

      if (this.bankDiscoveryComplete && this.activeBanks.length === 0) {
        this.completed = true;
      }

      if (this.completed) {
        this.phase = "complete";
        this.report();
      }

      return results;
    } finally {
      this.busy = false;
    }
  }
}
