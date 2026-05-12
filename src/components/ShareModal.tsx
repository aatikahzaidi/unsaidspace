import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CATEGORIES } from "@/lib/categories";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";

export function ShareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>("thoughts");

  const create = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to share");
      const t = title.trim(); const c = content.trim();
      if (!t) throw new Error("Add a title");
      if (t.length > 120) throw new Error("Title too long (max 120)");
      if (!c) throw new Error("Write something");
      if (c.length > 5000) throw new Error("Post too long (max 5000)");
      const { error } = await supabase.from("posts").insert({
        user_id: user.id, title: t, content: c, category,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Posted anonymously ✦");
      setTitle(""); setContent(""); setCategory("thoughts");
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["my-posts"] });
      onClose();
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="card-soft w-full max-w-lg relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-secondary"
        ><X size={18} /></button>
        <h2 className="font-display text-3xl">Share something</h2>
        <p className="text-sm text-muted-foreground mt-1">No names attached. Promise.</p>

        {!user ? (
          <div className="mt-6 text-center">
            <p className="text-muted-foreground">You need a quick anonymous account to post.</p>
            <Link to="/auth" onClick={onClose} className="btn-primary inline-block mt-4">Join in 10 sec</Link>
          </div>
        ) : (
          <form
            onSubmit={(e) => { e.preventDefault(); create.mutate(); }}
            className="mt-5 space-y-4"
          >
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What is this about?"
                maxLength={120}
                className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji}  {c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Your words</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Pour it out…"
                rows={6}
                maxLength={5000}
                className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary resize-none"
              />
              <div className="text-right text-xs text-muted-foreground">{content.length}/5000</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
              <button type="submit" disabled={create.isPending} className="btn-primary disabled:opacity-50">
                {create.isPending ? "Posting…" : "Share"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
