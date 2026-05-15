import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Join Unsaid" }] }),
  component: AuthPage,
});

function AuthPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (user) {
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-4xl">You're in ✦</h1>
        <p className="text-muted-foreground mt-2">Your identity stays private to everyone but you.</p>
        <Link to="/posts" className="btn-primary inline-block mt-6">Go to The Archive</Link>
      </main>
    );
  }

  const signInGoogle = async () => {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/posts`,
        extraParams: { prompt: "select_account" },
      });
      if (result.error) {
        toast.error(result.error.message ?? "Couldn't sign in");
        setBusy(false);
        return;
      }
      if (result.redirected) return;
      router.navigate({ to: "/posts" });
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't sign in");
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="card-soft">
        <h1 className="font-display text-4xl text-center">Join Unsaid</h1>
        <p className="text-center text-muted-foreground text-sm mt-1">
          Anonymous on every post. Always.
        </p>

        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            onClick={signInGoogle}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-3 bg-white text-[#1a1a1a] rounded-full px-5 py-3 font-medium hover:opacity-95 transition disabled:opacity-60"
          >
            <GoogleMark />
            {busy ? "Opening Google…" : "Continue with Google"}
          </button>
          <p className="text-[11px] text-muted-foreground leading-snug px-2 text-center">
            We never send notifications or emails to your address — it's only used
            to sign you back in. Nothing about your Google account is ever shown
            on your posts or comments.
          </p>
        </div>
      </div>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.32A9 9 0 0 0 9 18z"/>
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l3.01-2.32z"/>
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.96L3.97 7.28C4.68 5.16 6.66 3.58 9 3.58z"/>
    </svg>
  );
}
