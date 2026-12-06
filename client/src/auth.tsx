// Sign-in and registration screens for students, staff and admin.
// Alumni have no account or portal — alumni is an About Alumni section
// on the public website, and alumni records are managed by the admin.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Briefcase, GraduationCap, ShieldCheck } from "lucide-react";
import { api } from "./api";
import { actionFields } from "./fields";
import {
CollegeLogo,
Field,
FormError,
PrimaryBtn,
inputCls,
type Course,
type User,
} from "./lib";

const FIELDS = actionFields();

export function AuthScreen({
  mode,
  courses,
  adminSetupRequired,
  adminResetAvailable,
  onDone,
  onSwitch,
  onBack,
}: {
  mode: "login" | "register";
  courses: Course[];
  adminSetupRequired: boolean;
  adminResetAvailable: boolean;
  onDone: (token: string, user: User) => void;
  onSwitch: (mode: "login" | "register") => void;
  onBack: () => void;
}) {
  const [setupSkipped, setSetupSkipped] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const showSetup = mode === "login" && adminSetupRequired && !setupSkipped;
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg)] px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 right-[-10%] h-96 w-96 rounded-full bg-[var(--gold)]/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-[-20%] left-[-8%] h-96 w-96 rounded-full bg-[#0a1f44]/10 blur-3xl" />
      <div className="relative w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-sm font-medium text-[var(--dim)] transition hover:text-[var(--text)]"
        >
          ← Back to the college website
        </button>
        <div className="glass-auth rounded-2xl p-6 sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <CollegeLogo size={46} />
            <div>
              <h1 className="font-display text-2xl font-bold text-[var(--text)]">
                {showSetup
                  ? "Set up the administrator account"
                  : mode === "login"
                    ? "Sign in"
                    : "Create your account"}
              </h1>
              <p className="text-sm text-[var(--dim)]">
                {mode === "login" && !showSetup
                  ? "For students, faculty / staff and admin"
                  : "Vedantha College platform"}
              </p>
            </div>
          </div>
          {showSetup ? (
            <>
              <SetupAdminForm onDone={onDone} />
              <button
                type="button"
                onClick={() => setSetupSkipped(true)}
                className="mt-4 min-h-12 w-full text-sm font-medium text-[var(--dim)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
              >
                Administrator already set up — sign in instead
              </button>
            </>
          ) : mode === "login" ? (
            <>
              <RoleGuide onRegister={() => onSwitch("register")} />
              <LoginForm onDone={onDone} />
              {adminResetAvailable ? (
                <div className="mt-5 border-t border-[var(--border)] pt-4">
                  {resetOpen ? (
                    <ResetAdminForm onDone={onDone} onCancel={() => setResetOpen(false)} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setResetOpen(true)}
                      className="min-h-12 w-full text-sm font-medium text-[var(--dim)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
                    >
                      College owner — reset the admin login with a one-time code
                    </button>
                  )}
                </div>
              ) : null}
            </>
          ) : (
            <RegisterForm courses={courses} onDone={onDone} />
          )}
          <p className="mt-5 border-t border-[var(--border)] pt-4 text-center text-sm text-[var(--dim)]">
            {mode === "login" ? (
              <>
                New to the platform?{" "}
                <button
                  type="button"
                  onClick={() => onSwitch("register")}
                  className="min-h-11 font-semibold text-[var(--text)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
                >
                  Register as a student
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => onSwitch("login")}
                  className="min-h-11 font-semibold text-[var(--text)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
          {mode === "register" ? (
            <p className="mt-3 rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-xs leading-relaxed text-[var(--dim)]">
              Registration is for students only. Faculty / staff accounts are
              created by the college admin — staff sign in with the account they are given.
              Alumni do not have accounts; the college features its graduates in the
              About Alumni section of the website.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// The three sign-in roles, shown on the sign-in screen so every user knows
// how their account works before they type a password. No credentials of any
// kind are shown here — each person signs in with their own email and the
// password set on their own account.
function RoleGuide({ onRegister }: { onRegister: () => void }) {
  return (
    <div className="mb-5">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        One sign-in for everyone — use the email and password of your own account
        and the platform opens the dashboard for your role.
      </p>
      <ul className="glass-surface mt-3 divide-y divide-[var(--border)]/70 rounded-xl">
        <RoleRow
          icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
          title="Student"
          text={
            <>
              New students{" "}
              <button
                type="button"
                onClick={onRegister}
                className="font-semibold text-[var(--text)] underline decoration-[var(--gold)] decoration-2 underline-offset-2"
              >
                register their own account
              </button>{" "}
              first, then sign in here to see their course, subjects, study
              materials and marks.
            </>
          }
        />
        <RoleRow
          icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
          title="Faculty / Staff"
          text="Your account is created for you by the college admin. Sign in here with the email and password the admin set for you — staff do not register."
        />
        <RoleRow
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="Admin"
          text="Signs in here to manage students, staff, courses and the website. The first admin account is created once, on first sign-in, with a password you choose yourself — there is no default password."
        />
      </ul>
    </div>
  );
}

function RoleRow({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: ReactNode;
}) {
  return (
    <li className="flex gap-3 px-3.5 py-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0a1f44] text-[var(--gold)]">
        {icon}
      </span>
      <span>
        <span className="block text-sm font-semibold text-[var(--text)]">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">
          {text}
        </span>
      </span>
    </li>
  );
}

function LoginForm({ onDone }: { onDone: (token: string, user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const login = useMutation({
    mutationFn: async () => await api.login({ email, password }),
    onSuccess: (res) => onDone(res.token, res.user),
    onError: (e) => setError(e instanceof Error ? e.message : "Sign-in failed. Please try again."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    if (!password) return setError("Please enter your password.");
    login.mutate();
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field label="Email address">
        <input
          {...FIELDS.login.email}
          aria-label="Email address"
          type="email"
          className={inputCls}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
        />
      </Field>
      <Field label="Password">
        <input
          {...FIELDS.login.password}
          aria-label="Password"
          type="password"
          className={inputCls}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </Field>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={login.isPending} className="w-full">
        {login.isPending ? "Signing in…" : "Sign in"}
      </PrimaryBtn>
    </form>
  );
}

function RegisterForm({
  courses,
  onDone,
}: {
  courses: Course[];
  onDone: (token: string, user: User) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [courseId, setCourseId] = useState<string>("");
  const [semester, setSemester] = useState<string>("1");
  const [error, setError] = useState<string | null>(null);
  // The period options follow the selected course: PU courses run in years
  // (Year 1–2); degree courses run in semesters (as many as the course has).
  const selectedCourse = courses.find((c) => String(c.id) === courseId);
  const periodLabel = selectedCourse?.category === "PU" ? "Current year" : "Current semester";
  const periodOptions: { value: number; label: string }[] = !selectedCourse
    ? []
    : selectedCourse.category === "PU"
      ? [1, 2].map((n) => ({ value: n, label: `Year ${n}` }))
      : Array.from({ length: selectedCourse.semesters }, (_, i) => ({
          value: i + 1,
          label: `Semester ${i + 1}`,
        }));
  // Keep the chosen period inside the newly selected course's range.
  useEffect(() => {
    if (!selectedCourse) return;
    const max = selectedCourse.category === "PU" ? 2 : selectedCourse.semesters;
    if (Number(semester) > max) setSemester("1");
  }, [selectedCourse, semester]);
  const register = useMutation({
    mutationFn: async () =>
      await api.register({
        role: "student",
        name,
        email,
        password,
        phone,
        courseId: courseId ? Number(courseId) : null,
        semester: Number(semester) || 1,
      }),
    onSuccess: (res) => onDone(res.token, res.user),
    onError: (e) =>
      setError(e instanceof Error ? e.message : "Registration failed. Please try again."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter your full name.");
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    if (password.length < 6) return setError("Please choose a password of at least 6 characters.");
    if (!courseId) return setError("Please select your course.");
    register.mutate();
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-sm text-[var(--dim)]">
        Student registration — create your account to see your course, subjects,
        study materials and marks.
      </p>
      <Field label="Full name">
        <input {...FIELDS.register.name} aria-label="Full name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Email address">
        <input {...FIELDS.register.email} aria-label="Email address" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Password">
          <input {...FIELDS.register.password} aria-label="Password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Phone (optional)">
          <input {...FIELDS.register.phone} aria-label="Phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Course">
          <select aria-label="Course" className={inputCls} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Select course…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.category})
              </option>
            ))}
          </select>
        </Field>
        <Field label={periodLabel}>
          <select aria-label={periodLabel} className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value)} disabled={!selectedCourse}>
            {!selectedCourse ? (
              <option value="1">Select a course first</option>
            ) : (
              periodOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))
            )}
          </select>
        </Field>
      </div>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={register.isPending} className="w-full">
        {register.isPending ? "Creating account…" : "Create account"}
      </PrimaryBtn>
    </form>
  );
}

function SetupAdminForm({ onDone }: { onDone: (token: string, user: User) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const setup = useMutation({
    mutationFn: async () => await api.setupAdmin({ name, email, password }),
    onSuccess: (res) => onDone(res.token, res.user),
    onError: (e) =>
      setError(e instanceof Error ? e.message : "Setup failed. Please try again."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter the administrator's name.");
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    if (password.length < 8) return setError("Please choose a password of at least 8 characters.");
    setup.mutate();
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="rounded-lg bg-[var(--gold)]/15 px-3 py-2 text-sm leading-relaxed text-[var(--text)]">
        This platform has no administrator yet. Create the first admin account with your
        own password — you will be signed in straight away, and this setup closes
        permanently once the account exists.
      </p>
      <Field label="Administrator name">
        <input {...FIELDS.setupAdmin.name} aria-label="Administrator name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Email address">
        <input {...FIELDS.setupAdmin.email} aria-label="Email address" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
      </Field>
      <Field label="Password (at least 8 characters)">
        <input {...FIELDS.setupAdmin.password} aria-label="Password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </Field>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={setup.isPending} className="w-full">
        {setup.isPending ? "Creating admin account…" : "Create admin account & sign in"}
      </PrimaryBtn>
    </form>
  );
}

// One-time owner reset for the existing admin account. Shown on the sign-in
// screen only while the reset is armed (a single-use code issued to the
// college owner exists and has not been used). The owner enters that code
// plus the new admin email and password; on success the code is consumed
// permanently server-side, this form disappears for everyone, and the owner
// is signed in as admin. No credentials are displayed anywhere here.
function ResetAdminForm({
  onDone,
  onCancel,
}: {
  onDone: (token: string, user: User) => void;
  onCancel: () => void;
}) {
  const [resetCode, setResetCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reset = useMutation({
    mutationFn: async () =>
      await api.resetAdminCredentials({ resetCode, email, newPassword: password }),
    onSuccess: (res) => onDone(res.token, res.user),
    onError: (e) =>
      setError(e instanceof Error ? e.message : "Reset failed. Please try again."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (!resetCode.trim()) return setError("Please enter the one-time reset code.");
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    if (password.length < 6) return setError("Please choose a password of at least 6 characters.");
    reset.mutate();
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="rounded-lg bg-[var(--gold)]/15 px-3 py-2 text-sm leading-relaxed text-[var(--text)]">
        Owner reset — this works once, with the one-time code issued to the
        college owner. It updates the existing admin account's email and
        password and signs you in; afterwards the reset closes permanently.
      </p>
      <Field label="One-time reset code">
        <input {...FIELDS.resetAdminCredentials.resetCode} aria-label="One-time reset code" className={inputCls} value={resetCode} onChange={(e) => setResetCode(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="New admin email address">
        <input {...FIELDS.resetAdminCredentials.email} aria-label="New admin email address" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
      </Field>
      <Field label="New admin password (at least 6 characters)">
        <input {...FIELDS.resetAdminCredentials.newPassword} aria-label="New admin password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </Field>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={reset.isPending} className="w-full">
        {reset.isPending ? "Resetting admin login…" : "Reset admin login & sign in"}
      </PrimaryBtn>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-12 w-full text-sm font-medium text-[var(--dim)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
      >
        Cancel — back to sign in
      </button>
    </form>
  );
}
