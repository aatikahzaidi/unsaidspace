import { createFileRoute, Link } from "@tanstack/react-router";
import { Doodles, Squiggle, HeartDoodle, Star } from "@/components/Doodles";
import { Feather, MessageCircle, Heart, Shield, Users } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Unsaid — anonymous space for students & teens" },
      { name: "description", content: "Share what you couldn't say out loud. Poetry, problems, essays and thoughts — anonymous, judgement-free, made by students for students." },
      { property: "og:title", content: "Unsaid" },
      { property: "og:description", content: "Anonymous community for students & teens." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="relative">
      {/* HERO */}
      <section className="relative overflow-hidden hero-bg">
        <Doodles />
        <div className="relative mx-auto max-w-6xl px-4 pt-20 pb-28 text-center">
          <div className="inline-flex items-center gap-2 mb-6 px-3.5 py-1.5 rounded-full border border-border bg-card text-sm font-medium text-white">
            a safe corner of the internet
          </div>
          <h1 className="font-display text-5xl sm:text-7xl leading-[0.95]">
            Say the things you <br />
            <span className="text-[var(--pink)]">couldn't</span> say
            <Star className="inline-block w-7 h-7 ml-2 text-[var(--yellow)] -translate-y-5" />
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto">
            Unsaid is an anonymous space for students and teens to share what's on
            their mind — poetry, problems, essays, late-night thoughts. No names.
            No judgement. Just people.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/posts" search={{ share: 1 } as any} className="btn-primary inline-flex items-center gap-2">
              <Feather size={18} /> Share something
            </Link>
            <Link to="/posts" className="btn-ghost inline-flex items-center gap-2">
              <MessageCircle size={18} /> Read what others said
            </Link>
          </div>

          <Squiggle className="w-40 mx-auto mt-12 text-[var(--mint)]" />
        </div>
      </section>

      {/* WHAT IS IT */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="font-display text-5xl mb-4">What is <span className="doodle-underline">Unsaid?</span></h2>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Being a student or teenager is loud. There's pressure to perform,
              to fit in, to have it all together. But sometimes the loudest
              things are the ones we never say out loud.
            </p>
            <p className="text-muted-foreground text-lg leading-relaxed mt-4">
              Unsaid is a tiny corner of the internet built by a student, for
              students. You can post anything — a poem you wrote at 2am, a
              problem you're stuck on, an essay you're proud of, or just a
              feeling you can't shake. Everything you post is{" "}
              <span className="text-foreground font-semibold">completely anonymous</span>.
              Others read it and respond — also anonymously — through comments
              and hearts.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Feature color="pink" icon={<Shield />} title="Anonymous" desc="No names, no profiles. Only your words." />
            <Feature color="mint" icon={<Heart />} title="Interact" desc="Hearts on posts and comments — no dislikes." />
            <Feature color="yellow" icon={<Users />} title="By students" desc="Made for teens, by a teen." />
            <Feature color="lilac" icon={<PencilStar />} title="Creative" desc="Thoughts, art, poems, and more." />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="font-display text-5xl text-center mb-12">How it works</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <Step n={1} color="pink" title="Tap share" desc="Pick a category — problem, poetry, essay or thought — give it a title and pour it out." />
          <Step n={2} color="mint" title="Others find it" desc="Posts appear on the feed under their category. Anyone can read and react." />
          <Step n={3} color="yellow" title="Connect, anonymously" desc="People leave comments and hearts. You see notifications when someone responds — never who." />
        </div>
      </section>

      {/* QUICK NAV CARDS */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="font-display text-5xl text-center mb-10">Where do you wanna go?</h2>
        <div className="grid sm:grid-cols-3 gap-5">
          <NavCard to="/posts" color="pink" emoji="✦" title="Posts" sub="Read & share" />
          <NavCard to="/my-posts" color="mint" emoji="✿" title="My Posts" sub="Things you wrote" />
          <NavCard to="/notifications" color="yellow" emoji="♡" title="Notifications" sub="Hearts & replies" />
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-muted-foreground">
        <HeartDoodle className="w-6 h-6 mx-auto text-[var(--pink)]" />
        <p className="mt-2">Unsaid · An Initiative by Aatikah · made with care</p>
        <p className="mt-1 space-x-2">
          <Link to="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">Privacy Policy</Link>
          <span>·</span>
          <Link to="/terms" className="hover:text-foreground underline-offset-4 hover:underline">Terms of Service</Link>
        </p>
      </footer>
    </main>
  );
}

// Hand-drawn pencil-style star doodle
function PencilStar() {
  return (
    <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4 l3 8 8.5 1 -6.5 5.5 2 8.5 -7 -4.5 -7 4.5 2 -8.5 -6.5 -5.5 8.5 -1 z" />
      <path d="M11 7 q1 -1 2 0" opacity="0.7" />
      <path d="M22 24 q1 -1 2 0" opacity="0.5" />
    </svg>
  );
}

function Feature({ color, icon, title, desc }: any) {
  return (
    <div className="card-soft hover:-translate-y-1 transition-transform">
      <div
        className="grid h-10 w-10 place-items-center rounded-full mb-3"
        style={{ background: `var(--${color})`, color: "var(--background)" }}
      >
        {icon}
      </div>
      <div className="font-semibold">{title}</div>
      <div className="text-sm text-muted-foreground mt-1">{desc}</div>
    </div>
  );
}

function Step({ n, color, title, desc }: any) {
  return (
    <div className="card-soft relative">
      <div
        className="absolute -top-5 -left-3 grid h-12 w-12 place-items-center rounded-full font-display text-3xl rotate-[-8deg]"
        style={{ background: `var(--${color})`, color: "var(--background)" }}
      >
        {n}
      </div>
      <div className="font-semibold text-lg mt-3">{title}</div>
      <p className="text-muted-foreground mt-2">{desc}</p>
    </div>
  );
}

function NavCard({ to, color, emoji, title, sub }: any) {
  return (
    <Link
      to={to}
      className="card-soft group relative overflow-hidden hover:-translate-y-1 transition-transform"
    >
      <div
        className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-30 group-hover:scale-150 transition-transform"
        style={{ background: `var(--${color})` }}
      />
      <div className="font-display text-5xl" style={{ color: `var(--${color})` }}>{emoji}</div>
      <div className="mt-2 font-semibold text-xl">{title}</div>
      <div className="text-sm text-muted-foreground">{sub}</div>
    </Link>
  );
}
