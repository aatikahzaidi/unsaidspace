import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Join Unsaid" }] }),
  component: AuthPage,
});

const schema = z.object({
  email: z.string().trim().email("Invalid email").max(255),
  password: z.string().min(1, "Enter a password").max(72),
});

function AuthPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">You're in ✦</h1>
        <p className="text-muted-foreground mt-2">Your identity stays private to everyone but you.</p>
        <Link to="/posts" className="btn-primary inline-block mt-6">Go to the feed</Link>
      </main>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: { emailRedirectTo: `${window.location.origin}/posts` },
        });
        if (error) throw error;
        toast.success("Welcome to Unsaid!");
      } else {
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) throw error;
        toast.success("Welcome back");
      }
      router.navigate({ to: "/posts" });
    } catch (err: any) {
      toast.error(err.message);
    } finally { setBusy(false); }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="card-soft">
        <h1 className="font-display text-4xl text-center">
          {mode === "signup" ? "Join Unsaid" : "Welcome back"}
        </h1>
        <p className="text-center text-muted-foreground text-sm mt-1">
          Your identity stays anonymous on every post and comment.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <div>
            <input
              type="email" placeholder="email"
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
            />
            <p className="mt-1.5 text-[11px] text-muted-foreground leading-snug px-1">
              ✦ We only ask for your email so you can log back in and see <em>your</em> posts,
              notifications, and comments. It's never shown anywhere on the site — not on your
              posts, not to other users, not in comments.
            </p>
          </div>
          <input
            type="password" placeholder="password (anything works)"
            value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-input border border-border rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
          />
          <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">
            {busy ? "…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>
        <button
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
          className="mt-4 text-sm text-muted-foreground hover:text-foreground w-full text-center"
        >
          {mode === "signup" ? "Already here? Sign in" : "New? Create an account"}
        </button>
      </div>
    </main>
  );
}
