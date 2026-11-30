// Admin dashboard: full management of users, courses, departments, subjects,
// materials, marks, announcements, events, activities, enquiries and settings.

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
CalendarDays,
CheckCircle2,
ExternalLink,
FileText,
GraduationCap,
MailOpen,
Megaphone,
Settings as SettingsIcon,
Trophy,
Users,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import {
DeleteBtn,
EmptyState,
Field,
FormError,
GhostBtn,
KIND_LABEL,
Modal,
PrimaryBtn,
downloadMaterial,
filePayload,
fmtDateTime,
fmtEventDate,
inputCls,
type User,
} from "./lib";
import {

DashError,
DashLoading,
MarksEntry,
PasswordChanger,
PortalShell,
ProfileEditor,
UploadMaterialForm,
} from "./portal";

import { actionFields } from "./fields";

const FIELDS = actionFields();


type AdminData = ApiResponse<typeof api, "getAdminOverview">;
type StaffData = ApiResponse<typeof api, "getStaffDashboard">;
type AdminUser = AdminData["users"][number];
type AdminCourse = AdminData["courses"][number];
type AdminSubject = AdminData["subjects"][number];
type AdminAnnouncement = AdminData["announcements"][number];
type AdminEvent = AdminData["events"][number];
type AdminActivity = AdminData["activities"][number];

const TABS = [
  "Overview",
  "People",
  "Courses",
  "Departments",
  "Subjects",
  "Materials",
  "Marks",
  "Announcements",
  "Events",
  "Activities",
  "Enquiries",
  "Settings",
  "Profile",
];

export function AdminDashboard({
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
  const overview = useQuery({
    queryKey: ["admin-overview", token],
    queryFn: () => api.getAdminOverview({ token }),
  });
  const staffData = useQuery({
    queryKey: ["staff-dashboard", token],
    queryFn: () => api.getStaffDashboard({ token }),
    enabled: tab === "Marks" || tab === "Materials",
  });
  return (
    <PortalShell user={user} tabs={TABS} active={tab} onTab={setTab} onWebsite={onWebsite} onLogout={onLogout}>
      {overview.isPending ? (
        <DashLoading />
      ) : overview.error ? (
        <DashError message={overview.error instanceof Error ? overview.error.message : "Failed to load."} />
      ) : (
        <AdminBody
          data={overview.data}
          staffData={staffData.data ?? null}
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

function AdminBody({
  data,
  staffData,
  user,
  token,
  tab,
  onTab,
  onUserChange,
}: {
  data: AdminData;
  staffData: StaffData | null;
  user: User;
  token: string;
  tab: string;
  onTab: (t: string) => void;
  onUserChange: (u: User) => void;
}) {
  switch (tab) {
    case "People":
      return <PeopleManager token={token} data={data} />;
    case "Courses":
      return <CoursesManager token={token} data={data} />;
    case "Departments":
      return <DepartmentsManager token={token} data={data} />;
    case "Subjects":
      return <SubjectsManager token={token} data={data} />;
    case "Materials":
      return staffData ? (
        <div className="space-y-6">
          <UploadMaterialForm token={token} data={staffData} onUploaded={() => onTab("Materials")} />
          <AllMaterials token={token} data={data} />
        </div>
      ) : (
        <DashLoading />
      );
    case "Marks":
      return staffData ? <MarksEntry token={token} data={staffData} /> : <DashLoading />;
    case "Announcements":
      return <AnnouncementsManager token={token} data={data} />;
    case "Events":
      return <EventsManager token={token} data={data} />;
    case "Activities":
      return <ActivitiesManager token={token} data={data} />;
    case "Enquiries":
      return <EnquiriesManager token={token} data={data} />;
    case "Settings":
      return <SettingsManager token={token} data={data} />;
    case "Profile":
      return (
        <div>
          <ProfileEditor token={token} user={user} onUserChange={onUserChange} />
          <PasswordChanger token={token} />
        </div>
      );
    default:
      return <AdminOverview data={data} onTab={onTab} />;
  }
}

function StatCard({
  icon,
  label,
  value,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--gold)]"
    >
      <span className="flex items-center gap-2 text-[var(--dim)]">{icon}</span>
      <span className="mt-2 block font-display text-3xl font-bold text-[var(--text)]">{value}</span>
      <span className="text-sm text-[var(--dim)]">{label}</span>
    </button>
  );
}

function AdminOverview({ data, onTab }: { data: AdminData; onTab: (t: string) => void }) {
  const pending = data.enquiries.filter((e) => !e.handled).length;
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-[#0a1f44] p-6 text-white">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">Administration</h2>
        <p className="mt-1 text-sm text-white/75">
          Manage the whole platform — people, academics, content and communication — from here.
        </p>
      </section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<Users className="h-5 w-5" />} label="Students" value={data.users.filter((u) => u.role === "student").length} onClick={() => onTab("People")} />
        <StatCard icon={<GraduationCap className="h-5 w-5" />} label="Staff" value={data.users.filter((u) => u.role === "staff").length} onClick={() => onTab("People")} />
        <StatCard icon={<Users className="h-5 w-5" />} label="Alumni" value={data.users.filter((u) => u.role === "alumni").length} onClick={() => onTab("People")} />
        <StatCard icon={<FileText className="h-5 w-5" />} label="Study materials" value={data.materials.length} onClick={() => onTab("Materials")} />
        <StatCard icon={<GraduationCap className="h-5 w-5" />} label="Courses" value={data.courses.length} onClick={() => onTab("Courses")} />
        <StatCard icon={<FileText className="h-5 w-5" />} label="Subjects" value={data.subjects.length} onClick={() => onTab("Subjects")} />
        <StatCard icon={<CalendarDays className="h-5 w-5" />} label="Events" value={data.events.length} onClick={() => onTab("Events")} />
        <StatCard icon={<MailOpen className="h-5 w-5" />} label="Pending enquiries" value={pending} onClick={() => onTab("Enquiries")} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Latest announcements">
          <h3 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold text-[var(--text)]">
            <Megaphone className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Latest announcements
          </h3>
          {data.announcements.length === 0 ? (
            <EmptyState text="No announcements yet. Publish the first one from the Announcements tab." />
          ) : (
            <div className="space-y-2">
              {data.announcements.slice(0, 3).map((a) => (
                <div key={a.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="font-semibold text-[var(--text)]">{a.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-[var(--dim)]">{a.body}</p>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    For {a.audience} · {fmtDateTime(a.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
        <section aria-label="Sports and NSS">
          <h3 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold text-[var(--text)]">
            <Trophy className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Sports & NSS records
          </h3>
          {data.activities.length === 0 ? (
            <EmptyState text="No sports or NSS records yet. Add them from the Activities tab." />
          ) : (
            <div className="space-y-2">
              {data.activities.slice(0, 4).map((a) => (
                <div key={a.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="font-semibold text-[var(--text)]">
                    {a.title}
                    <span className="ml-2 rounded-full bg-[#0a1f44]/5 px-2 py-0.5 text-[11px] font-semibold uppercase text-[var(--dim)]">
                      {a.kind}
                    </span>
                  </p>
                  {a.achievement ? (
                    <p className="mt-0.5 text-sm text-[var(--dim)]">{a.achievement}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

function PeopleManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<string>("student");
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteUser({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  const people = data.users.filter((u) => u.role === role);
  const courseName = new Map(data.courses.map((c) => [c.id, c.name]));
  const deptName = new Map(data.departments.map((d) => [d.id, d.name]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["student", "staff", "alumni", "admin"] as const).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={role === r}
            onClick={() => setRole(r)}
            className={`min-h-10 rounded-full px-4 py-2 text-sm font-medium capitalize ${
              role === r
                ? "bg-[#0a1f44] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {r === "admin" ? "Admins" : `${r}s`} ({data.users.filter((u) => u.role === r).length})
          </button>
        ))}
        <span className="ml-auto">
          <PrimaryBtn onClick={() => setEditing("new")}>Add {role}</PrimaryBtn>
        </span>
      </div>
      <FormError message={error} />
      {people.length === 0 ? (
        <EmptyState
          text={
            role === "student"
              ? "No student accounts yet. Students can register themselves, or you can add one here."
              : `No ${role} accounts yet. Add the first one here.`
          }
        />
      ) : (
        <div className="space-y-2">
          {people.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0a1f44] font-display font-bold text-[var(--gold)]">
                {u.name.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">
                  {u.name}
                  {u.status === "disabled" ? (
                    <span className="ml-2 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                      Disabled
                    </span>
                  ) : null}
                </p>
                <p className="truncate text-xs text-[var(--dim)]">
                  {[
                    u.email,
                    u.phone,
                    u.courseId != null ? courseName.get(u.courseId) : null,
                    u.semester ? `Sem ${u.semester}` : null,
                    u.departmentId != null ? deptName.get(u.departmentId) : null,
                    u.qualification,
                    u.graduationYear ? `Class of ${u.graduationYear}` : null,
                    u.profession,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <GhostBtn onClick={() => setEditing(u)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete account ${u.name}`} pending={del.isPending} onDelete={() => del.mutate(u.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <UserForm
          token={token}
          data={data}
          role={role as AdminUser["role"]}
          existing={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function UserForm({
  token,
  data,
  role,
  existing,
  onClose,
}: {
  token: string;
  data: AdminData;
  role: AdminUser["role"];
  existing: AdminUser | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [formRole, setFormRole] = useState<AdminUser["role"]>(existing?.role ?? role);
  const [name, setName] = useState(existing?.name ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [status, setStatus] = useState<"active" | "disabled">(existing?.status ?? "active");
  const [courseId, setCourseId] = useState(existing?.courseId ? String(existing.courseId) : "");
  const [semester, setSemester] = useState(existing?.semester ? String(existing.semester) : "");
  const [departmentId, setDepartmentId] = useState(existing?.departmentId ? String(existing.departmentId) : "");
  const [qualification, setQualification] = useState(existing?.qualification ?? "");
  const [expertise, setExpertise] = useState(existing?.expertise ?? "");
  const [responsibilities, setResponsibilities] = useState(existing?.responsibilities ?? "");
  const [graduationYear, setGraduationYear] = useState(existing?.graduationYear ? String(existing.graduationYear) : "");
  const [profession, setProfession] = useState(existing?.profession ?? "");
  const [achievement, setAchievement] = useState(existing?.achievement ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveUser({
        token,
        id: existing?.id ?? null,
        role: formRole,
        name,
        email,
        password,
        phone,
        status,
        courseId: courseId ? Number(courseId) : null,
        semester: semester ? Number(semester) : null,
        departmentId: departmentId ? Number(departmentId) : null,
        qualification,
        expertise,
        responsibilities,
        graduationYear: graduationYear ? Number(graduationYear) : null,
        profession,
        achievement,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the account."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter the full name.");
    if (!email.includes("@")) return setError("Please enter a valid email.");
    if (!existing && password.length < 6) return setError("Set a password of at least 6 characters.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add account"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Role">
            <select aria-label="Role" className={inputCls} value={formRole} onChange={(e) => setFormRole(e.target.value as AdminUser["role"])}>
              <option value="student">Student</option>
              <option value="staff">Staff</option>
              <option value="alumni">Alumni</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <Field label="Status">
            <select aria-label="Status" className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </Field>
        </div>
        <Field label="Full name">
          <input {...FIELDS.saveUser.name} aria-label="Full name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email">
            <input {...FIELDS.saveUser.email} aria-label="Email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={existing ? "New password (leave blank to keep)" : "Password"}>
            <input {...FIELDS.saveUser.password} aria-label="Password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <Field label="Phone">
          <input {...FIELDS.saveUser.phone} aria-label="Phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </Field>
        {formRole === "student" || formRole === "alumni" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Course">
              <select aria-label="Course" className={inputCls} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">No course</option>
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </select>
            </Field>
            {formRole === "student" ? (
              <Field label="Semester">
                <select aria-label="Semester" className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value)}>
                  <option value="">—</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Semester {n}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="Year of graduation">
                <input {...FIELDS.saveUser.graduationYear} aria-label="Year of graduation" className={inputCls} value={graduationYear} onChange={(e) => setGraduationYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" />
              </Field>
            )}
          </div>
        ) : null}
        {formRole === "staff" ? (
          <>
            <Field label="Department">
              <select aria-label="Department" className={inputCls} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">No department</option>
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Qualification & educational details">
              <input {...FIELDS.saveUser.qualification} aria-label="Qualification" className={inputCls} value={qualification} onChange={(e) => setQualification(e.target.value)} />
            </Field>
            <Field label="Area of expertise">
              <input {...FIELDS.saveUser.expertise} aria-label="Area of expertise" className={inputCls} value={expertise} onChange={(e) => setExpertise(e.target.value)} />
            </Field>
            <Field label="Academic responsibilities">
              <textarea {...FIELDS.saveUser.responsibilities} aria-label="Academic responsibilities" className={inputCls} rows={2} value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} />
            </Field>
          </>
        ) : null}
        {formRole === "alumni" ? (
          <>
            <Field label="Current profession">
              <input {...FIELDS.saveUser.profession} aria-label="Current profession" className={inputCls} value={profession} onChange={(e) => setProfession(e.target.value)} />
            </Field>
            <Field label="Professional achievements">
              <textarea {...FIELDS.saveUser.achievement} aria-label="Professional achievements" className={inputCls} rows={2} value={achievement} onChange={(e) => setAchievement(e.target.value)} />
            </Field>
          </>
        ) : null}
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save account"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Courses / Departments / Subjects
// ---------------------------------------------------------------------------

function CoursesManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminCourse | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteCourse({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Courses</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Add course</PrimaryBtn>
      </div>
      <FormError message={error} />
      {data.courses.length === 0 ? (
        <EmptyState text="No courses yet. Add the college's PU and Degree courses here." />
      ) : (
        <div className="space-y-2">
          {data.courses.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">
                  {c.name}
                  <span className="ml-2 rounded-full bg-[#0a1f44] px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-soft)]">
                    {c.category}
                  </span>
                </p>
                <p className="text-xs text-[var(--dim)]">
                  {[c.departmentName, `${c.semesters} semesters`, `${c.subjectCount} subjects`].filter(Boolean).join(" · ")}
                </p>
                {c.description ? <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{c.description}</p> : null}
              </div>
              <GhostBtn onClick={() => setEditing(c)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete course ${c.name}`} pending={del.isPending} onDelete={() => del.mutate(c.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <CourseForm token={token} data={data} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function CourseForm({
  token,
  data,
  existing,
  onClose,
}: {
  token: string;
  data: AdminData;
  existing: AdminCourse | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(existing?.name ?? "");
  const [category, setCategory] = useState<"PU" | "Degree">(existing?.category ?? "Degree");
  const [departmentId, setDepartmentId] = useState(existing?.departmentId ? String(existing.departmentId) : "");
  const [semesters, setSemesters] = useState(existing ? String(existing.semesters) : "6");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveCourse({
        token,
        id: existing?.id ?? null,
        name,
        category,
        departmentId: departmentId ? Number(departmentId) : null,
        semesters: Number(semesters) || 6,
        description,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the course."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter the course name.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add course"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Course name">
          <input {...FIELDS.saveCourse.name} aria-label="Course name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. BCA, PU Science" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select aria-label="Category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              <option value="PU">PU</option>
              <option value="Degree">Degree</option>
            </select>
          </Field>
          <Field label="Number of semesters">
            <input {...FIELDS.saveCourse.semesters} aria-label="Number of semesters" className={inputCls} value={semesters} onChange={(e) => setSemesters(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} inputMode="numeric" />
          </Field>
        </div>
        <Field label="Department">
          <select aria-label="Department" className={inputCls} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">No department</option>
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <textarea {...FIELDS.saveCourse.description} aria-label="Course description" className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save course"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

function DepartmentsManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminData["departments"][number] | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteDepartment({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Departments</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Add department</PrimaryBtn>
      </div>
      <FormError message={error} />
      {data.departments.length === 0 ? (
        <EmptyState text="No departments yet. Add the college's departments here." />
      ) : (
        <div className="space-y-2">
          {data.departments.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">{d.name}</p>
                <p className="text-sm text-[var(--dim)]">{d.description}</p>
              </div>
              <GhostBtn onClick={() => setEditing(d)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete department ${d.name}`} pending={del.isPending} onDelete={() => del.mutate(d.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <DepartmentForm token={token} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function DepartmentForm({
  token,
  existing,
  onClose,
}: {
  token: string;
  existing: AdminData["departments"][number] | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveDepartment({ token, id: existing?.id ?? null, name, description }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the department."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter the department name.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add department"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Department name">
          <input {...FIELDS.saveDepartment.name} aria-label="Department name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description">
          <textarea {...FIELDS.saveDepartment.description} aria-label="Department description" className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save department"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

function SubjectsManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminSubject | "new" | null>(null);
  const [courseFilter, setCourseFilter] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteSubject({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  const subjects = courseFilter
    ? data.subjects.filter((s) => s.courseId === Number(courseFilter))
    : data.subjects;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Subjects</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Add subject</PrimaryBtn>
      </div>
      <div className="max-w-xs">
        <Field label="Filter by course">
          <select aria-label="Filter by course" className={inputCls} value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
            <option value="">All courses</option>
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <FormError message={error} />
      {subjects.length === 0 ? (
        <EmptyState text="No subjects here yet. Add subjects course-wise and semester-wise so staff can upload materials and enter marks." />
      ) : (
        <div className="space-y-2">
          {subjects.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">{s.name}</p>
                <p className="text-xs text-[var(--dim)]">
                  {s.courseName} · Semester {s.semester}
                  {s.code ? ` · ${s.code}` : ""}
                </p>
              </div>
              <GhostBtn onClick={() => setEditing(s)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete subject ${s.name}`} pending={del.isPending} onDelete={() => del.mutate(s.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <SubjectForm token={token} data={data} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function SubjectForm({
  token,
  data,
  existing,
  onClose,
}: {
  token: string;
  data: AdminData;
  existing: AdminSubject | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [courseId, setCourseId] = useState(existing ? String(existing.courseId) : data.courses[0] ? String(data.courses[0].id) : "");
  const [semester, setSemester] = useState(existing ? String(existing.semester) : "1");
  const [name, setName] = useState(existing?.name ?? "");
  const [code, setCode] = useState(existing?.code ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveSubject({
        token,
        id: existing?.id ?? null,
        courseId: Number(courseId),
        semester: Number(semester),
        name,
        code,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the subject."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (!courseId) return setError("Please select a course.");
    if (name.trim().length < 2) return setError("Please enter the subject name.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add subject"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Course">
            <select aria-label="Course" className={inputCls} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.category})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Semester">
            <select aria-label="Semester" className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Semester {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Subject name">
          <input {...FIELDS.saveSubject.name} aria-label="Subject name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Subject code (optional)">
          <input {...FIELDS.saveSubject.code} aria-label="Subject code" className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. BCA-301" />
        </Field>
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save subject"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Materials (admin view of all)
// ---------------------------------------------------------------------------

function AllMaterials({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteMaterial({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <section aria-label="All materials">
      <h2 className="mb-3 font-display text-2xl font-semibold text-[var(--text)]">All study materials</h2>
      <FormError message={error} />
      {data.materials.length === 0 ? (
        <EmptyState text="No materials uploaded yet." />
      ) : (
        <div className="space-y-2">
          {data.materials.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">{m.title}</p>
                <p className="text-xs text-[var(--dim)]">
                  {[KIND_LABEL[m.kind], m.courseName, m.subjectName, m.uploadedByName ? `by ${m.uploadedByName}` : null, fmtDateTime(m.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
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
                className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--gold)] disabled:opacity-50"
              >
                Open
              </button>
              <DeleteBtn label={`Delete material ${m.title}`} pending={del.isPending} onDelete={() => del.mutate(m.id)} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Announcements / Events / Activities
// ---------------------------------------------------------------------------

function AnnouncementsManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminAnnouncement | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteAnnouncement({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Announcements</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Publish announcement</PrimaryBtn>
      </div>
      <FormError message={error} />
      {data.announcements.length === 0 ? (
        <EmptyState text="No announcements yet. Publish one to reach students, staff or everyone." />
      ) : (
        <div className="space-y-2">
          {data.announcements.map((a) => (
            <div key={a.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">
                  {a.title}
                  {a.pinned ? (
                    <span className="ml-2 rounded-full bg-[var(--gold)]/20 px-2 py-0.5 text-[11px] font-semibold">Pinned</span>
                  ) : null}
                </p>
                <p className="mt-0.5 line-clamp-2 text-sm text-[var(--dim)]">{a.body}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">
                  For {a.audience} · {fmtDateTime(a.createdAt)}
                </p>
              </div>
              <GhostBtn onClick={() => setEditing(a)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete announcement ${a.title}`} pending={del.isPending} onDelete={() => del.mutate(a.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <AnnouncementForm token={token} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function AnnouncementForm({
  token,
  existing,
  onClose,
}: {
  token: string;
  existing: AdminAnnouncement | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [audience, setAudience] = useState<"all" | "students" | "staff">(existing?.audience ?? "all");
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveAnnouncement({ token, id: existing?.id ?? null, title, body, audience, pinned }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the announcement."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (title.trim().length < 2) return setError("Please enter a title.");
    if (body.trim().length < 2) return setError("Please write the announcement.");
    save.mutate();
  }
  return (
    <Modal title={existing ? "Edit announcement" : "Publish announcement"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Title">
          <input {...FIELDS.saveAnnouncement.title} aria-label="Announcement title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Message">
          <textarea {...FIELDS.saveAnnouncement.body} aria-label="Announcement message" className={inputCls} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Audience">
            <select aria-label="Audience" className={inputCls} value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)}>
              <option value="all">Everyone (public + portals)</option>
              <option value="students">Students only</option>
              <option value="staff">Staff only</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-[var(--text)]">
            <input
              type="checkbox"
              aria-label="Pin this announcement"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-5 w-5 accent-[#0a1f44]"
            />
            Pin to the top
          </label>
        </div>
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : existing ? "Save changes" : "Publish"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

const EVENT_CATEGORIES = [
  "College Festival",
  "Cultural Programme",
  "Technical Event",
  "Workshop",
  "Seminar",
  "Annual Celebration",
  "Sports",
  "NSS",
  "General",
];

function EventsManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminEvent | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteEvent({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Events</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Add event</PrimaryBtn>
      </div>
      <FormError message={error} />
      {data.events.length === 0 ? (
        <EmptyState text="No events yet. Add festivals, cultural programmes, workshops, seminars and celebrations here." />
      ) : (
        <div className="space-y-2">
          {data.events.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              {e.imageUrl ? (
                <img src={e.imageUrl} alt={`Photograph from ${e.title}`} className="h-14 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">{e.title}</p>
                <p className="text-xs text-[var(--dim)]">
                  {[fmtEventDate(e.eventDate), e.category, e.venue].filter(Boolean).join(" · ")}
                </p>
              </div>
              <GhostBtn onClick={() => setEditing(e)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete event ${e.title}`} pending={del.isPending} onDelete={() => del.mutate(e.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <EventForm token={token} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function EventForm({
  token,
  existing,
  onClose,
}: {
  token: string;
  existing: AdminEvent | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [category, setCategory] = useState(existing?.category ?? "General");
  const [eventDate, setEventDate] = useState(existing?.eventDate ?? "");
  const [venue, setVenue] = useState(existing?.venue ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveEvent({
        token,
        id: existing?.id ?? null,
        title,
        category,
        eventDate,
        venue,
        description,
        removeImage,
        image: image ? await filePayload(image) : null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the event."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (title.trim().length < 2) return setError("Please enter the event title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return setError("Please pick the event date.");
    if (image && image.size > 10_000_000) return setError("Image is too large — keep it under 10 MB.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.title}` : "Add event"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Event title">
          <input {...FIELDS.saveEvent.title} aria-label="Event title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select aria-label="Event category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input aria-label="Event date" type="date" className={inputCls} value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Venue">
          <input {...FIELDS.saveEvent.venue} aria-label="Event venue" className={inputCls} value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. College auditorium" />
        </Field>
        <Field label="Description">
          <textarea {...FIELDS.saveEvent.description} aria-label="Event description" className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Event photograph (optional)">
          <input aria-label="Event photograph" type="file" accept="image/*" className={inputCls} onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </Field>
        {existing?.imageUrl && !removeImage ? (
          <button type="button" onClick={() => setRemoveImage(true)} className="min-h-9 text-sm font-medium text-[var(--danger)]">
            Remove current photograph
          </button>
        ) : null}
        {removeImage ? <p className="text-sm text-[var(--dim)]">The current photograph will be removed on save.</p> : null}
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save event"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

function ActivitiesManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminActivity | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteActivity({ token, id }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Delete failed."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Sports & NSS activities</h2>
        <PrimaryBtn onClick={() => setEditing("new")}>Add activity</PrimaryBtn>
      </div>
      <FormError message={error} />
      {data.activities.length === 0 ? (
        <EmptyState text="No activities yet. Record sports competitions, achievements, NSS camps and community service here." />
      ) : (
        <div className="space-y-2">
          {data.activities.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--text)]">
                  {a.title}
                  <span className="ml-2 rounded-full bg-[#0a1f44]/5 px-2 py-0.5 text-[11px] font-semibold uppercase text-[var(--dim)]">
                    {a.kind}
                  </span>
                </p>
                <p className="text-xs text-[var(--dim)]">
                  {[a.activityDate ? fmtEventDate(a.activityDate) : null, a.achievement].filter(Boolean).join(" · ")}
                </p>
                {a.description ? <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{a.description}</p> : null}
              </div>
              <GhostBtn onClick={() => setEditing(a)}>Edit</GhostBtn>
              <DeleteBtn label={`Delete activity ${a.title}`} pending={del.isPending} onDelete={() => del.mutate(a.id)} />
            </div>
          ))}
        </div>
      )}
      {editing ? (
        <ActivityForm token={token} existing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function ActivityForm({
  token,
  existing,
  onClose,
}: {
  token: string;
  existing: AdminActivity | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"sports" | "nss">(existing?.kind ?? "sports");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [activityDate, setActivityDate] = useState(existing?.activityDate ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [achievement, setAchievement] = useState(existing?.achievement ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveActivity({
        token,
        id: existing?.id ?? null,
        kind,
        title,
        activityDate: activityDate || null,
        description,
        achievement,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the activity."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (title.trim().length < 2) return setError("Please enter the activity title.");
    save.mutate();
  }
  return (
    <Modal title={existing ? `Edit ${existing.title}` : "Add activity"} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Type">
            <select aria-label="Activity type" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="sports">Sports</option>
              <option value="nss">NSS</option>
            </select>
          </Field>
          <Field label="Date (optional)">
            <input aria-label="Activity date" type="date" className={inputCls} value={activityDate} onChange={(e) => setActivityDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Title">
          <input {...FIELDS.saveActivity.title} aria-label="Activity title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Description">
          <textarea {...FIELDS.saveActivity.description} aria-label="Activity description" className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Achievement / outcome (optional)">
          <input {...FIELDS.saveActivity.achievement} aria-label="Achievement" className={inputCls} value={achievement} onChange={(e) => setAchievement(e.target.value)} placeholder="e.g. Won the inter-college cricket trophy" />
        </Field>
        <FormError message={error} />
        <div className="flex gap-2 pt-1">
          <PrimaryBtn type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save activity"}
          </PrimaryBtn>
          <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Enquiries + Settings
// ---------------------------------------------------------------------------

function EnquiriesManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: async (args: { id: number; handled: boolean }) =>
      await api.setEnquiryHandled({ token, ...args }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => setError(e instanceof Error ? e.message : "Update failed."),
  });
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-semibold text-[var(--text)]">Contact enquiries</h2>
      <FormError message={error} />
      {data.enquiries.length === 0 ? (
        <EmptyState text="No enquiries yet. Messages sent from the website's contact form arrive here." />
      ) : (
        <div className="space-y-2">
          {data.enquiries.map((e) => (
            <article
              key={e.id}
              className={`rounded-xl border p-4 ${
                e.handled
                  ? "border-[var(--border)] bg-[var(--surface-alt)] opacity-75"
                  : "border-[var(--gold)]/60 bg-[var(--surface)]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-[var(--text)]">{e.name}</p>
                <span className="text-xs text-[var(--dim)]">
                  {[e.phone, e.email].filter(Boolean).join(" · ")}
                </span>
                <span className="ml-auto text-xs text-[var(--dim)]">{fmtDateTime(e.createdAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--dim)]">{e.message}</p>
              <button
                type="button"
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({ id: e.id, handled: !e.handled })}
                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium hover:border-[var(--gold)] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {e.handled ? "Mark as pending" : "Mark as handled"}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function SettingsManager({ token, data }: { token: string; data: AdminData }) {
  const queryClient = useQueryClient();
  const s = data.settings;
  const [about, setAbout] = useState(s.about);
  const [vision, setVision] = useState(s.vision);
  const [mission, setMission] = useState(s.mission);
  const [externalMax, setExternalMax] = useState(String(s.externalMax));
  const [internalMax, setInternalMax] = useState(String(s.internalMax));
  const [assessmentNote, setAssessmentNote] = useState(s.assessmentNote);
  const [driveLink, setDriveLink] = useState(s.driveLink);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () =>
      await api.saveSettings({
        token,
        about,
        vision,
        mission,
        externalMax: Number(externalMax) || 80,
        internalMax: Number(internalMax) || 0,
        assessmentNote,
      }),
    onSuccess: () => {
      setSavedMsg("Website content and assessment settings saved.");
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save settings."),
  });
  const saveDrive = useMutation({
    mutationFn: async () => await api.saveDriveLink({ token, driveLink: driveLink.trim() }),
    onSuccess: () => {
      setSavedMsg("Study-materials Drive link saved.");
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the Drive link."),
  });
  return (
    <div className="space-y-6">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          setError(null);
          setSavedMsg(null);
          save.mutate();
        }}
        className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]">
          <SettingsIcon className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Website content
        </h2>
        <Field label="About the college">
          <textarea {...FIELDS.saveSettings.about} aria-label="About the college" className={inputCls} rows={4} value={about} onChange={(e) => setAbout(e.target.value)} />
        </Field>
        <div className="grid gap-3 lg:grid-cols-2">
          <Field label="Vision">
            <textarea {...FIELDS.saveSettings.vision} aria-label="Vision" className={inputCls} rows={3} value={vision} onChange={(e) => setVision(e.target.value)} />
          </Field>
          <Field label="Mission">
            <textarea {...FIELDS.saveSettings.mission} aria-label="Mission" className={inputCls} rows={3} value={mission} onChange={(e) => setMission(e.target.value)} />
          </Field>
        </div>
        <h3 className="pt-2 font-display text-xl font-semibold text-[var(--text)]">Assessment structure</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="External exam maximum marks">
            <input {...FIELDS.saveSettings.externalMax} aria-label="External exam maximum marks" className={inputCls} value={externalMax} onChange={(e) => setExternalMax(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} inputMode="numeric" />
          </Field>
          <Field label="Internal assessment maximum marks">
            <input {...FIELDS.saveSettings.internalMax} aria-label="Internal assessment maximum marks" className={inputCls} value={internalMax} onChange={(e) => setInternalMax(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} inputMode="numeric" />
          </Field>
        </div>
        <Field label="Assessment note shown with marks">
          <input {...FIELDS.saveSettings.assessmentNote} aria-label="Assessment note" className={inputCls} value={assessmentNote} onChange={(e) => setAssessmentNote(e.target.value)} />
        </Field>
        <PrimaryBtn type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save content & assessment"}
        </PrimaryBtn>
      </form>

      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          setError(null);
          setSavedMsg(null);
          saveDrive.mutate();
        }}
        className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <h3 className="font-display text-xl font-semibold text-[var(--text)]">
          Study-materials Google Drive link
        </h3>
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Paste the link to the college's shared Drive folder for study materials. It appears
          in the E-Learning section and in student dashboards. Leave it empty to hide the
          button until the folder is ready.
        </p>
        <Field label="Drive folder link">
          <input {...FIELDS.saveDriveLink.driveLink} aria-label="Drive folder link" className={inputCls} value={driveLink} onChange={(e) => setDriveLink(e.target.value)} placeholder="https://drive.google.com/…" inputMode="url" />
        </Field>
        {driveLink.trim() ? (
          <a href={driveLink.trim()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-[var(--text)] underline decoration-[var(--gold)] decoration-2 underline-offset-4">
            Test the link <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}
        <div>
          <PrimaryBtn type="submit" disabled={saveDrive.isPending}>
            {saveDrive.isPending ? "Saving…" : "Save Drive link"}
          </PrimaryBtn>
        </div>
      </form>
      <FormError message={error} />
      {savedMsg ? (
        <p className="rounded-lg bg-emerald-600/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300" role="status">
          {savedMsg}
        </p>
      ) : null}
    </div>
  );
}
