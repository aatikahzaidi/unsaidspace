import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useCategories, ART_MEDIA_ID } from "@/lib/categories";
import { isMean } from "@/lib/kindness";
import { ModerationWarning } from "@/components/ModerationWarning";
import { useServerFn } from "@tanstack/react-start";
import { moderateText } from "@/lib/moderation.functions";
import { X, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";

const ALLOWED = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

export function ShareModal({ open, onClose, initialCategory }: { open: boolean; onClose: () => void; initialCategory?: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const categories = useCategories();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>(initialCategory && initialCategory !== "all" ? initialCategory : "thoughts");

  // Sync default category when opened from a specific category view
  useEffect(() => {
    if (open && initialCategory && initialCategory !== "all") {
      setCategory(initialCategory);
    }
  }, [open, initialCategory]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleFile = (f: File | null) => {
    if (!f) { setImageFile(null); setImagePreview(null); return; }
    if (!ALLOWED.includes(f.type.toLowerCase())) {
      toast.error("Only PNG, JPG, JPEG, or WEBP allowed");
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      toast.error("Image must be under 8MB");
      return;
    }
    setImageFile(f);
    setImagePreview(URL.createObjectURL(f));
  };

  const [flagged, setFlagged] = useState<{ reason: string; tag?: string } | null>(null);
  const moderate = useServerFn(moderateText);

  const doInsert = async (override: boolean) => {
    if (!user) throw new Error("Sign in to share");
    const t = title.trim(); const c = content.trim();
    if (!t) throw new Error("Add a title");
    if (t.length > 120) throw new Error("Title too long (max 120)");
    if (!c && !imageFile) throw new Error("Write something or attach an image");

    let image_url: string | null = null;
    if (imageFile && category === ART_MEDIA_ID) {
      const ext = imageFile.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("post-images")
        .upload(path, imageFile, { contentType: imageFile.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("post-images").getPublicUrl(path);
      image_url = pub.publicUrl;
    }

    const { data: inserted, error } = await supabase.from("posts").insert({
      user_id: user.id, title: t, content: c, category, image_url,
    }).select("id").single();
    if (error) throw error;
    if (override && inserted) {
      await supabase.rpc("flag_for_review", {
        _post_id: inserted.id, _comment_id: null as any, _reason: flagged?.reason ?? "user override",
      });
    }
  };

  const create = useMutation({
    mutationFn: async () => {
      const combined = `${title}\n\n${content}`;
      // 1) Local keyword sanity check
      if (isMean(combined)) {
        setFlagged({ reason: "harsh language", tag: "post" });
        throw new Error("__flagged__");
      }
      // 2) AI moderation
      const r = await moderate({ data: { text: combined, kind: "post" } });
      if (r.flagged) {
        setFlagged({ reason: r.reason ?? "policy violation", tag: "post" });
        throw new Error("__flagged__");
      }
      await doInsert(false);
    },
    onSuccess: () => {
      toast.success("Posted anonymously ✦");
      setTitle(""); setContent(""); setCategory("thoughts");
      setImageFile(null); setImagePreview(null);
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["my-posts"] });
      onClose();
    },
    onError: (e: any) => { if (e.message !== "__flagged__") toast.error(e.message); },
  });

  const overrideAndPost = useMutation({
    mutationFn: async () => { await doInsert(true); },
    onSuccess: () => {
      toast.success("Posted — admin will review");
      setTitle(""); setContent(""); setCategory("thoughts");
      setImageFile(null); setImagePreview(null);
      setFlagged(null);
      qc.invalidateQueries({ queryKey: ["posts"] });
      onClose();
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="card-soft w-full max-w-lg relative max-h-[90vh] overflow-y-auto">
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
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji}  {c.label}</option>
                ))}
              </select>
            </div>

            {category === ART_MEDIA_ID && (
              <div>
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Attach an image</label>
                <label className="mt-1 flex items-center gap-2 cursor-pointer bg-input border border-dashed border-border rounded-lg px-3 py-3 hover:border-primary transition">
                  <ImagePlus size={18} />
                  <span className="text-sm text-muted-foreground">
                    {imageFile ? imageFile.name : "PNG, JPG, JPEG or WEBP"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {imagePreview && (
                  <img src={imagePreview} alt="preview" className="mt-2 rounded-lg max-h-60 border border-border" />
                )}
              </div>
            )}

            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Your words</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Pour it out…"
                rows={8}
                className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary resize-y min-h-[160px]"
              />
              <div className="text-right text-xs text-muted-foreground">{content.length} chars · no limit</div>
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
      <ModerationWarning
        open={!!flagged}
        flagged={flagged}
        busy={overrideAndPost.isPending}
        onCancel={() => setFlagged(null)}
        onConfirm={() => overrideAndPost.mutate()}
      />
    </div>
  );
}
