import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · Unsaid" },
      { name: "description", content: "Terms and conditions for using Unsaid." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-10 pb-24">
      <h1 className="font-display text-5xl">Terms of Service</h1>
      <p className="text-muted-foreground mt-2">Last updated: May 2026</p>

      <div className="mt-8 space-y-6 text-foreground/90 leading-relaxed">
        <section>
          <h2 className="font-display text-2xl mb-2">Using Unsaid</h2>
          <p>
            Unsaid is a space for people to share thoughts anonymously. By using
            the platform, you agree to use it respectfully and responsibly.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">User Content</h2>
          <p>
            You are responsible for anything you post on Unsaid. Do not post
            content that is abusive, harmful, hateful, or violates others’
            rights.
          </p>
          <p className="mt-2">
            We may remove any content that goes against these guidelines or is
            reported as inappropriate.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Anonymity</h2>
          <p>
            Unsaid is designed to keep users anonymous. However, you should not
            share personal information about yourself or others in your posts.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Moderation</h2>
          <p>
            Content may be reviewed or removed to keep the platform safe.
            Repeated misuse may result in restricted access.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Account Use</h2>
          <p>
            You must use your own Google account to sign in. Do not misuse or
            attempt to access other users’ accounts.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Availability</h2>
          <p>
            Unsaid is a student-led project and may change, be updated, or be
            taken offline at any time.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Changes</h2>
          <p>
            These terms may be updated as the platform evolves.
          </p>
        </section>

        <Link to="/" className="btn-ghost inline-block mt-4">← Back home</Link>
      </div>
    </main>
  );
}
