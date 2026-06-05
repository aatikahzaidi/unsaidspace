import { useEffect, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, signOut } from "@/lib/auth";
import { Bell, Feather, LogOut, Menu, X, Shield, User, Lightbulb } from "lucide-react";
import iconUrl from "@/assets/unsaid-icon.png";

export function Header() {
  const { user, isAdmin } = useAuth();
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState(false);

  // Unread notifications badge
  const { data: unread = 0 } = useQuery({
    queryKey: ["notif-unread", user?.id],
    enabled: !!user,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user!.id)
        .eq("read", false);
      return count ?? 0;
    },
  });

  // Unread admin reply badge (for the Suggestions link)
  const { data: suggestionUnread = 0 } = useQuery({
    queryKey: ["suggestion-unread", user?.id],
    enabled: !!user && !isAdmin,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count } = await supabase
        .from("suggestions")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user!.id)
        .eq("reply_read", false)
        .not("admin_reply", "is", null);
      return count ?? 0;
    },
  });


  useEffect(() => { setOpenMenu(false); }, [router.state.location.pathname]);

  return (
    <header className="sticky top-0 z-40 glass">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:px-4 py-3">
        <Link to="/" className="flex items-center gap-2 group min-w-0">
          <img src={iconUrl} alt="" className="h-10 w-10 rounded-full shadow-[var(--shadow-glow)] group-hover:rotate-[-6deg] transition-transform" />
          <span className="font-display text-2xl sm:text-3xl leading-none truncate">Unsaid</span>
        </Link>

        {/* DESKTOP NAV */}
        <nav className="hidden md:flex items-center gap-1">
          <NavLink to="/posts" icon={<Feather size={16} />} label="Posts" />
          {user && !isAdmin && <NavLink to="/suggestions" icon={<Lightbulb size={16} />} label="Suggestions" badge={suggestionUnread} />}
          {user && <NavLink to="/my-posts" icon={<User size={16} />} label="Me" />}

          {user && <BellLink unread={unread} />}
          {user && isAdmin && <NavLink to="/admin" icon={<Shield size={16} />} label="Admin" />}
          {user ? (
            <button
              onClick={async () => { await signOut(); router.navigate({ to: "/" }); }}
              className="btn-ghost flex items-center gap-1 text-sm" title="Sign out"
            ><LogOut size={16} /></button>
          ) : (
            <Link to="/auth" className="btn-primary text-sm">Join</Link>
          )}
        </nav>

        {/* MOBILE NAV */}
        <div className="flex md:hidden items-center gap-2">
          <NavLink to="/posts" icon={<Feather size={16} />} label="Posts" compact />
          {user ? (
            <button
              onClick={() => setOpenMenu((o) => !o)}
              className="relative p-2 rounded-full hover:bg-secondary"
              aria-label="Menu"
            >
              {openMenu ? <X size={20} /> : <Menu size={20} />}
              {unread > 0 && !openMenu && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--pink)] ring-2 ring-background" />
              )}
            </button>
          ) : (
            <Link to="/auth" className="btn-primary text-sm !px-3 !py-1.5">Join</Link>
          )}
        </div>
      </div>

      {/* MOBILE MENU PANEL */}
      {openMenu && user && (
        <div className="md:hidden border-t border-border bg-background/95 backdrop-blur">
          <div className="mx-auto max-w-6xl px-4 py-3 flex flex-col gap-1">
            {!isAdmin && <MobileItem to="/suggestions" icon={<Lightbulb size={16} />} label="Suggestions" badge={suggestionUnread} />}
            <MobileItem to="/my-posts" icon={<User size={16} />} label="Me" />
            <MobileItem to="/notifications" icon={<Bell size={16} />} label="Alerts" badge={unread} />
            {isAdmin && <MobileItem to="/admin" icon={<Shield size={16} />} label="Admin" />}
            <button
              onClick={async () => { await signOut(); router.navigate({ to: "/" }); }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary text-left"
            ><LogOut size={16} /> Sign out</button>
          </div>
        </div>
      )}
    </header>
  );
}

function NavLink({ to, icon, label, compact, badge }: { to: string; icon: React.ReactNode; label: string; compact?: boolean; badge?: number }) {
  return (
    <Link
      to={to as any}
      className="px-3 py-2 rounded-full text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center gap-1.5 transition"
      activeProps={{ className: "px-3 py-2 rounded-full text-sm font-medium text-foreground bg-secondary flex items-center gap-1.5" }}
    >
      {icon}
      <span className={compact ? "hidden xs:inline" : ""}>{label}</span>
      {!!badge && badge > 0 && (
        <span className="ml-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-[var(--pink)] text-[10px] font-bold text-background">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}


function BellLink({ unread }: { unread: number }) {
  return (
    <Link
      to="/notifications"
      className="relative px-3 py-2 rounded-full text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center gap-1.5 transition"
      activeProps={{ className: "relative px-3 py-2 rounded-full text-sm font-medium text-foreground bg-secondary flex items-center gap-1.5" }}
    >
      <Bell size={16} />
      <span>Alerts</span>
      {unread > 0 && (
        <span className="ml-0.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-[var(--pink)] text-[10px] font-bold text-background">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

function MobileItem({ to, icon, label, badge }: { to: string; icon: React.ReactNode; label: string; badge?: number }) {
  return (
    <Link
      to={to as any}
      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-secondary"
      activeProps={{ className: "flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-secondary text-foreground" }}
    >
      {icon}
      <span className="flex-1">{label}</span>
      {!!badge && badge > 0 && (
        <span className="min-w-[20px] h-5 px-1.5 grid place-items-center rounded-full bg-[var(--pink)] text-[10px] font-bold text-background">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}
