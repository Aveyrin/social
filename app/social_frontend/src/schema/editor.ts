import type { Category, PublicationSchema } from "./publication";

export function editableSchema(input: unknown): PublicationSchema | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const data = input as Record<string, unknown>;
  const isCategories = (value: unknown): value is Category[] =>
    Array.isArray(value) && value.every((item) =>
      item && typeof item === "object" && !Array.isArray(item) &&
      typeof item.key === "string" && (item.type === "single" || item.type === "multi") &&
      Array.isArray(item.options) && item.options.every((option: unknown) => typeof option === "string") &&
      (item.emojis === undefined || (Array.isArray(item.emojis) &&
        item.emojis.every((emoji: unknown) => typeof emoji === "string"))));
  if ((data.version !== 2 && data.version !== 3) || typeof data.geohash !== "boolean" ||
      (data.version === 3 && typeof data.hometown !== "boolean") ||
      !isCategories(data.genome) || !isCategories(data.attributes)) return null;
  return input as PublicationSchema;
}

export function questionKey(label: string): string {
  return label.trim().replace(/\s+/g, "_");
}

export function newQuestionKey(categories: Category[]): string {
  let key = "newQuestion";
  let number = 2;
  while (categories.some((category) => category.key === key)) key = `newQuestion${number++}`;
  return key;
}

export function updateChoices(category: Category, options: string[]): Partial<Category> {
  if (!category.emojis) return { options };
  return {
    options,
    emojis: options.map((option) => {
      const index = category.options.indexOf(option);
      return index < 0 ? "" : category.emojis?.[index] ?? "";
    }),
  };
}
