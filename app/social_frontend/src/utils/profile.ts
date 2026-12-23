import { parseEventLogs, type Address, type TransactionReceipt } from "viem";
import {
  decodeProfileSelections,
  encodeFields,
  reconcileSelections,
  type PublicationSchema,
  type Selections,
} from "../schema/publication";
import { publicationAbi } from "./publicationArtifact";

export const CONTACT_PLATFORMS = [
  "Signal",
  "Snapchat",
  "Instagram",
  "Reddit",
  "Discord",
  "Onlyfans",
  "Redgifs",
  "Other",
] as const;
export type ContactPlatform = (typeof CONTACT_PLATFORMS)[number];

export function formatPublicContact(
  platform: ContactPlatform,
  username: string,
): string {
  const clean = username.trim();

  if (!clean) return "";

  if (platform === "Other") {
    return clean;
  }

  return `${platform}: ${clean}`;
}

export function contactValidationError(
  platform: ContactPlatform,
  username: string,
): string {
  const clean = username.trim();

  if (!clean) return "Enter your username.";

  if (platform === "Other") {
    if (!/^[^:]+:\s*\S.+$/.test(clean)) {
      return "Enter a platform and username, such as Telegram: username.";
    }
  }

  if (platform === "Signal") {
    const match = /^([a-z_][a-z0-9_]{2,31})\.([0-9]{2,20})$/i.exec(clean);

    if (
      !match ||
      (match[2].length > 2 && match[2].startsWith("0")) ||
      BigInt(match[2]) === 0n ||
      BigInt(match[2]) > 18446744073709551615n
    ) {
      return "Enter your complete Signal username, such as river.42. Use 3–32 letters, numbers or underscores (starting with a letter or underscore), a period, and at least two digits. The number cannot be zero; numbers longer than two digits cannot start with zero.";
    }
  }

  if (
    new TextEncoder().encode(formatPublicContact(platform, clean)).length > 128
  ) {
    return "The platform and username together must be at most 128 UTF-8 bytes.";
  }

  return "";
}

export type ProfileCardData = {
  contact: string;
  photoUrl: string;
  geohash: string;
  hometown: string;
  genome: Selections;
  attributes: Selections;
  index?: bigint;
  author?: string;
  createdAt?: bigint;
  example?: boolean;
  error?: string;
};

export function publishedProfileIndex(
  logs: TransactionReceipt["logs"],
  publication: Address,
  author: Address,
): bigint | null {
  const events = parseEventLogs({
    abi: publicationAbi,
    eventName: "ProfilePublished",
    logs: logs.filter(
      (log) => log.address.toLowerCase() === publication.toLowerCase(),
    ),
    strict: true,
  });
  return (
    events.find(
      (event) => event.args.author.toLowerCase() === author.toLowerCase(),
    )?.args.index ?? null
  );
}

export function draftProfile(
  schema: PublicationSchema,
  genome: Selections,
  attributes: Selections,
  geohash: string,
  contact: string,
  photoUrl: string,
  hometown = "",
): ProfileCardData {
  const genomeValues = reconcileSelections(genome, schema.genome).selections;
  const attributeValues = reconcileSelections(
    attributes,
    schema.attributes,
  ).selections;
  return {
    contact: contact.trim(),
    photoUrl: photoUrl.trim(),
    ...decodeProfileSelections(
      schema,
      encodeFields(
        schema.genome,
        genomeValues,
        schema.geohash ? geohash : undefined,
      ),
      encodeFields(
        schema.attributes,
        attributeValues,
        schema.hometown ? hometown : undefined,
      ),
    ),
  };
}

export function safePhoto(value: string) {
  if (!value?.trim()) return "";

  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

export function profileLabel(key: string) {
  if (key === "photoLoc") return "Photo Location";
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
}

export function sexArtwork(
  group: number,
  key: string,
  option: string,
  selected = true,
) {
  if (group !== 0 || key !== "sex") return "";
  const image = option === "Female" ? "xx" : option === "Male" ? "xy" : "";
  return image ? `/images/${image}_${selected ? "color" : "grey"}.png` : "";
}

export function optionEmoji(
  schema: PublicationSchema,
  group: number,
  key: string,
  option: string,
) {
  const categories = group === 0 ? schema.genome : schema.attributes;
  const category = categories.find((item) => item.key === key);
  return category?.emojis?.[category.options.indexOf(option)] ?? "";
}

export function publishedAt(timestamp: bigint) {
  if (timestamp > 8640000000000n)
    return `${timestamp} seconds since the Unix epoch (outside the supported date range)`;
  return new Date(Number(timestamp) * 1000).toLocaleString();
}
