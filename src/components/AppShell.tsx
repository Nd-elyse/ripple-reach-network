import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Home,
  Search,
  MessageCircle,
  Bell,
  PlusSquare,
  User,
  BarChart3,
  Shield,
  LogOut,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "./UserAvatar";
import { Button } from "@/components/ui/button";

export function AppShell() {
  const { profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: unread = 0 } = useQuery({
    queryKey: ["unread-notifs", profile?.id],
    enabled: !!profile,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!profile) return 0;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", profile.id)
        .eq("is_read", false);
      return count ?? 0;
    },
  });

  const handleSignOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  };

  const items = [
    { to: "/feed", label: "Home", icon: Home },
    { to: "/explore", label: "Explore", icon: Search },
    { to: "/create", label: "Create", icon: PlusSquare },
    { to: "/messages", label: "Messages", icon: MessageCircle },
    { to: "/notifications", label: "Notifications", icon: Bell, badge: unread },
    { to: "/dashboard", label: "Marketing", icon: BarChart3 },
  ] as const;

  const linkCls =
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors";
  const activeCls = "bg-accent text-accent-foreground";

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r bg-sidebar p-4 md:flex">
        <Link to="/feed" className="mb-8 flex items-center gap-2 px-2">
          <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl font-display text-lg font-bold text-primary-foreground">
            S
          </span>
          <span className="font-display text-xl font-bold">
            Social<span className="text-primary">Pro</span>
          </span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => (
            <Link key={i.to} to={i.to} className={linkCls} activeProps={{ className: activeCls }}>
              <i.icon className="h-5 w-5" />
              {i.label}
              {"badge" in i && i.badge > 0 && (
                <span className="ml-auto rounded-full bg-primary px-2 text-xs text-primary-foreground">
                  {i.badge}
                </span>
              )}
            </Link>
          ))}
          {profile && (
            <Link
              to="/u/$username"
              params={{ username: profile.username }}
              className={linkCls}
              activeProps={{ className: activeCls }}
            >
              <User className="h-5 w-5" />
              Profile
            </Link>
          )}
          {isAdmin && (
            <Link to="/admin" className={linkCls} activeProps={{ className: activeCls }}>
              <Shield className="h-5 w-5" />
              Admin
            </Link>
          )}
        </nav>
        {profile && (
          <div className="flex items-center gap-2 rounded-xl border p-2">
            <UserAvatar profile={profile} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{profile.full_name}</p>
              <p className="truncate text-xs text-muted-foreground">@{profile.username}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out" title="Sign out" className="text-muted-foreground hover:text-foreground">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        )}
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur md:hidden">
        <span className="font-display text-lg font-bold">
          Social<span className="text-primary">Pro</span>
        </span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild><Link to="/dashboard" aria-label="Marketing" title="Marketing"><BarChart3 /></Link></Button>
          {isAdmin && <Button variant="ghost" size="icon" asChild><Link to="/admin" aria-label="Admin" title="Admin"><Shield /></Link></Button>}
          <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out" title="Sign out"><LogOut className="text-muted-foreground" /></Button>
        </div>
      </header>

      <main className="pb-20 md:ml-60 md:pb-0">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t bg-background py-2 md:hidden">
        {items.slice(0, 5).map((i) => (
          <Link key={i.to} to={i.to} aria-label={i.label} title={i.label} className="p-2 text-muted-foreground" activeProps={{ className: "text-primary" }}>
            <i.icon className="h-6 w-6" />
          </Link>
        ))}
        {profile && (
          <Link to="/u/$username" params={{ username: profile.username }} aria-label="Profile" title="Profile" className="p-2 text-muted-foreground" activeProps={{ className: "text-primary" }}>
            <User className="h-6 w-6" />
          </Link>
        )}
      </nav>
    </div>
  );
}
