import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useCategories, catMeta, ART_MEDIA_ID } from "@/lib/categories";
import { isMean } from "@/lib/kindness";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ReasonModal } from "@/components/ReasonModal";
import { ModerationWarning } from "@/components/ModerationWarning";
import { useServerFn } from "@tanstack/react-start";
import { createComment, editPost, editComment } from "@/lib/posts.functions";
import { Heart, MessageCircle, Send, Trash2, Pin, Pencil, Check } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export type PostRow = {
  id: string;
  is_mine?: boolean;
  title: string;
  content: string;
  category: string;
  created_at: string;
  updated_at?: string | null;
  image_url?: string | null;
  is_pinned?: boolean;
};

const EDIT_GRACE_MS = 2 * 60 * 60 * 1000; // 2hr
function isEdited(created: string, updated?: string | null) {
  if (!updated) return false;
  return new Date(updated).getTime() - new Date(created).getTime() > EDIT_GRACE_MS;
}

function wordCount(s: string) {
  return (s.trim().match(/\S+/g) || []).length;
}
function truncateWords(s: string, n: number) {
  const parts = s.split(/(\s+)/);
  let count = 0;
  let out = "";
  for (const p of parts) {
    if (/^\s+$/.test(p)) { out += p; continue; }
    if (count >= n) break;
    out += p;
    count++;
  }
  return out.trimEnd();
}
const WORD_LIMIT = 120;
const WORD_BUFFER = 20; // only truncate if hiding more than this many words

export function PostCard({ post, defaultOpen = false }: { post: PostRow; defaultOpen?: boolean }) {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const categories = useCategories();
  const cat = catMeta(categories, post.category);
  const callCreateComment = useServerFn(createComment);
  const callEditPost = useServerFn(editPost);
  const callEditComment = useServerFn(editComment);

  const [open, setOpen] = useState(defaultOpen);
  const [comment, setComment] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adminReason, setAdminReason] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(post.title);
  const [editContent, setEditContent] = useState(post.content);
  const [editCategory, setEditCategory] = useState(post.category);
  const [expanded, setExpanded] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string } | null>(null);
  const [flagged, setFlagged] = useState<{ reason: string; tag?: string } | null>(null);
  const [pendingComment, setPendingComment] = useState<{ text: string; parentId: string | null } | null>(null);
  const [pendingEdit, setPendingEdit] = useState<{ title: string; content: string; category: string } | null>(null);

  const isOwner = !!user && user.id === post.user_id;
  const canDeletePost = isOwner || isAdmin;
  const canEditPost = isOwner || isAdmin;

  const { data: likeInfo = { cnt: 0, liked: false } } = useQuery({
    queryKey: ["likes", "post", post.id, user?.id ?? "anon"],
    queryFn: async () => {
      const { data } = await supabase.rpc("like_summary", { _post_id: post.id, _comment_id: null as any });
      const row = Array.isArray(data) ? data[0] : data;
      return { cnt: (row?.cnt as number) ?? 0, liked: !!row?.liked };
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
  });

  const commentsCount = comments.length;

  const liked = likeInfo.liked;
  const likesCount = likeInfo.cnt;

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

  const submitComment = async (text: string, parentId: string | null = null, override = false) => {
    if (!user) { toast.error("Sign in to comment"); return; }
    if (text.length > 1000) { toast.error("Keep it under 1000 chars"); return; }
    if (!override && isMean(text)) {
      setPendingComment({ text, parentId });
      setFlagged({ reason: "harsh language", tag: "comment" });
      return;
    }
    try {
      const res = await callCreateComment({
        data: { post_id: post.id, content: text, parent_comment_id: parentId, override },
      });
      if (!res.ok) {
        setPendingComment({ text, parentId });
        setFlagged({ reason: res.reason ?? "policy violation", tag: "comment" });
        return;
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not send");
      return;
    }
    setComment("");
    setReplyTo(null);
    setPendingComment(null);
    setFlagged(null);
    qc.invalidateQueries({ queryKey: ["comments", post.id] });
    toast.success(override ? "Sent — admin will review" : "Sent anonymously");
  };

  const ownDelete = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("posts").delete().eq("id", post.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      setConfirmDelete(false);
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["my-posts"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const adminDelete = useMutation({
    mutationFn: async (reason: string) => {
      const { error } = await supabase.rpc("admin_remove_with_reason", {
        _post_id: post.id, _comment_id: null as any, _reason: reason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      setAdminReason(false);
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const submitEdit = async (title: string, content: string, category: string, override = false) => {
    if (!title) { toast.error("Title can't be empty"); return; }
    try {
      const res = await callEditPost({ data: { post_id: post.id, title, content, category, override } });
      if (!res.ok) {
        setPendingEdit({ title, content, category });
        setFlagged({ reason: res.reason ?? "policy violation", tag: "post" });
        return;
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save");
      return;
    }
    setEditing(false);
    setPendingEdit(null);
    setFlagged(null);
    toast.success(override ? "Updated — admin will review" : "Updated");
    qc.invalidateQueries({ queryKey: ["posts"] });
    qc.invalidateQueries({ queryKey: ["my-posts"] });
  };

  const togglePin = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("posts")
        .update({ is_pinned: !post.is_pinned, pinned_at: !post.is_pinned ? new Date().toISOString() : null })
        .eq("id", post.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      toast.success(post.is_pinned ? "Unpinned" : "Pinned ✦");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const handleDeleteClick = () => {
    if (isAdmin && !isOwner) setAdminReason(true);
    else setConfirmDelete(true);
  };

  const isArtMedia = post.category === ART_MEDIA_ID;
  const edited = isEdited(post.created_at, post.updated_at);

  return (
    <article className="card-soft relative overflow-hidden">
      <div
        className="absolute top-0 left-0 h-full w-1"
        style={{ background: `var(--${cat.color})` }}
      />
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="chip"
            style={{ background: `color-mix(in oklab, var(--${cat.color}) 25%, var(--card))`, borderColor: `var(--${cat.color})` }}
          >
            <span>{cat.emoji}</span> {cat.label}
          </span>
          {post.is_pinned && (
            <span className="chip" style={{ background: `color-mix(in oklab, var(--yellow) 25%, var(--card))`, borderColor: "var(--yellow)" }}>
              <Pin size={12} /> Pinned
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
            {edited && <span className="ml-1 italic opacity-70">· edited</span>}
          </span>
          {isAdmin && (
            <button
              onClick={() => togglePin.mutate()}
              title={post.is_pinned ? "Unpin" : "Pin"}
              className={`p-1.5 rounded-full hover:bg-secondary transition ${post.is_pinned ? "text-[var(--yellow)]" : "text-muted-foreground"}`}
            >
              <Pin size={14} />
            </button>
          )}
          {canEditPost && !editing && (
            <button
              onClick={() => { setEditTitle(post.title); setEditContent(post.content); setEditCategory(post.category); setEditing(true); }}
              title="Edit post"
              className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition"
            >
              <Pencil size={14} />
            </button>
          )}
          {canDeletePost && (
            <button
              onClick={handleDeleteClick}
              title="Delete post"
              className="p-1.5 rounded-full text-muted-foreground hover:text-[var(--pink)] hover:bg-secondary transition"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-3">
          <input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={120}
            className="w-full bg-input border border-border rounded-lg px-3 py-2 text-lg font-semibold focus:outline-none focus:border-primary"
          />
          <div>
            <label className="text-xs uppercase tracking-wider text-muted-foreground">Category</label>
            <select
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value)}
              className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.emoji}  {c.label}</option>
              ))}
            </select>
          </div>
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={6}
            className="w-full bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary resize-y"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(false)} className="btn-ghost">Cancel</button>
            <button onClick={() => submitEdit(editTitle.trim(), editContent.trim(), editCategory)} className="btn-primary disabled:opacity-50">
              <Check size={16} className="inline -mt-0.5 mr-1" /> Save
            </button>
          </div>
        </div>
      ) : (
        <>
          <h3 className="text-xl font-semibold leading-snug">{post.title}</h3>
          <PostBody content={post.content} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
          {post.image_url && (
            <img
              src={post.image_url}
              alt={post.title}
              className={isArtMedia
                ? "mt-3 rounded-lg w-full max-w-md sm:max-w-lg h-auto border border-border"
                : "mt-3 rounded-lg max-h-72 sm:max-h-80 w-auto border border-border"}
              loading="lazy"
            />
          )}
        </>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={() => toggleLike.mutate()}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition ${
            liked ? "bg-[var(--pink)]/20 border-[var(--pink)] text-[var(--pink)]" : "border-border hover:bg-secondary"
          }`}
        >
          <Heart size={16} fill={liked ? "currentColor" : "none"} />
          <span className="text-sm">{likesCount}</span>
        </button>
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border hover:bg-secondary text-sm"
        >
          <MessageCircle size={16} /> Comments ({commentsCount})
        </button>
      </div>

      {open && (
        <div className="mt-5 border-t border-border pt-4 space-y-3">
          <CommentTree
            comments={comments}
            postOwnerId={post.user_id}
            postId={post.id}
            onReply={(id) => setReplyTo({ id })}
          />
          {comments.length === 0 && (
            <p className="text-sm text-muted-foreground italic">Be the first to say something.</p>
          )}
          {replyTo && (
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              Replying to a comment
              <button onClick={() => setReplyTo(null)} className="text-[var(--pink)] hover:underline">cancel</button>
            </div>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); const t = comment.trim(); if (t) submitComment(t, replyTo?.id ?? null); }}
            className="flex gap-2 mt-3"
          >
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={user ? (replyTo ? "Write your reply…" : "Comment anonymously…") : "Sign in to comment"}
              disabled={!user}
              maxLength={1000}
              className="flex-1 bg-input border border-border rounded-full px-4 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!user}
              className="btn-primary !py-2 !px-4 disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmDelete}
        busy={ownDelete.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => ownDelete.mutate()}
      />
      <ReasonModal
        open={adminReason}
        busy={adminDelete.isPending}
        onCancel={() => setAdminReason(false)}
        onConfirm={(reason) => adminDelete.mutate(reason)}
      />
      <ModerationWarning
        open={!!flagged && (!!pendingComment || !!pendingEdit)}
        flagged={flagged}
        onCancel={() => { setFlagged(null); setPendingComment(null); setPendingEdit(null); }}
        onConfirm={() => {
          if (pendingComment) submitComment(pendingComment.text, pendingComment.parentId, true);
          else if (pendingEdit) submitEdit(pendingEdit.title, pendingEdit.content, pendingEdit.category, true);
        }}
      />
    </article>
  );
}

function PostBody({ content, expanded, onToggle }: { content: string; expanded: boolean; onToggle: () => void }) {
  const total = wordCount(content);
  const shouldTruncate = total > WORD_LIMIT + WORD_BUFFER;
  if (!shouldTruncate || expanded) {
    return (
      <>
        <p className="mt-2 whitespace-pre-wrap text-foreground/90">{content}</p>
        {shouldTruncate && (
          <button onClick={onToggle} className="mt-1 text-sm text-[var(--pink)] hover:underline">Show less</button>
        )}
      </>
    );
  }
  return (
    <>
      <p className="mt-2 whitespace-pre-wrap text-foreground/90">
        {truncateWords(content, WORD_LIMIT)}<span className="text-muted-foreground">… </span>
      </p>
      <button onClick={onToggle} className="mt-1 text-sm text-[var(--pink)] hover:underline">Show more</button>
    </>
  );
}

function CommentTree({ comments, postOwnerId, postId, onReply }: { comments: any[]; postOwnerId: string; postId: string; onReply: (parentId: string) => void }) {
  const byParent = new Map<string | null, any[]>();
  for (const c of comments) {
    const k = (c.parent_comment_id ?? null) as string | null;
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k)!.push(c);
  }
  const render = (parentId: string | null, depth: number): React.ReactNode => {
    const list = byParent.get(parentId) ?? [];
    return list.map((c) => (
      <div key={c.id} className={depth > 0 ? "ml-6 border-l border-border pl-3" : ""}>
        <CommentItem comment={c} postOwnerId={postOwnerId} postId={postId} onReply={() => onReply(c.id)} />
        {render(c.id, depth + 1)}
      </div>
    ));
  };
  return <>{render(null, 0)}</>;
}

function CommentItem({ comment, postOwnerId, postId, onReply }: { comment: any; postOwnerId: string; postId: string; onReply?: () => void }) {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adminReason, setAdminReason] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.content);

  const isCommentAuthor = !!user && user.id === comment.user_id;
  const isPostOwner = !!user && user.id === postOwnerId;
  const canDelete = isCommentAuthor || isPostOwner || isAdmin;
  const canEdit = isCommentAuthor;
  const edited = isEdited(comment.created_at, comment.updated_at);

  const callEditCommentFn = useServerFn(editComment);
  const [pendingEditTxt, setPendingEditTxt] = useState<string | null>(null);
  const [editFlagged, setEditFlagged] = useState<{ reason: string; tag?: string } | null>(null);

  const { data: likeInfo = { cnt: 0, liked: false } } = useQuery({
    queryKey: ["likes", "comment", comment.id, user?.id ?? "anon"],
    queryFn: async () => {
      const { data } = await supabase.rpc("like_summary", { _post_id: null as any, _comment_id: comment.id });
      const row = Array.isArray(data) ? data[0] : data;
      return { cnt: (row?.cnt as number) ?? 0, liked: !!row?.liked };
    },
  });

  const liked = likeInfo.liked;
  const likesCount = likeInfo.cnt;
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

  const ownDel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("comments").delete().eq("id", comment.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Comment deleted");
      setConfirmDelete(false);
      qc.invalidateQueries({ queryKey: ["comments", postId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const adminDel = useMutation({
    mutationFn: async (reason: string) => {
      const { error } = await supabase.rpc("admin_remove_with_reason", {
        _post_id: null as any, _comment_id: comment.id, _reason: reason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      setAdminReason(false);
      qc.invalidateQueries({ queryKey: ["comments", postId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const submitEdit = async (content: string, override = false) => {
    if (!content) { toast.error("Empty"); return; }
    try {
      const res = await callEditCommentFn({ data: { comment_id: comment.id, content, override } });
      if (!res.ok) {
        setPendingEditTxt(content);
        setEditFlagged({ reason: res.reason ?? "policy violation", tag: "comment" });
        return;
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save");
      return;
    }
    setEditing(false);
    setPendingEditTxt(null);
    setEditFlagged(null);
    qc.invalidateQueries({ queryKey: ["comments", postId] });
  };

  const handleDeleteClick = () => {
    if (isAdmin && !isCommentAuthor) setAdminReason(true);
    else setConfirmDelete(true);
  };

  return (
    <div className="rounded-lg bg-secondary/50 px-3 py-2 flex items-start justify-between gap-3">
      <div className="flex-1">
        {editing ? (
          <div className="space-y-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={1000}
              className="w-full bg-input border border-border rounded px-2 py-1 text-sm focus:outline-none focus:border-primary resize-y"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setEditing(false); setText(comment.content); }} className="text-xs text-muted-foreground">Cancel</button>
              <button onClick={() => submitEdit(text.trim())} className="text-xs text-primary font-semibold">Save</button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
            <p className="text-[10px] text-muted-foreground mt-1">
              anonymous · {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
              {edited && <span className="ml-1 italic">· edited</span>}
            </p>
          </>
        )}
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => toggle.mutate()}
          className={`flex items-center gap-1 text-xs ${liked ? "text-[var(--pink)]" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Heart size={14} fill={liked ? "currentColor" : "none"} /> {likesCount}
        </button>
        {onReply && !editing && (
          <button onClick={onReply} title="Reply" className="p-1 rounded text-muted-foreground hover:text-foreground text-xs">Reply</button>
        )}
        {canEdit && !editing && (
          <button
            onClick={() => setEditing(true)}
            title="Edit"
            className="p-1 rounded text-muted-foreground hover:text-foreground"
          >
            <Pencil size={12} />
          </button>
        )}
        {canDelete && (
          <button
            onClick={handleDeleteClick}
            title="Delete comment"
            className="p-1 rounded text-muted-foreground hover:text-[var(--pink)]"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
      <ConfirmModal
        open={confirmDelete}
        busy={ownDel.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => ownDel.mutate()}
      />
      <ReasonModal
        open={adminReason}
        busy={adminDel.isPending}
        onCancel={() => setAdminReason(false)}
        onConfirm={(reason) => adminDel.mutate(reason)}
      />
      <ModerationWarning
        open={!!editFlagged && !!pendingEditTxt}
        flagged={editFlagged}
        onCancel={() => { setEditFlagged(null); setPendingEditTxt(null); }}
        onConfirm={() => { if (pendingEditTxt) submitEdit(pendingEditTxt, true); }}
      />
    </div>
  );
}
