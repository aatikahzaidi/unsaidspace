import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Heart, MessageCircle, Pin, ShieldAlert, Sparkles, Flag, Reply } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PostCard, type PostRow } from "@/components/PostCard";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Alerts · Unsaid" }] }),
  component: NotifPage,
});

function NotifPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [openPostId, setOpenPostId] = useState<string | null>(null);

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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
      qc.invalidateQueries({ queryKey: ["notif-unread", user?.id] });
    },
  });

  useEffect(() => {
    if (user && items.some((n: any) => !n.read)) markAll.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, user?.id]);

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Alerts</h1>
        <p className="text-muted-foreground mt-2">Sign in to see when people respond to you.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Join</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-24">
      <div className="pt-10 pb-6">
        <h1 className="font-display text-5xl">Alerts</h1>
        <p className="text-muted-foreground mt-1">Hearts, replies and updates — never names.</p>
      </div>

      <div className="space-y-2">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && items.length === 0 && (
          <div className="card-soft text-center py-12">
            <p className="font-display text-3xl">All clear</p>
            <p className="text-muted-foreground mt-2">When someone hearts or comments on your posts, you'll see it here.</p>
          </div>
        )}
        {items.map((n: any) => (
          <NotifRow key={n.id} n={n} onOpenPost={(id) => setOpenPostId(id)} />
        ))}
      </div>

      <PostModal postId={openPostId} onClose={() => setOpenPostId(null)} />
    </main>
  );
}

function NotifRow({ n, onOpenPost }: { n: any; onOpenPost: (id: string) => void }) {
  const count = n.count ?? 1;
  let text = "";
  let icon: React.ReactNode = <Heart size={18} fill="currentColor" />;
  let color = "var(--pink)";

  switch (n.type) {
    case "like_post_group":
    case "like_post":
      text = count > 1 ? `${count} people liked your post` : "Someone liked your post";
      break;
    case "like_comment_group":
    case "like_comment":
      text = count > 1 ? `${count} people liked your comment` : "Someone liked your comment";
      break;
    case "comment_post":
      text = "Someone commented on your post";
      icon = <MessageCircle size={18} />;
      color = "var(--mint)";
      break;
    case "reply_comment":
      text = "Someone replied to your comment";
      icon = <Reply size={18} />;
      color = "var(--mint)";
      break;
    case "pinned":
      text = "An admin pinned your post ✦";
      icon = <Pin size={18} />;
      color = "var(--yellow)";
      break;
    case "removed":
    case "removed_post":
      text = `Your post was removed by an admin${n.reason ? `: ${n.reason}` : ""}`;
      icon = <ShieldAlert size={18} />;
      color = "var(--peach)";
      break;
    case "removed_comment":
      text = `Your comment was removed by an admin${n.reason ? `: ${n.reason}` : ""}`;
      icon = <ShieldAlert size={18} />;
      color = "var(--peach)";
      break;
    case "suggestion":
      text = "New suggestion from a user";
      icon = <Sparkles size={18} />;
      color = "var(--lilac)";
      break;
    case "flagged":
    case "flagged_post":
    case "flagged_comment":
      text = "Content flagged for your review";
      icon = <Flag size={18} />;
      color = "var(--peach)";
      break;
    default:
      text = "New activity";
  }

  const clickable = !!n.post_id;
  return (
    <div
      onClick={() => clickable && onOpenPost(n.post_id)}
      className={`card-soft !py-3 flex items-center gap-3 ${!n.read ? "ring-1 ring-[var(--pink)]/40" : ""} ${clickable ? "cursor-pointer hover:bg-secondary/30" : ""}`}
    >
      <div
        className="grid place-items-center h-9 w-9 rounded-full shrink-0"
        style={{ background: `color-mix(in oklab, ${color} 25%, var(--card))`, color }}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm">{text}</p>
        <p className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
        </p>
      </div>
      {!n.read && <span className="h-2 w-2 rounded-full bg-[var(--pink)] shrink-0" />}
    </div>
  );
}

function PostModal({ postId, onClose }: { postId: string | null; onClose: () => void }) {
  const { data: post, isLoading } = useQuery({
    queryKey: ["post-single", postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await supabase.from("posts_public").select("*").eq("id", postId!).maybeSingle();
      if (error) throw error;
      return data as PostRow | null;
    },
  });

  return (
    <Dialog open={!!postId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogTitle className="sr-only">Post</DialogTitle>
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && !post && <p className="text-muted-foreground">This post is no longer available.</p>}
        {post && <PostCard post={post} defaultOpen />}
      </DialogContent>
    </Dialog>
  );
}
