import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/suggestions")({
  head: () => ({ meta: [{ title: "Suggestions · Unsaid" }] }),
  component: SuggestionsPage,
});

function SuggestionsPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: mine = [] } = useQuery({
    queryKey: ["my-suggestions", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("suggestions").select("*").eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  // Mark admin replies as read when viewing this page
  useEffect(() => {
    if (!user) return;
    const hasUnread = mine.some((s: any) => s.admin_reply && !s.reply_read);
    if (!hasUnread) return;
    (async () => {
      await supabase.rpc("mark_suggestion_replies_read");
      qc.invalidateQueries({ queryKey: ["my-suggestions", user.id] });
      qc.invalidateQueries({ queryKey: ["suggestion-unread", user.id] });
    })();
  }, [mine, user, qc]);

  if (loading) return <main className="px-4 py-20 text-center text-muted-foreground">…</main>;

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">Suggestions</h1>
        <p className="text-muted-foreground mt-2">Sign in to send anonymous suggestions to the team.</p>
        <Link to="/auth" className="btn-primary inline-block mt-6">Join</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-24">
      <div className="pt-10 pb-4">
        <h1 className="font-display text-5xl">Suggestions</h1>
        <p className="text-muted-foreground mt-2 max-w-prose">
          Got an idea, a complaint, a feature you want, or a category you wish existed?
          Drop it here. Your suggestion is sent anonymously to the admin — your name is
          never attached.
        </p>
      </div>

      <button onClick={() => setOpen(true)} className="btn-primary inline-flex items-center gap-2">
        <Sparkles size={18} /> Write a suggestion
      </button>

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-2xl mb-3">Your suggestions</h2>
          <div className="space-y-2">
            {mine.map((s: any) => (
              <div key={s.id} className="card-soft !py-3">
                <p className="text-sm whitespace-pre-wrap">{s.content}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })} · {s.status}
                </p>
                {s.admin_reply && (
                  <div className="mt-3 rounded-lg border border-[var(--lilac)]/40 bg-[color-mix(in_oklab,var(--lilac)_15%,var(--card))] p-3">
                    <p className="text-xs uppercase tracking-wider text-[var(--lilac)] font-semibold mb-1">
                      Reply from admin
                    </p>
                    <p className="text-sm whitespace-pre-wrap">{s.admin_reply}</p>
                    {s.admin_reply_at && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDistanceToNow(new Date(s.admin_reply_at), { addSuffix: true })}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <SuggestionModal open={open} onClose={() => setOpen(false)} />
    </main>
  );
}

function SuggestionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");

  const send = useMutation({
    mutationFn: async () => {
      const t = text.trim();
      if (!t) throw new Error("Write something first");
      if (t.length > 2000) throw new Error("Keep it under 2000 chars");
      const { error } = await supabase.from("suggestions").insert({
        user_id: user!.id, content: t,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Suggestion sent ✦");
      setText("");
      qc.invalidateQueries({ queryKey: ["my-suggestions"] });
      onClose();
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="card-soft w-full max-w-lg relative" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-3 right-3 p-1 rounded-full hover:bg-secondary"><X size={18} /></button>
        <h2 className="font-display text-3xl">Write a suggestion</h2>
        <p className="text-sm text-muted-foreground mt-1">Goes straight to the admin. Anonymous.</p>
        <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }} className="mt-5 space-y-3">
          <textarea
            value={text} onChange={(e) => setText(e.target.value)}
            placeholder="What's on your mind about Unsaid?"
            rows={6}
            maxLength={2000}
            className="w-full bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary resize-y min-h-[140px]"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={send.isPending} className="btn-primary disabled:opacity-50">
              {send.isPending ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
