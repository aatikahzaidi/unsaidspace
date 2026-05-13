import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Category = {
  id: string;
  label: string;
  color: string;
  emoji: string;
  sort_order: number;
};

// Fallback used while DB is loading or if it fails
export const FALLBACK_CATEGORIES: Category[] = [
  { id: "thoughts", label: "Thoughts", color: "lilac", emoji: "✦", sort_order: 1 },
  { id: "problems", label: "Problems", color: "pink", emoji: "❀", sort_order: 2 },
  { id: "poetry", label: "Poetry", color: "mint", emoji: "✿", sort_order: 3 },
  { id: "essays", label: "Essays", color: "yellow", emoji: "✎", sort_order: 4 },
  { id: "experiences", label: "Experiences", color: "peach", emoji: "♡", sort_order: 5 },
  { id: "art_media", label: "Art and Media", color: "mint", emoji: "✦", sort_order: 6 },
  { id: "other", label: "Other", color: "lilac", emoji: "✧", sort_order: 99 },
];

export const CATEGORY_PROMPTS: Record<string, string> = {
  thoughts: "Got something on your mind that won't leave?",
  problems: "Have a problem you need advice for?",
  poetry: "Wrote a poem at 2am you wanna share?",
  essays: "Have an essay or rant you want people to read?",
  experiences: "Lived through something you wanna talk about?",
  art_media: "Made something? Drop your art, photos, or doodles.",
  other: "Be the first to share something in this space.",
};

export function useCategories() {
  const { data } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Category[];
    },
    staleTime: 60_000,
  });
  return data && data.length > 0 ? data : FALLBACK_CATEGORIES;
}

export function catMeta(categories: Category[], id: string): Category {
  return (
    categories.find((c) => c.id === id) ??
    FALLBACK_CATEGORIES.find((c) => c.id === id) ??
    FALLBACK_CATEGORIES[FALLBACK_CATEGORIES.length - 1]
  );
}

export const ART_MEDIA_ID = "art_media";
