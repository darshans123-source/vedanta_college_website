// Vedantha College Digital Academic Management Platform — app shell.
//
// Views: the public college website, the sign-in / registration screens, and
// the role-based dashboards (student, staff, admin). Alumni have no
// portal — alumni appears only as an About Alumni section on the website. The session
// token is kept in localStorage; every protected call passes it to the
// server actions, which enforce roles server-side.

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { fetchPublicSiteJson } from "./publicJson";
import { CollegeLogo, TOKEN_KEY, type User } from "./lib";
import { PublicSite } from "./site";
import { AuthScreen } from "./auth";
import { StaffDashboard, StudentDashboard } from "./portal";
import { AdminDashboard } from "./admin";

type View = "site" | "login" | "register" | "dashboard";

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("site");
  const [token, setToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(TOKEN_KEY) : null,
  );
  const [user, setUser] = useState<User | null>(null);

  // One-time, idempotent platform bootstrap (settings, departments, courses).
  // Safe on every load — it never overwrites records and never creates user
  // accounts; the first admin is created through the one-time setup form.
  const seed = useMutation({
    mutationFn: async () => await api.seedPlatform({}),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["public-site"] }),
  });
  useEffect(() => {
    seed.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Public site data comes from the published GitHub JSON files
  // (GitHub Pages), not from the Sheet API — the Sheet allows only
  // ~300 reads/min and the public site crashed under load. See
  // publicJson.ts. Auth, dashboards and all writes still use the API.
  const site = useQuery({
    queryKey: ["public-site"],
    queryFn: () => fetchPublicSiteJson(),
  });

  // The sign-in/register screens need the live admin flags, which are
  // not in the published JSON. This is the only /api/site call left,
  // and it runs only when someone opens sign-in or register.
  const authFlags = useQuery({
    queryKey: ["auth-flags"],
    queryFn: () => api.getPublicSite({}),
    enabled: view === "login" || view === "register",
    retry: false,
    staleTime: 60_000,
  });

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token: token ?? "" }),
    enabled: token != null,
    retry: false,
  });

  useEffect(() => {
    if (me.data) setUser(me.data.user);
  }, [me.data]);

  // Titles for the non-website views (the public pages set their own).
  useEffect(() => {
    if (view === "login") document.title = "Sign in | Vedantha College, Raichur";
    else if (view === "register") document.title = "Register as a Student | Vedantha College, Raichur";
    else if (view === "dashboard") document.title = "My Dashboard | Vedantha College, Raichur";
  }, [view]);

  useEffect(() => {
    if (token && me.error) {
      window.localStorage.removeItem(TOKEN_KEY);
      setToken(null);
      setUser(null);
      setView("site");
    }
  }, [me.error, token]);

  function handleAuthDone(newToken: string, newUser: User) {
    window.localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
    setView("dashboard");
    void queryClient.invalidateQueries();
  }

  async function handleLogout() {
    if (token) {
      try {
        await api.logout({ token });
      } catch {
        // Session already gone — sign out locally regardless.
      }
    }
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setView("site");
    void queryClient.invalidateQueries();
  }

  if (view === "login" || view === "register") {
    return (
      <AuthScreen
        mode={view}
        courses={site.data?.courses ?? []}
        adminSetupRequired={authFlags.data?.adminSetupRequired ?? false}
        adminResetAvailable={authFlags.data?.adminResetAvailable ?? false}
        onDone={handleAuthDone}
        onSwitch={(m) => setView(m)}
        onBack={() => setView("site")}
      />
    );
  }

  if (view === "dashboard" && user && token) {
    const shared = {
      token,
      user,
      onUserChange: (u: User) => setUser(u),
      onWebsite: () => setView("site"),
      onLogout: () => void handleLogout(),
    };
    if (user.role === "admin") return <AdminDashboard {...shared} />;
    if (user.role === "staff") return <StaffDashboard {...shared} />;
    if (user.role === "student") return <StudentDashboard {...shared} />;
    // Alumni have no portal or dashboard — alumni is only an "About Alumni"
    // section on the public website, so any legacy alumni account lands on
    // the website itself.
    if (site.data) {
      return (
        <PublicSite
          data={site.data}
          user={user}
          onSignIn={() => setView("login")}
          onRegister={() => setView("register")}
          onOpenDashboard={() => setView("site")}
          onLogout={() => void handleLogout()}
        />
      );
    }
    return <Splash message="Loading…" />;
  }

  if (site.isPending) {
    return <Splash message="Loading Vedantha College…" />;
  }
  if (site.error || !site.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="glass-surface max-w-sm rounded-3xl p-8 text-center">
          <span className="flex justify-center">
            <CollegeLogo size={64} />
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-[var(--text)]">Vedantha College</h1>
          <p className="mt-2 text-sm text-[var(--dim)]" role="alert">
            The platform could not load just now. Please check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => void site.refetch()}
            className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-[var(--gold)] px-5 py-2.5 text-sm font-semibold text-[#0a1f44] shadow-[0_8px_22px_rgba(194,161,77,0.35)] transition hover:brightness-110"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <PublicSite
      data={site.data}
      user={user}
      onSignIn={() => setView("login")}
      onRegister={() => setView("register")}
      onOpenDashboard={() => setView("dashboard")}
      onLogout={() => void handleLogout()}
    />
  );
}

function Splash({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 pt-safe">
      <div className="glass-surface rounded-3xl px-10 py-8 text-center" role="status">
        <span className="flex justify-center">
          <CollegeLogo size={72} />
        </span>
        <p className="mt-4 font-display text-2xl font-bold text-[var(--text)]">Vedantha College</p>
        <p className="mt-1 text-sm text-[var(--dim)]">{message}</p>
      </div>
    </div>
  );
}
