import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Heart, MessageCircle, CheckCheck } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useEffect } from "react";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications · Unsaid" }] }),
  component: NotifPage,
});

function NotifPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications").select("*")
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const markAll = useMutation({
    mutationFn: async () => {
      await supabase.from("notifications").update({ read: true }).eq("user_id", user!.id).eq("read", false);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.id] }),
  });

  // Auto mark as read on open
  useEffect(() => {
    if (user && items.some((n: any) => !n.read)) {
      markAll.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, user?.id]);

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Notifications</h1>
        <p className="text-muted-foreground mt-2">Sign in to see when people respond to you.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Join</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-24">
      <div className="pt-10 pb-6 flex justify-between items-end">
        <div>
          <h1 className="font-display text-5xl">Notifications</h1>
          <p className="text-muted-foreground mt-1">Hearts and replies — never names.</p>
        </div>
        {items.length > 0 && (
          <button onClick={() => markAll.mutate()} className="btn-ghost inline-flex items-center gap-1 text-sm">
            <CheckCheck size={16} /> Mark read
          </button>
        )}
      </div>

      <div className="space-y-2">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && items.length === 0 && (
          <div className="card-soft text-center py-12">
            <p className="font-display text-3xl">All clear ✦</p>
            <p className="text-muted-foreground mt-2">When someone hearts or comments on your posts, you'll see it here.</p>
          </div>
        )}
        {items.map((n: any) => <NotifRow key={n.id} n={n} />)}
      </div>
    </main>
  );
}

function NotifRow({ n }: { n: any }) {
  const text =
    n.type === "like_post" ? "Someone liked your post" :
    n.type === "like_comment" ? "Someone liked your comment" :
    "Someone commented on your post";
  const icon = n.type === "comment_post" ? <MessageCircle size={18} /> : <Heart size={18} fill="currentColor" />;
  const color = n.type === "comment_post" ? "var(--mint)" : "var(--pink)";

  return (
    <div className={`card-soft !py-3 flex items-center gap-3 ${!n.read ? "ring-1 ring-[var(--pink)]/40" : ""}`}>
      <div
        className="grid place-items-center h-9 w-9 rounded-full"
        style={{ background: `color-mix(in oklab, ${color} 25%, var(--card))`, color }}
      >
        {icon}
      </div>
      <div className="flex-1">
        <p className="text-sm">{text}</p>
        <p className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
        </p>
      </div>
      {!n.read && <span className="h-2 w-2 rounded-full bg-[var(--pink)]" />}
    </div>
  );
}
