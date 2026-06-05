import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useCategories, type Category } from "@/lib/categories";
import { ConfirmModal } from "@/components/ConfirmModal";
import { toast } from "sonner";
import { Trash2, Plus, BarChart3, Pencil, Sparkles, Search } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin · Unsaid" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { user, loading, roleLoading, isAdmin } = useAuth();

  if (loading || roleLoading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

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
        <p className="text-muted-foreground mt-1">Stats, categories, settings and suggestions.</p>
      </div>
      <Stats />
      <Settings />
      <Categories />
      <SuggestionsInbox />
    </main>
  );
}

function Stats() {
  const cats = useCategories();
  const { data } = useQuery({
    queryKey: ["admin-stats", cats.map((c) => c.id).join(",")],
    queryFn: async () => {
      const [posts, comments, likesTotal, users] = await Promise.all([
        supabase.from("posts").select("*", { count: "exact", head: true }),
        supabase.from("comments").select("*", { count: "exact", head: true }),
        supabase.rpc("total_likes"),
        supabase.from("user_roles").select("*", { count: "exact", head: true }),
      ]);
      const perCat: Record<string, number> = {};
      await Promise.all(cats.map(async (c) => {
        const { count } = await supabase.from("posts").select("*", { count: "exact", head: true }).eq("category", c.id);
        perCat[c.id] = count ?? 0;
      }));
      return {
        posts: posts.count ?? 0,
        comments: comments.count ?? 0,
        likes: (likesTotal.data as unknown as number) ?? 0,
        users: users.count ?? 0,
        perCat,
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
      <div className="mt-4 flex flex-wrap gap-2">
        {cats.map((c) => (
          <span key={c.id} className="chip" style={{ borderColor: `var(--${c.color})` }}>
            <span>{c.emoji}</span> {c.label} · <strong className="ml-1">{data?.perCat?.[c.id] ?? "…"}</strong>
          </span>
        ))}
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

function Settings() {
  const qc = useQueryClient();
  const { data: searchEnabled = false } = useQuery({
    queryKey: ["app-settings", "search_enabled"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "search_enabled").maybeSingle();
      const v = data?.value as any;
      return typeof v === "boolean" ? v : !!v?.enabled;
    },
  });
  const toggle = useMutation({
    mutationFn: async (next: boolean) => {
      const { error } = await supabase.from("app_settings").upsert({ key: "search_enabled", value: next as any });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["app-settings"] }),
    onError: (e: any) => toast.error(e.message),
  });
  return (
    <section className="mb-10">
      <h2 className="font-display text-2xl mb-3 flex items-center gap-2"><Search size={20} /> Settings</h2>
      <div className="card-soft flex items-center justify-between gap-3">
        <div>
          <p className="font-medium">Search bar in The Archive</p>
          <p className="text-sm text-muted-foreground">Lets users search posts by keyword.</p>
        </div>
        <button
          onClick={() => toggle.mutate(!searchEnabled)}
          className={`px-4 py-2 rounded-full text-sm font-medium ${searchEnabled ? "bg-[var(--mint)] text-background" : "bg-secondary text-foreground"}`}
        >
          {searchEnabled ? "On" : "Off"}
        </button>
      </div>
    </section>
  );
}

function Categories() {
  const qc = useQueryClient();
  const cats = useCategories();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [emoji, setEmoji] = useState("✦");
  const [color, setColor] = useState("lilac");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const reset = () => {
    setId(""); setLabel(""); setEmoji("✦"); setColor("lilac");
    setEditing(null); setOpen(false);
  };

  const save = useMutation({
    mutationFn: async () => {
      const cleanId = id.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
      if (!cleanId || !label.trim()) throw new Error("Need an id and label");
      if (editing) {
        const { error } = await supabase.from("categories")
          .update({ label: label.trim(), emoji: emoji.trim() || "✦", color })
          .eq("id", editing.id);
        if (error) throw error;
      } else {
        const max = Math.max(...cats.map((c) => c.sort_order), 0);
        const { error } = await supabase.from("categories").insert({
          id: cleanId, label: label.trim(), emoji: emoji.trim() || "✦", color, sort_order: max + 1,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Updated" : "Category added");
      reset();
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

  const startEdit = (c: Category) => {
    setEditing(c); setId(c.id); setLabel(c.label); setEmoji(c.emoji); setColor(c.color); setOpen(true);
  };

  return (
    <section className="mb-10">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-2xl">Categories</h2>
        <button
          onClick={() => { if (open) reset(); else setOpen(true); }}
          className="btn-ghost text-sm inline-flex items-center gap-1"
        >
          <Plus size={14} /> {open ? "Close" : "Add"}
        </button>
      </div>
      {open && (
        <div className="card-soft mb-3 grid sm:grid-cols-5 gap-2">
          <input
            value={id} onChange={(e) => setId(e.target.value)}
            placeholder="id (e.g. music)"
            disabled={!!editing}
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm disabled:opacity-60"
          />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label"
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
          <input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="emoji" maxLength={2}
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm" />
          <select value={color} onChange={(e) => setColor(e.target.value)}
            className="bg-input border border-border rounded-lg px-3 py-2 text-sm">
            {["pink", "mint", "yellow", "lilac", "peach"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="btn-primary text-sm">
            {save.isPending ? "…" : editing ? "Save" : "Add"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {cats.map((c) => (
          <div key={c.id} className="chip" style={{ borderColor: `var(--${c.color})` }}>
            <span>{c.emoji}</span> {c.label}
            <button
              onClick={() => startEdit(c)}
              className="ml-2 text-muted-foreground hover:text-foreground"
              title="Edit category"
            ><Pencil size={12} /></button>
            <button
              onClick={() => setConfirmId(c.id)}
              className="ml-1 text-muted-foreground hover:text-[var(--pink)]"
              title="Remove category"
            ><Trash2 size={12} /></button>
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

function SuggestionsInbox() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["admin-suggestions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suggestions_admin").select("*")
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("suggestions").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-suggestions"] }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("suggestions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-suggestions"] });
      toast.success("Deleted");
    },
  });

  return (
    <section>
      <h2 className="font-display text-2xl mb-3 flex items-center gap-2"><Sparkles size={20} /> Suggestions inbox</h2>
      <div className="space-y-2">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && items.length === 0 && <p className="text-muted-foreground text-sm">No suggestions yet.</p>}
        {items.map((s: any) => (
          <SuggestionRow key={s.id} s={s} onStatus={(status) => setStatus.mutate({ id: s.id, status })} onDelete={() => del.mutate(s.id)} />
        ))}
      </div>
    </section>
  );
}

function SuggestionRow({ s, onStatus, onDelete }: { s: any; onStatus: (status: string) => void; onDelete: () => void }) {
  const qc = useQueryClient();
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState(s.admin_reply ?? "");

  const send = useMutation({
    mutationFn: async () => {
      const t = reply.trim();
      if (!t) throw new Error("Write a reply first");
      const { error } = await supabase.rpc("admin_reply_suggestion", { _id: s.id, _reply: t });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Reply sent");
      setReplying(false);
      qc.invalidateQueries({ queryKey: ["admin-suggestions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="card-soft">
      <p className="text-sm whitespace-pre-wrap">{s.content}</p>
      {s.admin_reply && !replying && (
        <div className="mt-3 rounded-lg border border-[var(--lilac)]/40 bg-[color-mix(in_oklab,var(--lilac)_15%,var(--card))] p-3">
          <p className="text-xs uppercase tracking-wider text-[var(--lilac)] font-semibold mb-1">Your reply</p>
          <p className="text-sm whitespace-pre-wrap">{s.admin_reply}</p>
        </div>
      )}
      {replying && (
        <div className="mt-3 space-y-2">
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={4}
            maxLength={5000}
            placeholder="Reply to this suggestion…"
            className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary resize-y"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => { setReplying(false); setReply(s.admin_reply ?? ""); }} className="btn-ghost text-sm">Cancel</button>
            <button onClick={() => send.mutate()} disabled={send.isPending} className="btn-primary text-sm disabled:opacity-50">
              {send.isPending ? "Sending…" : "Send reply"}
            </button>
          </div>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })} · {s.status}
        </p>
        <div className="flex items-center gap-2">
          {!replying && (
            <button
              onClick={() => setReplying(true)}
              className="text-xs px-3 py-1 rounded-full border border-border hover:bg-secondary"
            >{s.admin_reply ? "Edit reply" : "Reply"}</button>
          )}
          {s.status !== "done" && (
            <button
              onClick={() => onStatus("done")}
              className="text-xs px-3 py-1 rounded-full border border-border hover:bg-secondary"
            >Mark done</button>
          )}
          <button
            onClick={onDelete}
            className="text-xs px-3 py-1 rounded-full text-muted-foreground hover:text-[var(--pink)]"
          ><Trash2 size={12} /></button>
        </div>
      </div>
    </div>
  );
}

