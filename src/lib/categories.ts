export const CATEGORIES = [
  { id: "thoughts", label: "Thoughts", color: "lilac", emoji: "✦" },
  { id: "problems", label: "Problems", color: "pink", emoji: "❀" },
  { id: "poetry", label: "Poetry", color: "mint", emoji: "✿" },
  { id: "essays", label: "Essays", color: "yellow", emoji: "✎" },
  { id: "experiences", label: "Experiences", color: "peach", emoji: "♡" },
  { id: "other", label: "Other", color: "lilac", emoji: "✧" },
] as const;

export type CategoryId = typeof CATEGORIES[number]["id"];

export const catMeta = (id: string) =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
