import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, signOut } from "@/lib/auth";
import { PostCard, type PostRow } from "@/components/PostCard";
import { ConfirmModal } from "@/components/ConfirmModal";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/my-posts")({
  head: () => ({ meta: [{ title: "Me · Unsaid" }] }),
  component: MyPage,
});

function MyPage() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<"posts" | "comments">("posts");
  const [confirmDel, setConfirmDel] = useState(false);

  const { data: posts = [], isLoading: lp } = useQuery({
    queryKey: ["my-posts", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("posts").select("*").eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data ?? []) as PostRow[];
    },
  });

  const { data: comments = [], isLoading: lc } = useQuery({
    queryKey: ["my-comments", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select("id, content, created_at, post_id, posts(title)")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const deleteAccount = useMutation({
    mutationFn: async () => {
      // Wipe content (RLS allows users to delete their own rows)
      await supabase.from("likes").delete().eq("user_id", user!.id);
      await supabase.from("comments").delete().eq("user_id", user!.id);
      await supabase.from("posts").delete().eq("user_id", user!.id);
      await supabase.from("suggestions").delete().eq("user_id", user!.id);
      await supabase.from("notifications").delete().eq("user_id", user!.id);
      await signOut();
    },
    onSuccess: () => {
      toast.success("Your data has been removed.");
      setConfirmDel(false);
      window.location.href = "/";
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Your private corner</h1>
        <p className="text-muted-foreground mt-2">Sign in to see what you've shared.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Join</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-24">
      <div className="pt-10 pb-4 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-5xl">Me</h1>
          <p className="text-muted-foreground mt-1">Only you can see this list.</p>
        </div>
        <button
          onClick={() => setConfirmDel(true)}
          className="text-xs text-muted-foreground hover:text-[var(--pink)] underline underline-offset-4"
        >
          Delete account
        </button>
      </div>

      <div className="flex gap-2 mb-6">
        <Tab active={tab === "posts"} onClick={() => setTab("posts")}>My posts</Tab>
        <Tab active={tab === "comments"} onClick={() => setTab("comments")}>My comments</Tab>
      </div>

      {tab === "posts" && (
        <div className="space-y-4">
          {lp && <p className="text-muted-foreground">Loading…</p>}
          {!lp && posts.length === 0 && (
            <div className="card-soft text-center py-12">
              <p className="font-display text-3xl">Nothing yet</p>
              <p className="text-muted-foreground mt-2">Head to The Archive and share your first thought.</p>
              <Link to="/posts" className="btn-primary inline-block mt-4">Go share</Link>
            </div>
          )}
          {posts.map((p) => <PostCard key={p.id} post={p} />)}
        </div>
      )}

      {tab === "comments" && (
        <div className="space-y-2">
          {lc && <p className="text-muted-foreground">Loading…</p>}
          {!lc && comments.length === 0 && (
            <div className="card-soft text-center py-12">
              <p className="font-display text-3xl">No comments yet</p>
              <p className="text-muted-foreground mt-2">When you reply to posts, they show up here.</p>
            </div>
          )}
          {comments.map((c: any) => (
            <Link
              key={c.id}
              to="/posts"
              className="block card-soft !py-3 hover:-translate-y-[1px] transition"
            >
              <p className="text-sm whitespace-pre-wrap">{c.content}</p>
              <p className="text-xs text-muted-foreground mt-1">
                on "{c.posts?.title ?? "a post"}" · {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
              </p>
            </Link>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmDel}
        busy={deleteAccount.isPending}
        message="Delete your account? Everything you've posted, commented, liked and submitted will be removed. This can't be undone."
        confirmLabel="Delete everything"
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => deleteAccount.mutate()}
      />
    </main>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium transition ${
        active ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]" : "bg-secondary text-muted-foreground hover:text-foreground"
      }`}
    >{children}</button>
  );
}
