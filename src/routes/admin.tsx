import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useCategories } from "@/lib/categories";
import { PostCard, type PostRow } from "@/components/PostCard";
import { ConfirmModal } from "@/components/ConfirmModal";
import { toast } from "sonner";
import { Trash2, Plus, Sparkles, BarChart3, Pin } from "lucide-react";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin · Unsaid" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { user, loading, isAdmin } = useAuth();

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Admin only</h1>
        <p className="text-muted-foreground mt-2">Sign in to continue.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Sign in</Link>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Nothing to see here ✦</h1>
        <p className="text-muted-foreground mt-2">This space is for the site owner.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24">
      <div className="pt-10 pb-6">
        <h1 className="font-display text-5xl">Admin</h1>
        <p className="text-muted-foreground mt-1">Moderate posts, manage categories, set weekly prompts, and view stats.</p>
      </div>
      <Stats />
      <Categories />
      <Prompts />
      <Moderation />
    </main>
  );
}

function Stats() {
  const { data } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [posts, comments, likes, users] = await Promise.all([
        supabase.from("posts").select("*", { count: "exact", head: true }),
        supabase.from("comments").select("*", { count: "exact", head: true }),
        supabase.from("likes").select("*", { count: "exact", head: true }),
        supabase.from("user_roles").select("*", { count: "exact", head: true }),
      ]);
      return {
        posts: posts.count ?? 0,
        comments: comments.count ?? 0,
        likes: likes.count ?? 0,
        users: users.count ?? 0,
      };
    },
  });
  return (
    <section className="mb-10">
      <h2 className="font-display text-2xl mb-3 flex items-center gap-2"><BarChart3 size={20} /> Engagement</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Posts" value={data?.posts} color="pink" />
        <Stat label="Comments" value={data?.comments} color="mint" />
        <Stat label="Hearts" value={data?.likes} color="yellow" />
        <Stat label="Users" value={data?.users} color="lilac" />
      </div>
    </section>
  );
}

function Stat({ label, value, color }: { label: string; value?: number; color: string }) {
  return (
    <div className="card-soft text-center">
      <div className="font-display text-4xl" style={{ color: `var(--${color})` }}>{value ?? "…"}</div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground mt-1">{label}</div>
    </div>
  );
}

function Categories() {
  const qc = useQueryClient();
  const cats = useCategories();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [emoji, setEmoji] = useState("✦");
  const [color, setColor] = useState("lilac");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: async () => {
      const cleanId = id.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
      if (!cleanId || !label.trim()) throw new Error("Need an id and label");
      const max = Math.max(...cats.map((c) => c.sort_order), 0);
      const { error } = await supabase.from("categories").insert({
        id: cleanId, label: label.trim(), emoji: emoji.trim() || "✦", color, sort_order: max + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Category added");
      setId(""); setLabel(""); setEmoji("✦"); setColor("lilac"); setOpen(false);
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (catId: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", catId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      setConfirmId(null);
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <section className="mb-10">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-2xl">Categories</h2>
        <button onClick={() => setOpen((o) => !o)} className="btn-ghost text-sm inline-flex items-center gap-1">
          <Plus size={14} /> {open ? "Close" : "Add"}
        </button>
      </div>
      {open && (
        <div className="card-soft mb-3 grid sm:grid-cols-5 gap-2">
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="id (e.g. music)"
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label"
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
          <input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="emoji" maxLength={2}
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
          <select value={color} onChange={(e) => setColor(e.target.value)}
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm">
            {["pink", "mint", "yellow", "lilac", "peach"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={() => add.mutate()} disabled={add.isPending} className="btn-primary text-sm">
            {add.isPending ? "…" : "Add"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {cats.map((c) => (
          <div key={c.id} className="chip" style={{ borderColor: `var(--${c.color})` }}>
            <span>{c.emoji}</span> {c.label}
            <button
              onClick={() => setConfirmId(c.id)}
              className="ml-2 text-muted-foreground hover:text-[var(--pink)]"
              title="Remove category"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>
      <ConfirmModal
        open={!!confirmId}
        busy={remove.isPending}
        message="Remove this category? Posts already in it will keep their tag."
        onCancel={() => setConfirmId(null)}
        onConfirm={() => confirmId && remove.mutate(confirmId)}
      />
    </section>
  );
}

function Prompts() {
  const qc = useQueryClient();
  const cats = useCategories();
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState<string>("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const { data: prompts = [] } = useQuery({
    queryKey: ["weekly_prompts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("weekly_prompts").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      if (!prompt.trim()) throw new Error("Write a prompt");
      const { error } = await supabase.from("weekly_prompts").insert({
        prompt: prompt.trim(), category: category || null, active: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Prompt added");
      setPrompt(""); setCategory("");
      qc.invalidateQueries({ queryKey: ["weekly_prompts"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async (p: any) => {
      const { error } = await supabase.from("weekly_prompts").update({ active: !p.active }).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weekly_prompts"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("weekly_prompts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      setConfirmId(null);
      qc.invalidateQueries({ queryKey: ["weekly_prompts"] });
    },
  });

  return (
    <section className="mb-10">
      <h2 className="font-display text-2xl mb-3 flex items-center gap-2"><Sparkles size={18} /> Weekly prompts</h2>
      <div className="card-soft mb-3 grid sm:grid-cols-[1fr_180px_auto] gap-2">
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Write about a small joy this week"
          className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
        <select value={category} onChange={(e) => setCategory(e.target.value)}
          className="bg-input border border-border rounded-lg px-3 py-2 text-sm">
          <option value="">No category</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
        </select>
        <button onClick={() => add.mutate()} disabled={add.isPending} className="btn-primary text-sm">Add</button>
      </div>
      <div className="space-y-2">
        {prompts.length === 0 && <p className="text-sm text-muted-foreground">No prompts yet.</p>}
        {prompts.map((p: any) => (
          <div key={p.id} className="card-soft flex items-center justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm">{p.prompt}</p>
              <p className="text-xs text-muted-foreground">{p.category ?? "any"} · {p.active ? "active" : "off"}</p>
            </div>
            <button onClick={() => toggle.mutate(p)} className="btn-ghost text-xs">
              {p.active ? "Disable" : "Enable"}
            </button>
            <button onClick={() => setConfirmId(p.id)} className="text-muted-foreground hover:text-[var(--pink)]">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      <ConfirmModal
        open={!!confirmId}
        busy={remove.isPending}
        onCancel={() => setConfirmId(null)}
        onConfirm={() => confirmId && remove.mutate(confirmId)}
      />
    </section>
  );
}

function Moderation() {
  const { data: posts = [], isLoading } = useQuery({
    queryKey: ["posts", "all-admin"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts").select("*")
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as PostRow[];
    },
  });

  return (
    <section>
      <h2 className="font-display text-2xl mb-3 flex items-center gap-2"><Pin size={18} /> Moderation</h2>
      <p className="text-sm text-muted-foreground mb-3">Pin or remove any post. Pin icon and trash appear on every card.</p>
      <div className="space-y-4">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {posts.map((p) => <PostCard key={p.id} post={p} />)}
      </div>
    </section>
  );
}
