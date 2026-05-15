import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · Unsaid" },
      { name: "description", content: "How Unsaid handles your data — anonymous, private, never shared." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-10 pb-24">
      <h1 className="font-display text-5xl">Privacy Policy</h1>
      <p className="text-muted-foreground mt-2">Last updated: May 2026</p>

      <div className="mt-8 space-y-6 text-foreground/90 leading-relaxed">
        <section>
          <h2 className="font-display text-2xl mb-2">How you sign in</h2>
          <p>
            Unsaid only supports signing in with a Google account. We use Google
            sign-in so you don't have to remember a password and so we can keep
            your account safe.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">What we store</h2>
          <p>
            When you sign in, we receive basic account information from Google
            (your account ID and email address) so we can recognise you the next
            time you come back. That's it — no contacts, no Drive, nothing else.
          </p>
          <p className="mt-2">
            Your name and email are <span className="font-semibold">never</span>{" "}
            shown on your posts or comments. Everything you publish on Unsaid
            appears anonymously.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">What we don't do</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>We do not sell your data.</li>
            <li>We do not share your personal information with third parties.</li>
            <li>We do not send you marketing emails or notifications.</li>
            <li>We do not show your identity to other users.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Your content</h2>
          <p>
            Posts, comments and hearts you create are stored so the community
            can read and react to them. You can delete your own posts and
            comments at any time, and you can delete your whole account from
            the "Me" page — that removes everything you've shared.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl mb-2">Questions</h2>
          <p>
            Unsaid is a small initiative by Aatikah. If you have a privacy
            question or want your data removed, reach out and it'll be handled
            quickly.
          </p>
        </section>

        <Link to="/" className="btn-ghost inline-block mt-4">← Back home</Link>
      </div>
    </main>
  );
}
