import { Link, useRouter } from "@tanstack/react-router";
import { useAuth, signOut } from "@/lib/auth";
import { Bell, Feather, Home, User, LogOut, Shield } from "lucide-react";

export function Header() {
  const { user, isAdmin } = useAuth();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 glass">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground font-display text-2xl shadow-[var(--shadow-glow)] group-hover:rotate-12 transition-transform">
            U
          </div>
          <span className="font-display text-3xl leading-none">Unsaid</span>
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/" icon={<Home size={16} />} label="Home" />
          <NavLink to="/posts" icon={<Feather size={16} />} label="Posts" />
          <NavLink to="/my-posts" icon={<User size={16} />} label="Me" />
          <NavLink to="/notifications" icon={<Bell size={16} />} label="Alerts" />
          {isAdmin && <NavLink to="/admin" icon={<Shield size={16} />} label="Admin" />}
          {user ? (
            <button
              onClick={async () => { await signOut(); router.navigate({ to: "/" }); }}
              className="btn-ghost flex items-center gap-1 text-sm"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          ) : (
            <Link to="/auth" className="btn-primary text-sm">Join</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function NavLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to as any}
      className="px-3 py-2 rounded-full text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center gap-1.5 transition"
      activeProps={{ className: "px-3 py-2 rounded-full text-sm font-medium text-foreground bg-secondary flex items-center gap-1.5" }}
      activeOptions={{ exact: to === "/" }}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}
