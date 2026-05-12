import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { catMeta } from "@/lib/categories";
import { isMean } from "@/lib/kindness";
import { Heart, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export type PostRow = {
  id: string;
  user_id: string;
  title: string;
  content: string;
  category: string;
  created_at: string;
};

export function PostCard({ post }: { post: PostRow }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const cat = catMeta(post.category);
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");

  const { data: likes = [] } = useQuery({
    queryKey: ["likes", "post", post.id],
    queryFn: async () => {
      const { data } = await supabase.from("likes").select("user_id").eq("post_id", post.id);
      return data ?? [];
    },
  });

  const { data: comments = [] } = useQuery({
    queryKey: ["comments", post.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("comments").select("*").eq("post_id", post.id)
        .order("created_at", { ascending: true });
      return data ?? [];
    },
    enabled: open,
  });

  const liked = !!user && likes.some((l: any) => l.user_id === user.id);

  const toggleLike = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to react");
      if (liked) {
        await supabase.from("likes").delete().eq("post_id", post.id).eq("user_id", user.id);
      } else {
        await supabase.from("likes").insert({ post_id: post.id, user_id: user.id });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["likes", "post", post.id] }),
    onError: (e: any) => toast.error(e.message),
  });

  const addComment = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to comment");
      const text = comment.trim();
      if (!text) throw new Error("Write something first");
      if (text.length > 1000) throw new Error("Keep it under 1000 chars");
      if (isMean(text)) throw new Error("Be kind ✦ this comment seems mean — try rephrasing");
      const { error } = await supabase.from("comments").insert({
        post_id: post.id, user_id: user.id, content: text,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setComment("");
      qc.invalidateQueries({ queryKey: ["comments", post.id] });
      toast.success("Sent anonymously");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <article className="card-soft relative overflow-hidden">
      <div
        className="absolute top-0 left-0 h-full w-1"
        style={{ background: `var(--${cat.color})` }}
      />
      <div className="flex items-center justify-between gap-3 mb-3">
        <span
          className="chip"
          style={{ background: `color-mix(in oklab, var(--${cat.color}) 25%, var(--card))`, borderColor: `var(--${cat.color})` }}
        >
          <span>{cat.emoji}</span> {cat.label}
        </span>
        <span className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
        </span>
      </div>

      <h3 className="text-xl font-semibold leading-snug">{post.title}</h3>
      <p className="mt-2 whitespace-pre-wrap text-foreground/90">{post.content}</p>

      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={() => toggleLike.mutate()}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition ${
            liked ? "bg-[var(--pink)]/20 border-[var(--pink)] text-[var(--pink)]" : "border-border hover:bg-secondary"
          }`}
        >
          <Heart size={16} fill={liked ? "currentColor" : "none"} />
          <span className="text-sm">{likes.length}</span>
        </button>
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border hover:bg-secondary text-sm"
        >
          <MessageCircle size={16} /> Comments
        </button>
      </div>

      {open && (
        <div className="mt-5 border-t border-border pt-4 space-y-3">
          {comments.map((c: any) => (
            <CommentItem key={c.id} comment={c} />
          ))}
          {comments.length === 0 && (
            <p className="text-sm text-muted-foreground italic">Be the first to say something.</p>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); addComment.mutate(); }}
            className="flex gap-2 mt-3"
          >
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={user ? "Comment anonymously…" : "Sign in to comment"}
              disabled={!user}
              maxLength={1000}
              className="flex-1 bg-input border border-border rounded-full px-4 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!user || addComment.isPending}
              className="btn-primary !py-2 !px-4 disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}

function CommentItem({ comment }: { comment: any }) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: likes = [] } = useQuery({
    queryKey: ["likes", "comment", comment.id],
    queryFn: async () => {
      const { data } = await supabase.from("likes").select("user_id").eq("comment_id", comment.id);
      return data ?? [];
    },
  });

  const liked = !!user && likes.some((l: any) => l.user_id === user.id);
  const toggle = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to react");
      if (liked) {
        await supabase.from("likes").delete().eq("comment_id", comment.id).eq("user_id", user.id);
      } else {
        await supabase.from("likes").insert({ comment_id: comment.id, user_id: user.id });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["likes", "comment", comment.id] }),
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="rounded-lg bg-secondary/50 px-3 py-2 flex items-start justify-between gap-3">
      <div className="flex-1">
        <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
        <p className="text-[10px] text-muted-foreground mt-1">
          anonymous · {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
        </p>
      </div>
      <button
        onClick={() => toggle.mutate()}
        className={`flex items-center gap-1 text-xs ${liked ? "text-[var(--pink)]" : "text-muted-foreground hover:text-foreground"}`}
      >
        <Heart size={14} fill={liked ? "currentColor" : "none"} /> {likes.length}
      </button>
    </div>
  );
}
