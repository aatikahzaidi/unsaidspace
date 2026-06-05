import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useCategories, CATEGORY_PROMPTS } from "@/lib/categories";
import { PostCard, type PostRow } from "@/components/PostCard";
import { ShareModal } from "@/components/ShareModal";
import { Feather, Search } from "lucide-react";

const searchSchema = z.object({
  share: z.coerce.number().optional(),
  cat: z.string().optional(),
}).partial();

export const Route = createFileRoute("/posts")({
  head: () => ({
    meta: [
      { title: "Posts · Unsaid" },
      { name: "description", content: "Read anonymous posts from students — poetry, problems, essays, thoughts and experiences." },
    ],
  }),
  validateSearch: (s) => searchSchema.parse(s),
  component: PostsPage,
});

function PostsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [cat, setCat] = useState<string>(search.cat ?? "all");
  const [share, setShare] = useState(false);
  const [query, setQuery] = useState("");
  const categories = useCategories();

  const { data: searchEnabled = false } = useQuery({
    queryKey: ["app-settings", "search_enabled"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "search_enabled").maybeSingle();
      const v = data?.value as any;
      return typeof v === "boolean" ? v : !!v?.enabled;
    },
  });

  // Auto-open the share modal when arriving from "Share something" CTA
  useEffect(() => {
    if (search.share) {
      setShare(true);
      navigate({ to: "/posts", search: {}, replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.share]);

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ["posts", cat],
    queryFn: async () => {
      let q = supabase
        .from("posts_public")
        .select("*")
        .order("is_pinned", { ascending: false })
        .order("pinned_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (cat !== "all") q = q.eq("category", cat);
      const { data, error } = await q;
      if (error) throw error;
      return data as PostRow[];
    },
  });

  const promptText =
    cat === "all"
      ? "Pick a category or just share what's on your mind."
      : CATEGORY_PROMPTS[cat] ?? "";

  const filteredPosts = query.trim()
    ? posts.filter((p) => {
        const q = query.trim().toLowerCase();
        return p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q);
      })
    : posts;

  return (
    <main className="mx-auto max-w-3xl px-4 pb-24">
      <div className="pt-10 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl">The Archive</h1>
          <p className="text-muted-foreground mt-1">Anonymous, messy, unfiltered.</p>
        </div>
        <button onClick={() => setShare(true)} className="btn-primary inline-flex items-center gap-2">
          <Feather size={18} /> Share
        </button>
      </div>

      {searchEnabled && (
        <div className="mb-4 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts…"
            className="w-full bg-input border border-border rounded-full pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-primary"
          />
        </div>
      )}

      {/* Categories */}
      <div className="flex flex-wrap gap-2 mb-3 sticky top-[68px] z-30 glass -mx-4 px-4 py-3 rounded-b-xl">
        <button
          onClick={() => setCat("all")}
          className={`chip ${cat === "all" ? "chip-active" : ""}`}
        >✦ All</button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={`chip ${cat === c.id ? "chip-active" : ""}`}
          >
            <span>{c.emoji}</span> {c.label}
          </button>
        ))}
      </div>

      {/* Prompt + share */}
      <div className="mb-6 flex items-center justify-between gap-3 px-1">
        <p className="text-xs text-muted-foreground italic">{promptText}</p>
        <button
          onClick={() => setShare(true)}
          className="text-xs text-[var(--pink)] hover:underline whitespace-nowrap"
        >
          Write a post →
        </button>
      </div>

      {/* Feed */}
      <div className="space-y-4">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && filteredPosts.length === 0 && (
          <div className="card-soft text-center py-12">
            <p className="font-display text-3xl">It's quiet here.</p>
            {promptText && <p className="text-muted-foreground mt-2">{promptText}</p>}
          </div>
        )}
        {filteredPosts.map((p) => <PostCard key={p.id} post={p} />)}
      </div>

      <ShareModal open={share} onClose={() => setShare(false)} initialCategory={cat} />
    </main>
  );
}
