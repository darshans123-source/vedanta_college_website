// Portal shell plus the student and staff dashboards.

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
BookOpen,
CalendarDays,
Download,
FileUp,
Home,
LogOut,
Megaphone,
TrendingUp,
UserRound,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {

CollegeLogo,
DeleteBtn,
EmptyState,
Field,
FormError,
KIND_LABEL,
PrimaryBtn,
downloadMaterial,
filePayload,
fmtDateTime,
fmtEventDate,
inputCls,
todayStr,
type Announcement,
type CollegeEvent,
type User,
} from "./lib";

import { actionFields } from "./fields";

const FIELDS = actionFields();


type StudentData = ApiResponse<typeof api, "getStudentDashboard">;
type StaffData = ApiResponse<typeof api, "getStaffDashboard">;

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

export function PortalShell({
  user,
  tabs,
  active,
  onTab,
  onWebsite,
  onLogout,
  children,
}: {
  user: User;
  tabs: string[];
  active: string;
  onTab: (t: string) => void;
  onWebsite: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const roleLabel =
    user.role === "admin"
      ? "Administrator"
      : user.role === "staff"
        ? "Staff"
        : user.role === "student"
          ? "Student"
          : "Alumni";
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="sticky top-0 z-40 bg-[#0a1f44] pt-safe text-white shadow">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CollegeLogo size={38} />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-display text-base font-bold">{user.name}</p>
              <p className="text-[11px] text-white/60">
                {roleLabel} · Vedantha College
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onWebsite}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/25 px-3 py-2 text-sm text-white/90"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Website</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/25 px-3 py-2 text-sm text-white/90"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        <nav
          className="mx-auto flex max-w-6xl flex-wrap gap-1 px-4 pb-3"
          aria-label="Dashboard sections"
        >
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={active === t}
              onClick={() => onTab(t)}
              className={`min-h-10 rounded-full px-4 py-2 text-sm font-medium transition ${
                active === t
                  ? "bg-[var(--gold)] font-semibold text-[#0a1f44]"
                  : "bg-white/8 text-white/85 hover:bg-white/15"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

export function DashLoading() {
  return (
    <div className="py-16 text-center text-[var(--dim)]" role="status">
      Loading your dashboard…
    </div>
  );
}

export function DashError({ message }: { message: string }) {
  return (
    <div className="py-16 text-center" role="alert">
      <p className="font-medium text-[var(--danger)]">{message}</p>
      <p className="mt-1 text-sm text-[var(--dim)]">Please sign in again or try reloading.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

export function AnnouncementList({ items }: { items: Announcement[] }) {
  if (items.length === 0) return <EmptyState text="No announcements for you right now." />;
  return (
    <div className="space-y-3">
      {items.map((a) => (
        <article
          key={a.id}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[var(--text)]">{a.title}</h3>
            {a.pinned ? (
              <span className="rounded-full bg-[var(--gold)]/20 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                Pinned
              </span>
            ) : null}
            <span className="ml-auto text-xs text-[var(--dim)]">{fmtDateTime(a.createdAt)}</span>
          </div>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--dim)]">
            {a.body}
          </p>
        </article>
      ))}
    </div>
  );
}

export function EventList({ items }: { items: CollegeEvent[] }) {
  const today = todayStr();
  if (items.length === 0) return <EmptyState text="No events published yet." />;
  return (
    <div className="space-y-3">
      {items.map((e) => (
        <article
          key={e.id}
          className="flex gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          {e.imageUrl ? (
            <img
              src={e.imageUrl}
              alt={`Photograph from ${e.title}`}
              className="hidden h-20 w-28 shrink-0 rounded-lg object-cover sm:block"
              loading="lazy"
            />
          ) : (
            <span className="hidden h-20 w-28 shrink-0 items-center justify-center rounded-lg bg-[#0a1f44] sm:flex">
              <CalendarDays className="h-6 w-6 text-[var(--gold)]" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--dim)]">
              {fmtEventDate(e.eventDate)}
              {e.eventDate >= today ? (
                <span className="ml-2 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Upcoming
                </span>
              ) : null}
            </p>
            <h3 className="mt-0.5 font-semibold text-[var(--text)]">{e.title}</h3>
            <p className="text-xs text-[var(--dim)]">
              {[e.category, e.venue].filter(Boolean).join(" · ")}
            </p>
            {e.description ? (
              <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{e.description}</p>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}

export function ProfileEditor({
  token,
  user,
  onUserChange,
}: {
  token: string;
  user: User;
  onUserChange: (u: User) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [qualification, setQualification] = useState(user.qualification);
  const [expertise, setExpertise] = useState(user.expertise);
  const [responsibilities, setResponsibilities] = useState(user.responsibilities);
  const [profession, setProfession] = useState(user.profession);
  const [achievement, setAchievement] = useState(user.achievement);
  const [graduationYear, setGraduationYear] = useState(
    user.graduationYear ? String(user.graduationYear) : "",
  );
  const [semester, setSemester] = useState(user.semester ? String(user.semester) : "1");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: async () =>
      await api.updateMyProfile({
        token,
        name,
        phone,
        qualification,
        expertise,
        responsibilities,
        profession,
        achievement,
        graduationYear: graduationYear ? Number(graduationYear) : null,
        semester: user.role === "student" ? Number(semester) || null : null,
      }),
    onSuccess: (res) => {
      onUserChange(res.user);
      setSaved(true);
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save your profile."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setSaved(false);
    if (name.trim().length < 2) return setError("Please enter your full name.");
    save.mutate();
  }
  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-[var(--text)]">
        <UserRound className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> My profile
      </h3>
      <p className="text-sm text-[var(--dim)]">
        Signed in as {user.email} ({user.role})
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name">
          <input {...FIELDS.updateMyProfile.name} aria-label="Full name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone">
          <input {...FIELDS.updateMyProfile.phone} aria-label="Phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </Field>
      </div>
      {user.role === "student" ? (
        <Field label="Current semester">
          <select aria-label="Current semester" className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Semester {n}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {user.role === "staff" ? (
        <>
          <Field label="Qualification & educational details">
            <input {...FIELDS.updateMyProfile.qualification} aria-label="Qualification" className={inputCls} value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="e.g. M.Sc. Computer Science, KSET" />
          </Field>
          <Field label="Area of expertise">
            <input {...FIELDS.updateMyProfile.expertise} aria-label="Area of expertise" className={inputCls} value={expertise} onChange={(e) => setExpertise(e.target.value)} placeholder="e.g. Data Structures, DBMS" />
          </Field>
          <Field label="Academic responsibilities">
            <textarea {...FIELDS.updateMyProfile.responsibilities} aria-label="Academic responsibilities" className={inputCls} rows={2} value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} />
          </Field>
        </>
      ) : null}
      {user.role === "alumni" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Year of graduation">
              <input {...FIELDS.updateMyProfile.graduationYear} aria-label="Year of graduation" className={inputCls} value={graduationYear} onChange={(e) => setGraduationYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" />
            </Field>
            <Field label="Current profession">
              <input {...FIELDS.updateMyProfile.profession} aria-label="Current profession" className={inputCls} value={profession} onChange={(e) => setProfession(e.target.value)} />
            </Field>
          </div>
          <Field label="Professional achievements">
            <textarea {...FIELDS.updateMyProfile.achievement} aria-label="Professional achievements" className={inputCls} rows={2} value={achievement} onChange={(e) => setAchievement(e.target.value)} />
          </Field>
        </>
      ) : null}
      <FormError message={error} />
      {saved ? (
        <p className="rounded-lg bg-emerald-600/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300" role="status">
          Profile saved.
        </p>
      ) : null}
      <PrimaryBtn type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save profile"}
      </PrimaryBtn>
    </form>
  );
}

export function PasswordChanger({ token }: { token: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const change = useMutation({
    mutationFn: async () =>
      await api.changePassword({ token, currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setDone(true);
      setCurrent("");
      setNext("");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not change the password."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setDone(false);
    if (next.length < 6) return setError("New password must be at least 6 characters.");
    change.mutate();
  }
  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h3 className="font-display text-xl font-semibold text-[var(--text)]">Change password</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Current password">
          <input {...FIELDS.changePassword.currentPassword} aria-label="Current password" type="password" className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
        <Field label="New password">
          <input {...FIELDS.changePassword.newPassword} aria-label="New password" type="password" className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </Field>
      </div>
      <FormError message={error} />
      {done ? (
        <p className="rounded-lg bg-emerald-600/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300" role="status">
          Password changed.
        </p>
      ) : null}
      <PrimaryBtn type="submit" disabled={change.isPending}>
        {change.isPending ? "Changing…" : "Change password"}
      </PrimaryBtn>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Student dashboard
// ---------------------------------------------------------------------------

const STUDENT_TABS = ["Overview", "Subjects", "Materials", "My Marks", "Announcements", "Events", "Profile"];

export function StudentDashboard({
  token,
  user,
  onUserChange,
  onWebsite,
  onLogout,
}: {
  token: string;
  user: User;
  onUserChange: (u: User) => void;
  onWebsite: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState("Overview");
  const dash = useQuery({
    queryKey: ["student-dashboard", token],
    queryFn: () => api.getStudentDashboard({ token }),
  });
  return (
    <PortalShell user={user} tabs={STUDENT_TABS} active={tab} onTab={setTab} onWebsite={onWebsite} onLogout={onLogout}>
      {dash.isPending ? (
        <DashLoading />
      ) : dash.error ? (
        <DashError message={dash.error instanceof Error ? dash.error.message : "Failed to load."} />
      ) : (
        <StudentBody
          data={dash.data}
          user={user}
          token={token}
          tab={tab}
          onTab={setTab}
          onUserChange={onUserChange}
        />
      )}
    </PortalShell>
  );
}

function StudentBody({
  data,
  user,
  token,
  tab,
  onTab,
  onUserChange,
}: {
  data: StudentData;
  user: User;
  token: string;
  tab: string;
  onTab: (t: string) => void;
  onUserChange: (u: User) => void;
}) {
  const { settings } = data;
  const totalMax = settings.externalMax + settings.internalMax;
  const graded = data.marks.filter((m) => m.internal != null || m.external != null);
  const average =
    graded.length > 0
      ? graded.reduce((sum, m) => sum + ((m.internal ?? 0) + (m.external ?? 0)) / totalMax, 0) /
        graded.length
      : null;
  const today = todayStr();
  const upcomingEvents = data.events.filter((e) => e.eventDate >= today).slice(0, 3);
  const currentSubjects = data.subjects.filter((s) => s.semester === (user.semester ?? 1));

  if (tab === "Subjects") {
    const semesters = [...new Set(data.subjects.map((s) => s.semester))].sort((a, b) => a - b);
    return (
      <div className="space-y-6">
        {semesters.length === 0 ? (
          <EmptyState text="Subjects for your course have not been added yet. They will appear here as the administration adds them." />
        ) : (
          semesters.map((sem) => (
            <section key={sem} aria-label={`Semester ${sem} subjects`}>
              <h2 className="mb-3 font-display text-2xl font-semibold text-[var(--text)]">
                Semester {sem}
                {sem === user.semester ? (
                  <span className="ml-2 align-middle rounded-full bg-[var(--gold)]/25 px-2.5 py-0.5 text-xs font-sans font-semibold text-[var(--text)]">
                    Current
                  </span>
                ) : null}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.subjects
                  .filter((s) => s.semester === sem)
                  .map((s) => {
                    const count = data.materials.filter((m) => m.subjectId === s.id).length;
                    return (
                      <div key={s.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                        <p className="text-xs font-semibold text-[var(--dim)]">{s.code || "—"}</p>
                        <h3 className="mt-0.5 font-semibold text-[var(--text)]">{s.name}</h3>
                        <p className="mt-1 text-xs text-[var(--dim)]">
                          {count} study material{count === 1 ? "" : "s"}
                        </p>
                      </div>
                    );
                  })}
              </div>
            </section>
          ))
        )}
      </div>
    );
  }

  if (tab === "Materials") {
    return <StudentMaterials data={data} />;
  }

  if (tab === "My Marks") {
    return (
      <div>
        <div className="mb-4 rounded-xl bg-[#0a1f44] p-5 text-white">
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <TrendingUp className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Academic
            progress
          </h2>
          <p className="mt-1 text-sm text-white/75">
            Each subject is assessed out of {totalMax} — {settings.externalMax} external +{" "}
            {settings.internalMax} internal assessment.
          </p>
          <p className="mt-1 text-xs text-[var(--gold-soft)]">{settings.assessmentNote}</p>
          {average != null ? (
            <p className="mt-3 font-display text-3xl font-bold">
              {(average * 100).toFixed(1)}%
              <span className="ml-2 align-middle font-sans text-sm font-normal text-white/70">
                average across {graded.length} graded subject{graded.length === 1 ? "" : "s"}
              </span>
            </p>
          ) : (
            <p className="mt-3 text-sm text-white/80">
              No marks recorded yet — your internal assessment marks will appear here.
            </p>
          )}
        </div>
        <MarksTable data={data} />
      </div>
    );
  }

  if (tab === "Announcements") return <AnnouncementList items={data.announcements} />;
  if (tab === "Events") return <EventList items={data.events} />;
  if (tab === "Profile") {
    return (
      <div>
        <ProfileEditor token={token} user={user} onUserChange={onUserChange} />
        <PasswordChanger token={token} />
      </div>
    );
  }

  // Overview
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-[#0a1f44] p-6 text-white">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">
          Welcome back, {user.name.split(" ")[0]}
        </h2>
        <p className="mt-1 text-sm text-white/75">
          {data.course ? `${data.course.name} · ` : ""}
          {data.course?.departmentName ? `${data.course.departmentName} · ` : ""}
          Semester {user.semester ?? 1}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">{currentSubjects.length}</p>
            <p className="text-xs text-white/65">Subjects this semester</p>
          </div>
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">{data.materials.length}</p>
            <p className="text-xs text-white/65">Study materials</p>
          </div>
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">
              {average != null ? `${(average * 100).toFixed(0)}%` : "—"}
            </p>
            <p className="text-xs text-white/65">Marks average</p>
          </div>
        </div>
      </section>

      <section aria-label="This semester">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[var(--text)]">
            Semester {user.semester ?? 1} subjects
          </h2>
          <button type="button" onClick={() => onTab("Subjects")} className="min-h-9 px-2 text-sm font-medium text-[var(--text)] underline decoration-[var(--gold)] decoration-2 underline-offset-4">
            All subjects
          </button>
        </div>
        {currentSubjects.length === 0 ? (
          <EmptyState text="Subjects for this semester have not been added yet." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {currentSubjects.map((s) => (
              <div key={s.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="text-xs font-semibold text-[var(--dim)]">{s.code || "—"}</p>
                <h3 className="mt-0.5 font-semibold text-[var(--text)]">{s.name}</h3>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Latest announcements">
          <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]">
            <Megaphone className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Announcements
          </h2>
          <AnnouncementList items={data.announcements.slice(0, 3)} />
        </section>
        <section aria-label="Upcoming events">
          <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]">
            <CalendarDays className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Upcoming
            events
          </h2>
          {upcomingEvents.length === 0 ? (
            <EmptyState text="No upcoming events right now." />
          ) : (
            <EventList items={upcomingEvents} />
          )}
        </section>
      </div>
    </div>
  );
}

function StudentMaterials({ data }: { data: StudentData }) {
  const [kind, setKind] = useState<string>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const filtered = useMemo(
    () => (kind === "all" ? data.materials : data.materials.filter((m) => m.kind === kind)),
    [data.materials, kind],
  );
  const chips = [
    { key: "all", label: "All" },
    { key: "notes", label: "Notes" },
    { key: "question-paper", label: "Question papers" },
    { key: "resource", label: "Resources" },
    { key: "lab", label: "Lab" },
  ];
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter materials">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={kind === c.key}
            onClick={() => setKind(c.key)}
            className={`min-h-10 rounded-full px-4 py-2 text-sm font-medium ${
              kind === c.key
                ? "bg-[#0a1f44] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <EmptyState text="No materials in this category yet. Your teachers upload notes and question papers from the staff portal." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => (
            <article key={m.id} className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#0a1f44]/5 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                <BookOpen className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />
                {KIND_LABEL[m.kind]}
              </span>
              <h3 className="mt-2 font-semibold leading-snug text-[var(--text)]">{m.title}</h3>
              <p className="mt-1 text-xs text-[var(--dim)]">
                {[m.subjectName, m.semester ? `Semester ${m.semester}` : null].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-xs text-[var(--dim)]">
                {m.uploadedByName ? `By ${m.uploadedByName} · ` : ""}
                {fmtDateTime(m.createdAt)}
              </p>
              <button
                type="button"
                disabled={busyId === m.id}
                onClick={async () => {
                  setBusyId(m.id);
                  try {
                    await downloadMaterial(m.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--gold)] disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {m.hasFile ? "Download" : "Open link"}
              </button>
            </article>
          ))}
        </div>
      )}
      {data.settings.driveLink ? (
        <a
          href={data.settings.driveLink}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)]"
        >
          Open the shared study-materials Drive folder
        </a>
      ) : null}
    </div>
  );
}

export function MarksTable({ data }: { data: StudentData }) {
  const { settings } = data;
  const totalMax = settings.externalMax + settings.internalMax;
  const bySemester = useMemo(() => {
    const map = new Map<number, typeof data.marks>();
    for (const m of data.marks) {
      const arr = map.get(m.semester) ?? [];
      arr.push(m);
      map.set(m.semester, arr);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [data.marks]);
  if (data.marks.length === 0) {
    return <EmptyState text="No marks recorded yet for your subjects." />;
  }
  return (
    <div className="space-y-5">
      {bySemester.map(([sem, rows]) => (
        <section key={sem} aria-label={`Semester ${sem} marks`}>
          <h3 className="mb-2 font-display text-xl font-semibold text-[var(--text)]">
            Semester {sem}
          </h3>
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {rows.map((m, i) => {
              const total = (m.internal ?? 0) + (m.external ?? 0);
              const hasAny = m.internal != null || m.external != null;
              const pct = hasAny ? Math.round((total / totalMax) * 100) : 0;
              return (
                <div
                  key={m.id}
                  className={`px-4 py-3 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-[var(--text)]">
                      {m.subjectName}
                      {m.subjectCode ? (
                        <span className="ml-2 text-xs font-normal text-[var(--dim)]">{m.subjectCode}</span>
                      ) : null}
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      Internal{" "}
                      <span className="font-semibold text-[var(--text)]">
                        {m.internal ?? "—"}/{settings.internalMax}
                      </span>{" "}
                      · External{" "}
                      <span className="font-semibold text-[var(--text)]">
                        {m.external ?? "—"}/{settings.externalMax}
                      </span>{" "}
                      · Total{" "}
                      <span className="font-semibold text-[var(--text)]">
                        {hasAny ? `${total}/${totalMax}` : "—"}
                      </span>
                    </p>
                  </div>
                  {hasAny ? (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]" role="img" aria-label={`${pct} percent`}>
                      <div className="h-full rounded-full bg-[var(--gold)]" style={{ width: `${pct}%` }} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Staff dashboard
// ---------------------------------------------------------------------------

const STAFF_TABS = ["Overview", "Upload Material", "My Materials", "Marks Entry", "Students", "Announcements", "Profile"];

export function StaffDashboard({
  token,
  user,
  onUserChange,
  onWebsite,
  onLogout,
}: {
  token: string;
  user: User;
  onUserChange: (u: User) => void;
  onWebsite: () => void;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState("Overview");
  const dash = useQuery({
    queryKey: ["staff-dashboard", token],
    queryFn: () => api.getStaffDashboard({ token }),
  });
  return (
    <PortalShell user={user} tabs={STAFF_TABS} active={tab} onTab={setTab} onWebsite={onWebsite} onLogout={onLogout}>
      {dash.isPending ? (
        <DashLoading />
      ) : dash.error ? (
        <DashError message={dash.error instanceof Error ? dash.error.message : "Failed to load."} />
      ) : (
        <StaffBody data={dash.data} user={user} token={token} tab={tab} onTab={setTab} onUserChange={onUserChange} />
      )}
    </PortalShell>
  );
}

function StaffBody({
  data,
  user,
  token,
  tab,
  onTab,
  onUserChange,
}: {
  data: StaffData;
  user: User;
  token: string;
  tab: string;
  onTab: (t: string) => void;
  onUserChange: (u: User) => void;
}) {
  if (tab === "Upload Material") {
    return <UploadMaterialForm token={token} data={data} onUploaded={() => onTab("My Materials")} />;
  }
  if (tab === "My Materials") {
    return <MyMaterials token={token} data={data} />;
  }
  if (tab === "Marks Entry") {
    return <MarksEntry token={token} data={data} />;
  }
  if (tab === "Students") {
    return <StudentsManager token={token} data={data} />;
  }
  if (tab === "Announcements") return <AnnouncementList items={data.announcements} />;
  if (tab === "Profile") {
    return (
      <div>
        <ProfileEditor token={token} user={user} onUserChange={onUserChange} />
        <PasswordChanger token={token} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-[#0a1f44] p-6 text-white">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">
          Welcome, {user.name.split(" ")[0]}
        </h2>
        <p className="mt-1 text-sm text-white/75">
          {user.qualification || "Staff"} {user.expertise ? `· ${user.expertise}` : ""}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">{data.students.length}</p>
            <p className="text-xs text-white/65">Students</p>
          </div>
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">{data.subjects.length}</p>
            <p className="text-xs text-white/65">Subjects</p>
          </div>
          <div className="rounded-xl bg-white/8 px-2 py-3">
            <p className="font-display text-2xl font-bold">{data.myMaterials.length}</p>
            <p className="text-xs text-white/65">My uploads</p>
          </div>
        </div>
      </section>
      <section aria-label="Announcements">
        <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]">
          <Megaphone className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Announcements
        </h2>
        <AnnouncementList items={data.announcements.slice(0, 3)} />
      </section>
    </div>
  );
}

export function UploadMaterialForm({
  token,
  data,
  onUploaded,
}: {
  token: string;
  data: StaffData;
  onUploaded: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"notes" | "question-paper" | "resource" | "lab">("notes");
  const [courseId, setCourseId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [semester, setSemester] = useState<string>("");
  const [externalUrl, setExternalUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const subjectsForCourse = data.subjects.filter(
    (s) => !courseId || s.courseId === Number(courseId),
  );
  const upload = useMutation({
    mutationFn: async () =>
      await api.uploadMaterial({
        token,
        title,
        kind,
        courseId: courseId ? Number(courseId) : null,
        subjectId: subjectId ? Number(subjectId) : null,
        semester: semester ? Number(semester) : null,
        externalUrl: externalUrl.trim(),
        file: file ? await filePayload(file) : null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onUploaded();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Upload failed."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (title.trim().length < 2) return setError("Please give the material a title.");
    if (!file && !externalUrl.trim()) {
      return setError("Attach a file or paste a link (for example, a Drive link) for this material.");
    }
    if (file && file.size > 10_000_000) return setError("File is too large — keep uploads under 10 MB.");
    upload.mutate();
  }
  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]">
        <FileUp className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Upload study material
      </h2>
      <Field label="Title">
        <input {...FIELDS.uploadMaterial.title} aria-label="Material title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Unit 3 notes — Data Structures" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <select aria-label="Material type" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="notes">Notes</option>
            <option value="question-paper">Question paper</option>
            <option value="resource">Resource</option>
            <option value="lab">Lab material</option>
          </select>
        </Field>
        <Field label="Semester (optional)">
          <select aria-label="Semester" className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value)}>
            <option value="">Any semester</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Semester {n}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Course (optional)">
          <select
            aria-label="Course"
            className={inputCls}
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setSubjectId("");
            }}
          >
            <option value="">All courses</option>
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.category})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subject (optional)">
          <select aria-label="Subject" className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">General / all subjects</option>
            {subjectsForCourse.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — Sem {s.semester} ({s.courseName})
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="File (PDF, document or image, up to 10 MB)">
        <input
          aria-label="Material file"
          type="file"
          className={inputCls}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </Field>
      <Field label="Or paste a link (Drive, web page…)" hint="Use either a file or a link — or both.">
        <input {...FIELDS.uploadMaterial.externalUrl} aria-label="External link" className={inputCls} value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} placeholder="https://…" inputMode="url" />
      </Field>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={upload.isPending}>
        {upload.isPending ? "Uploading…" : "Upload material"}
      </PrimaryBtn>
    </form>
  );
}

function MyMaterials({ token, data }: { token: string; data: StaffData }) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteMaterial({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  if (data.myMaterials.length === 0) {
    return <EmptyState text="You have not uploaded any materials yet. Use the Upload Material tab to add notes, question papers and lab resources." />;
  }
  return (
    <div>
      <FormError message={error} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.myMaterials.map((m) => (
        <article key={m.id} className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <span className="inline-flex w-fit rounded-full bg-[#0a1f44]/5 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]">
            {KIND_LABEL[m.kind]}
          </span>
          <h3 className="mt-2 font-semibold leading-snug text-[var(--text)]">{m.title}</h3>
          <p className="mt-1 text-xs text-[var(--dim)]">
            {[m.courseName, m.subjectName, m.semester ? `Semester ${m.semester}` : null].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-[var(--dim)]">{fmtDateTime(m.createdAt)}</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={busyId === m.id}
              onClick={async () => {
                setBusyId(m.id);
                try {
                  await downloadMaterial(m.id);
                } finally {
                  setBusyId(null);
                }
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--gold)] disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Open
            </button>
            <DeleteBtn label={`Delete material ${m.title}`} pending={del.isPending} onDelete={() => del.mutate(m.id)} />
          </div>
        </article>
      ))}
      </div>
    </div>
  );
}

export function MarksEntry({ token, data }: { token: string; data: StaffData }) {
  const [studentId, setStudentId] = useState<string>("");
  const student = data.students.find((s) => s.id === Number(studentId));
  const subjects = student
    ? data.subjects.filter((s) => s.courseId === student.courseId)
    : [];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Internal assessment entry</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Internal marks are out of {data.settings.internalMax} and external marks out of{" "}
          {data.settings.externalMax}. {data.settings.assessmentNote}
        </p>
        <div className="mt-4 max-w-md">
          <Field label="Select student">
            <select aria-label="Select student" className={inputCls} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">Choose a student…</option>
              {data.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.courseName ?? "No course"} · Sem {s.semester ?? "—"}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
      {student ? (
        subjects.length === 0 ? (
          <EmptyState text="No subjects have been added for this student's course yet. The admin adds subjects under Courses & Subjects." />
        ) : (
          <MarksForStudent
            key={student.id}
            token={token}
            data={data}
            studentId={student.id}
            subjects={subjects}
          />
        )
      ) : null}
    </div>
  );
}

function MarksForStudent({
  token,
  data,
  studentId,
  subjects,
}: {
  token: string;
  data: StaffData;
  studentId: number;
  subjects: StaffData["subjects"];
}) {
  const queryClient = useQueryClient();
  const initial = useMemo(() => {
    const map: Record<number, { internal: string; external: string }> = {};
    for (const s of subjects) {
      const mk = data.marks.find((m) => m.studentId === studentId && m.subjectId === s.id);
      map[s.id] = {
        internal: mk?.internal != null ? String(mk.internal) : "",
        external: mk?.external != null ? String(mk.external) : "",
      };
    }
    return map;
  }, [data.marks, studentId, subjects]);
  const [values, setValues] = useState(initial);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (subjectId: number) => {
      const v = values[subjectId] ?? { internal: "", external: "" };
      return await api.saveMark({
        token,
        studentId,
        subjectId,
        internal: v.internal === "" ? null : Number(v.internal),
        external: v.external === "" ? null : Number(v.external),
      });
    },
    onSuccess: (_res, subjectId) => {
      setSavedId(subjectId);
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save marks."),
  });
  const semesters = [...new Set(subjects.map((s) => s.semester))].sort((a, b) => a - b);
  return (
    <div className="space-y-5">
      <FormError message={error} />
      {semesters.map((sem) => (
        <section key={sem} aria-label={`Semester ${sem} marks entry`}>
          <h3 className="mb-2 font-display text-xl font-semibold text-[var(--text)]">Semester {sem}</h3>
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {subjects
              .filter((s) => s.semester === sem)
              .map((s, i) => {
                const v = values[s.id] ?? { internal: "", external: "" };
                return (
                  <div
                    key={s.id}
                    className={`grid gap-3 px-4 py-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end ${i > 0 ? "border-t border-[var(--border)]" : ""}`}
                  >
                    <div>
                      <p className="font-medium text-[var(--text)]">{s.name}</p>
                      <p className="text-xs text-[var(--dim)]">{s.code || "No code"}</p>
                    </div>
                    <Field label={`Internal (/${data.settings.internalMax})`}>
                      <input {...FIELDS.saveMark.internal} aria-label={`Internal marks for ${s.name}`}
                        className={`${inputCls} w-24`}
                        inputMode="decimal"
                        value={v.internal}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [s.id]: { ...(prev[s.id] ?? v), internal: e.target.value.replace(/[^0-9.]/g, "") },
                          }))
                        }
                      />
                    </Field>
                    <Field label={`External (/${data.settings.externalMax})`}>
                      <input {...FIELDS.saveMark.external} aria-label={`External marks for ${s.name}`}
                        className={`${inputCls} w-24`}
                        inputMode="decimal"
                        value={v.external}
                        onChange={(e) =>
                          setValues((prev) => ({
                            ...prev,
                            [s.id]: { ...(prev[s.id] ?? v), external: e.target.value.replace(/[^0-9.]/g, "") },
                          }))
                        }
                      />
                    </Field>
                    <PrimaryBtn
                      disabled={save.isPending}
                      onClick={() => {
                        setError(null);
                        setSavedId(null);
                        save.mutate(s.id);
                      }}
                    >
                      {savedId === s.id ? "Saved ✓" : "Save"}
                    </PrimaryBtn>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

function StudentsManager({ token, data }: { token: string; data: StaffData }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const update = useMutation({
    mutationFn: async (args: { studentId: number; courseId: number | null; semester: number | null }) =>
      await api.updateStudentRecord({ token, ...args }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Update failed."),
  });
  const filtered = data.students.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase()),
  );
  if (data.students.length === 0) {
    return <EmptyState text="No student accounts yet. Students appear here after they register." />;
  }
  return (
    <div className="space-y-3">
      <div className="max-w-sm">
        <Field label="Search students">
          <input aria-label="Search students" className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type a name…" />
        </Field>
      </div>
      <FormError message={error} />
      {filtered.map((s) => (
        <div
          key={s.id}
          className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        >
          <div>
            <p className="font-semibold text-[var(--text)]">{s.name}</p>
            <p className="text-xs text-[var(--dim)]">
              {s.email}
              {s.phone ? ` · ${s.phone}` : ""}
            </p>
          </div>
          <Field label="Course">
            <select
              aria-label={`Course for ${s.name}`}
              className={`${inputCls} sm:w-44`}
              value={s.courseId ?? ""}
              onChange={(e) =>
                update.mutate({
                  studentId: s.id,
                  courseId: e.target.value ? Number(e.target.value) : null,
                  semester: s.semester,
                })
              }
            >
              <option value="">No course</option>
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Semester">
            <select
              aria-label={`Semester for ${s.name}`}
              className={`${inputCls} sm:w-32`}
              value={s.semester ?? ""}
              onChange={(e) =>
                update.mutate({
                  studentId: s.id,
                  courseId: s.courseId,
                  semester: e.target.value ? Number(e.target.value) : null,
                })
              }
            >
              <option value="">—</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Sem {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
      ))}
    </div>
  );
}
