// Public-facing college website — split into separate pages, one per
// section, with its own layout: Home, About, Academic Programs,
// Departments, Faculty & Staff, Events, Sports, NSS, Alumni, Laboratory,
// E-Learning and Contact. Navigation is client-side page state; every
// page has active highlighting in the top nav and a clear way back Home.

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  HeartHandshake,
  Home,
  Library,
  MapPin,
  Menu,
  MessageCircle,
  MonitorSmartphone,
  Phone,
  Pin,
  Star,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { api } from "./api";
import {
  CollegeLogo,
  EmptyState,
  Field,
  FormError,
  KIND_LABEL,
  Modal,
  PrimaryBtn,
  SectionHead,
  downloadMaterial,
  fmtDateTime,
  fmtEventDate,
  inputCls,
  todayStr,
  type Course,
  type Material,
  type PublicSiteData,
  type User,
} from "./lib";
import entranceImg from "./assets/campus-entrance.jpg";
import buildingImg from "./assets/official-building.jpg";
import computerLabImg from "./assets/official-computer-lab.jpg";
import bcaLabImg from "./assets/official-bca-lab.jpg";
import scienceImg from "./assets/official-science-class.jpg";
import commerceImg from "./assets/official-commerce-class.jpg";
import degreeImg from "./assets/official-degree-students.jpg";
import classroomImg from "./assets/official-classroom-wide.jpg";
import activitiesImg from "./assets/official-student-activities.jpg";
import studyImg from "./assets/official-study-hours.jpg";
import teachingImg from "./assets/official-teaching.jpg";
import admissionsVideo from "./assets/admissions-celebration.mp4";

import { actionFields } from "./fields";

const FIELDS = actionFields();

const ADDRESS = "1st Main, 4th Cross, Anusanagar, Mantralayam Road, Raichur, Karnataka 584103";
const PHONE_DISPLAY = "074068 39000";
const PHONE_TEL = "tel:+917406839000";
const WHATSAPP = "https://wa.me/917406839000";
const MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Vedanta+College+Raichur+Mantralayam+Road";

export type PageId =
  | "home"
  | "about"
  | "programs"
  | "departments"
  | "faculty"
  | "events"
  | "sports"
  | "nss"
  | "laboratory"
  | "elearning"
  | "contact";

const NAV: { id: PageId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "programs", label: "Academic Programs" },
  { id: "departments", label: "Departments" },
  { id: "faculty", label: "Faculty & Staff" },
  { id: "events", label: "Events & Activities" },
  { id: "sports", label: "Sports" },
  { id: "nss", label: "NSS Activities" },
  { id: "laboratory", label: "Laboratory" },
  { id: "elearning", label: "E-Learning" },
  { id: "contact", label: "Contact Us" },
];

/* Duration label derived from the course's stored semester count:
   PU runs in years (Year 1–2), degrees in semesters — both are shown. */
function courseDuration(course: Course): string {
  const years = course.semesters / 2;
  const yearPart = Number.isInteger(years)
    ? `${years} ${years === 1 ? "year" : "years"}`
    : `${course.semesters} semesters`;
  return course.category === "PU"
    ? yearPart
    : `${yearPart} · ${course.semesters} semesters`;
}

function coursePhoto(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("science")) return scienceImg;
  if (n.includes("bca")) return bcaLabImg;
  if (n.includes("commerce") || n.includes("b.com") || n.includes("bcom")) return commerceImg;
  if (n.includes("bba")) return degreeImg;
  if (n === "ba" || n.includes("arts")) return teachingImg;
  return classroomImg;
}

const glassCard = "glass-surface rounded-2xl";
const cardCls = "glass-surface rounded-2xl";

/* Per-page SEO: the public site is a single-page app whose pages are
   client-side views, so each view sets its own document title and meta
   description (and matching Open Graph values) while it is open. Copy uses
   only the college's verified facts — name, place, phone, programmes as
   configured on this site — nothing invented. */
const SITE_BASE = "https://vedantha-college-full-stack-website-zeta.vercel.app";
const PAGE_SEO: Record<PageId, { title: string; description: string }> = {
  home: {
    title: "Vedantha College, Raichur — PU & Degree College on Mantralayam Road",
    description:
      "Vedantha College, Raichur — PU Science and Commerce and degree programmes (BCA, B.Com, BBA, BA) on Mantralayam Road. Check internal assessment marks, download subject-wise notes and follow campus events on the college's digital platform.",
  },
  about: {
    title: "About Vedantha College, Raichur — Vision, Mission & Assessment",
    description:
      "About Vedantha College, Raichur: the college's vision, mission, its alumni, and how students are assessed — 80 external + 20 internal marks, subject to college confirmation.",
  },
  programs: {
    title: "Academic Programs — PU & Degree Courses | Vedantha College, Raichur",
    description:
      "PU and degree programmes at Vedantha College, Raichur, organised semester-wise with subjects, study materials and internal assessment: PU Science, PU Commerce, BCA, B.Com, BBA and BA.",
  },
  departments: {
    title: "Departments | Vedantha College, Raichur",
    description:
      "The academic departments of Vedantha College, Raichur, and the PU and degree programmes each department supports.",
  },
  faculty: {
    title: "Faculty & Staff | Vedantha College, Raichur",
    description:
      "Teaching and administrative staff of Vedantha College, Raichur, with their qualifications, expertise and responsibilities.",
  },
  events: {
    title: "Events & Activities | Vedantha College, Raichur",
    description:
      "College festivals, cultural programmes, technical events, workshops, seminars and annual celebrations at Vedantha College, Raichur.",
  },
  sports: {
    title: "Sports | Vedantha College, Raichur",
    description:
      "Sports activities, competitions, student participation and achievements at Vedantha College, Raichur.",
  },
  nss: {
    title: "NSS Activities | Vedantha College, Raichur",
    description:
      "NSS activities, social service programmes and community development work by students of Vedantha College, Raichur.",
  },
  laboratory: {
    title: "Laboratory — Computer & Science Labs | Vedantha College, Raichur",
    description:
      "Computer and science laboratories at Vedantha College, Raichur — practical learning spaces for PU and degree students, with subject-wise lab materials in E-Learning.",
  },
  elearning: {
    title: "E-Learning — Notes & Question Papers | Vedantha College, Raichur",
    description:
      "The digital academic library of Vedantha College, Raichur: subject-wise notes, question papers and practical resources for PU and degree courses.",
  },
  contact: {
    title: "Contact Vedantha College, Raichur — Address, Phone & Hours",
    description:
      "Contact Vedantha College: 1st Main, 4th Cross, Anusanagar, Mantralayam Road, Raichur 584103. Phone 074068 39000. Open Monday–Saturday, 9 AM–7 PM; Sunday closed.",
  },
};

function setMeta(selector: string, attr: "content", value: string, key: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    const [name, val] = key.split("=");
    if (name && val) el.setAttribute(name, val);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function applyPageSeo(page: PageId) {
  const seo = PAGE_SEO[page];
  document.title = seo.title;
  setMeta('meta[name="description"]', "content", seo.description, "name=description");
  setMeta('meta[property="og:title"]', "content", seo.title, "property=og:title");
  setMeta('meta[property="og:description"]', "content", seo.description, "property=og:description");
  setMeta('meta[property="og:url"]', "content", `${SITE_BASE}/`, "property=og:url");
  setMeta('meta[name="twitter:title"]', "content", seo.title, "name=twitter:title");
  setMeta('meta[name="twitter:description"]', "content", seo.description, "name=twitter:description");
}

export function PublicSite({
  data,
  user,
  onSignIn,
  onRegister,
  onOpenDashboard,
  onLogout,
}: {
  data: PublicSiteData;
  user: User | null;
  onSignIn: () => void;
  onRegister: () => void;
  onOpenDashboard: () => void;
  onLogout: () => void;
}) {
  const [page, setPage] = useState<PageId>("home");
  const [menuOpen, setMenuOpen] = useState(false);
  // Programme filter shared by the Home preview and the Academic Programs
  // page: "all", or the id of the single programme to show.
  const [programFilter, setProgramFilter] = useState<number | "all">("all");
  // Detail dialogs opened from the programme / department / faculty cards.
  const [programDetail, setProgramDetail] = useState<Course | null>(null);
  const [deptDetail, setDeptDetail] = useState<PublicSiteData["departments"][number] | null>(null);
  const [facultyDetail, setFacultyDetail] = useState<PublicSiteData["faculty"][number] | null>(null);
  const { settings } = data;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    setMenuOpen(false);
    applyPageSeo(page);
  }, [page]);

  const go = (p: PageId) => setPage(p);
  const today = todayStr();
  const upcoming = data.events.filter((e) => e.eventDate >= today);
  const past = data.events.filter((e) => e.eventDate < today);
  const sports = data.activities.filter((a) => a.kind === "sports");
  const nss = data.activities.filter((a) => a.kind === "nss");
  const puCourses = data.courses.filter((c) => c.category === "PU");
  const degreeCourses = data.courses.filter((c) => c.category === "Degree");
  const visiblePu = programFilter === "all" ? puCourses : puCourses.filter((c) => c.id === programFilter);
  const visibleDegree = programFilter === "all" ? degreeCourses : degreeCourses.filter((c) => c.id === programFilter);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      {/* ── Navigation ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-[var(--gold)]/25 bg-[#0a1f44]/85 shadow-[0_12px_40px_rgba(6,21,48,0.35)] backdrop-blur-xl pt-safe">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => go("home")}
            className="flex items-center gap-2.5 text-left"
            aria-label="Vedantha College — go to Home page"
          >
            <CollegeLogo size={44} />
            <span className="leading-tight">
              <span className="block font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                Vedantha College
              </span>
              <span className="block text-[11px] font-medium tracking-[0.14em] text-[var(--gold-soft)] uppercase">
                Raichur · Igniting Minds
              </span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="hidden min-h-12 items-center rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-semibold text-[#0a1f44] shadow-sm sm:inline-flex"
                >
                  My Dashboard
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="hidden min-h-12 items-center rounded-full border border-white/25 px-3 py-2 text-sm text-white/85 sm:inline-flex"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex min-h-12 items-center rounded-full border border-white/30 px-4 py-2 text-sm font-medium text-white"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={onRegister}
                  className="hidden min-h-12 items-center rounded-full border border-[var(--gold)]/60 bg-white/90 px-4 py-2 text-sm font-semibold text-[#0a1f44] shadow-[0_8px_22px_rgba(10,31,68,0.12)] backdrop-blur-md transition hover:border-[var(--gold)] hover:bg-white active:bg-[var(--gold-soft)] sm:inline-flex"
                >
                  Register
                </button>
              </>
            )}
            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex min-h-12 min-w-11 items-center justify-center rounded-full border border-white/25 text-white xl:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {/* Desktop page nav — second row, every page listed */}
        <nav className="hidden border-t border-white/10 xl:block" aria-label="Main">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-1 px-4 py-2">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                aria-current={page === n.id ? "page" : undefined}
                onClick={() => go(n.id)}
                className={`rounded-full px-3.5 py-2 text-[13px] font-medium whitespace-nowrap transition ${
                  page === n.id
                    ? "bg-[var(--gold)] font-semibold text-[#0a1f44] shadow-sm"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
        </nav>
        {menuOpen ? (
          <nav
            className="max-h-[70vh] overflow-y-auto border-t border-white/10 bg-[#081c3d]/98 px-4 py-3 backdrop-blur-xl xl:hidden"
            aria-label="Mobile"
          >
            <div className="grid gap-1 sm:grid-cols-2">
              {NAV.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-current={page === n.id ? "page" : undefined}
                  onClick={() => go(n.id)}
                  className={`flex min-h-12 items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[15px] ${
                    page === n.id
                      ? "bg-[var(--gold)] font-semibold text-[#0a1f44]"
                      : "text-white/90 hover:bg-white/10"
                  }`}
                >
                  {n.label}
                  <ChevronRight className="h-4 w-4 opacity-60" aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="mt-3 border-t border-white/10 pt-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDashboard();
                  }}
                  className="block w-full rounded-xl px-3.5 py-2.5 text-left text-base font-semibold text-[var(--gold)]"
                >
                  My Dashboard ({user.name})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRegister();
                  }}
                  className="block w-full rounded-xl px-3.5 py-2.5 text-left text-base font-semibold text-[var(--gold)]"
                >
                  Register as a student
                </button>
              )}
            </div>
          </nav>
        ) : null}
      </header>

      <main key={page} className="rise-in">
        {page === "home" ? (
          <HomePage
            data={data}
            user={user}
            upcoming={upcoming}
            go={go}
            onRegister={onRegister}
            onOpenDashboard={onOpenDashboard}
            programFilter={programFilter}
            onFilterProgram={setProgramFilter}
            onOpenProgram={setProgramDetail}
          />
        ) : null}

        {page === "about" ? (
          <PageShell title="About Vedantha College" sub="Vision, mission and how the college assesses its students." go={go}>
            <div className="grid items-start gap-8 lg:grid-cols-2">
              <img src={buildingImg} alt="The main building of Vedantha College" className="aspect-[4/3] w-full rounded-3xl object-cover shadow-lg" loading="lazy" />
              <div>
                <p className="text-base leading-relaxed text-[var(--text)] sm:text-lg">
                  {settings.about || "About the college will be published here by the administration."}
                </p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className={`${glassCard} p-5`}>
                    <h3 className="font-display text-lg font-semibold text-[var(--text)]">Vision</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{settings.vision || "To be published by the college."}</p>
                  </div>
                  <div className={`${glassCard} p-5`}>
                    <h3 className="font-display text-lg font-semibold text-[var(--text)]">Mission</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{settings.mission || "To be published by the college."}</p>
                  </div>
                </div>
                <div className="glass-navy-panel mt-6 rounded-3xl p-6 text-white">
                  <h3 className="font-display text-lg font-semibold">Assessment structure</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/80">
                    {`Subjects are assessed out of ${settings.externalMax + settings.internalMax} marks — ${settings.externalMax} external + ${settings.internalMax} internal assessment.`}
                  </p>
                  <p className="mt-2 text-xs text-[var(--gold-soft)]">{settings.assessmentNote}</p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <PrimaryBtn onClick={() => go("programs")}>See academic programs</PrimaryBtn>
                  <button type="button" onClick={() => go("contact")} className="inline-flex min-h-12 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold">Contact the college</button>
                </div>
              </div>
            </div>

            {/* About Alumni — a section of this page, not a separate page or portal */}
            <div className="mt-14">
              <SectionHead
                title="About Alumni"
                sub="The graduates of Vedantha College stay part of the college family. This section is maintained by the college administration — alumni do not have a separate page, account or portal on this platform."
              />
              {data.alumni.length === 0 ? (
                <EmptyState text="Alumni profiles will be featured here as the administration adds them. No alumni profiles have been published yet." />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.alumni.map((a) => (
                    <article key={a.id} className={`${cardCls} p-5`}>
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] font-display text-lg font-bold text-[#0a1f44]">{a.name.charAt(0)}</span>
                        <div>
                          <h3 className="font-semibold leading-tight text-[var(--text)]">{a.name}</h3>
                          <p className="text-xs text-[var(--dim)]">{[a.courseName, a.graduationYear ? `Class of ${a.graduationYear}` : null].filter(Boolean).join(" · ")}</p>
                        </div>
                      </div>
                      {a.profession ? <p className="mt-3 text-sm font-medium text-[var(--text)]">{a.profession}</p> : null}
                      {a.achievement ? <p className="mt-1 flex gap-2 text-sm text-[var(--dim)]"><Award className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />{a.achievement}</p> : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </PageShell>
        ) : null}

        {page === "programs" ? (
          <PageShell title="Academic Programs" sub="Pre-University and undergraduate degree programmes, organised semester-wise with subjects, study materials and internal assessment on this platform." go={go} tinted>
            <ProgramFilterChips courses={data.courses} value={programFilter} onChange={setProgramFilter} label="Filter programmes" />
            <div className="mt-8"><CourseGroup title="PU Courses" courses={visiblePu} onOpen={setProgramDetail} /></div>
            <div className="mt-12"><CourseGroup title="Degree Courses" courses={visibleDegree} onOpen={setProgramDetail} /></div>
            {puCourses.length === 0 && degreeCourses.length === 0 ? <EmptyState text="Programmes will be listed here as the administration adds them." /> : null}
            <div className="glass-navy-panel mt-10 rounded-3xl p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
              <p className="text-sm leading-relaxed text-white/85">Looking for the department behind a programme? <span className="text-white">See Departments for department details.</span></p>
              <button type="button" onClick={() => go("departments")} className="mt-4 inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-semibold text-[#0a1f44] sm:mt-0">View departments <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </PageShell>
        ) : null}

        {page === "departments" ? (
          <PageShell title="Departments" sub="The academic departments of the college and the programmes they support." go={go}>
            {data.departments.length === 0 ? (
              <EmptyState text="Departments will be listed here as the administration adds them." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.departments.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDeptDetail(d)}
                    aria-label={`View details of the ${d.name} department`}
                    className={`${glassCard} group block w-full p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(10,31,68,0.12)]`}
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0a1f44]"><BookOpen className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /></span>
                    <h3 className="mt-3 font-display text-xl font-semibold text-[var(--text)]">{d.name}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{d.description || "Department details will be published by the administration."}</p>
                    {(() => {
                      const linked = data.courses.filter((c) => c.departmentName === d.name);
                      return linked.length ? <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs font-medium text-[var(--dim)]">Programmes: {linked.map((c) => c.name).join(" · ")}</p> : null;
                    })()}
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">View department <ArrowRight className="h-4 w-4 text-[var(--gold)] transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
                  </button>
                ))}
              </div>
            )}
          </PageShell>
        ) : null}

        {page === "faculty" ? (
          <PageShell title="Faculty & Staff" sub="Teaching and administrative staff of the college, with their qualifications and areas of expertise." go={go} tinted>
            {data.faculty.length === 0 ? (
              <EmptyState text="Faculty profiles will appear here as staff accounts are added by the administration." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.faculty.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFacultyDetail(f)}
                    aria-label={`View profile of ${f.name}`}
                    className={`${cardCls} group block w-full p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(10,31,68,0.12)]`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0a1f44] font-display text-lg font-bold text-[var(--gold)]">{f.name.charAt(0)}</span>
                      <div>
                        <h3 className="font-semibold leading-tight text-[var(--text)]">{f.name}</h3>
                        {f.departmentName ? <p className="text-xs text-[var(--dim)]">{f.departmentName}</p> : null}
                      </div>
                    </div>
                    {f.qualification ? <p className="mt-3 flex gap-2 text-sm text-[var(--dim)]"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />{f.qualification}</p> : null}
                    {f.expertise ? <p className="mt-1.5 flex gap-2 text-sm text-[var(--dim)]"><BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />{f.expertise}</p> : null}
                    {f.responsibilities ? <p className="mt-2 border-t border-[var(--border)] pt-2 text-sm text-[var(--dim)]">{f.responsibilities}</p> : null}
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">View profile <ArrowRight className="h-4 w-4 text-[var(--gold)] transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
                  </button>
                ))}
              </div>
            )}
            <img src={teachingImg} alt="A teacher conducting a class at Vedantha College" className="mt-8 aspect-[16/7] w-full rounded-3xl object-cover shadow-lg" loading="lazy" />
          </PageShell>
        ) : null}

        {page === "events" ? (
          <PageShell title="Events & Activities" sub="College festivals, cultural programmes, technical events, workshops, seminars and annual celebrations." go={go}>
            {data.events.length === 0 ? (
              <EmptyState text="No events have been published yet. The administration publishes college events here." />
            ) : (
              <>
                {upcoming.length > 0 ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((e) => <EventCard key={e.id} event={e} light />)}</div> : null}
                {past.length > 0 ? (<><h3 className="mt-10 mb-4 font-display text-xl font-semibold text-[var(--text)]">Past events</h3><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{past.map((e) => <EventCard key={e.id} event={e} light muted />)}</div></>) : null}
              </>
            )}
            <img src={activitiesImg} alt="Students taking part in activities at Vedantha College" className="mt-10 aspect-[16/7] w-full rounded-3xl object-cover shadow-lg" loading="lazy" />
          </PageShell>
        ) : null}

        {page === "sports" ? (
          <PageShell title="Sports" sub="Sports activities, competitions, student participation and achievements at the college." go={go}>
            <ActivityList items={sports} empty="Sports competitions, participation and achievements will be recorded here by the administration." />
            <img src={activitiesImg} alt="Students taking part in activities at Vedantha College" className="mt-8 aspect-[16/7] w-full rounded-3xl object-cover shadow-lg" loading="lazy" />
          </PageShell>
        ) : null}

        {page === "nss" ? (
          <PageShell title="NSS Activities" sub="NSS activities, social service programmes and community development work by students of the college." go={go} tinted>
            <ActivityList items={nss} empty="NSS activities, social service programmes and community development work will be recorded here." />
            <div className={`${glassCard} mt-8 flex items-start gap-3 p-5`}>
              <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-[var(--dim)]">NSS records are published by the college administration as activities are conducted. Students can also see NSS and event updates in their dashboard announcements.</p>
            </div>
          </PageShell>
        ) : null}

        {page === "laboratory" ? (
          <PageShell title="Laboratory" sub="Practical learning spaces for PU and degree students — computer and science laboratories at the college." go={go}>
            <div className="grid gap-5 md:grid-cols-2">
              <figure className={`${cardCls} overflow-hidden`}>
                <img src={computerLabImg} alt="Students working in the computer laboratory at Vedantha College" className="aspect-[16/9] w-full object-cover" loading="lazy" />
                <figcaption className="p-5"><span className="flex items-center gap-2 font-display text-lg font-semibold text-[var(--text)]"><FlaskConical className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Computer laboratory</span><p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">Practical learning for BCA and PU students, with subject-wise lab materials available in E-Learning.</p></figcaption>
              </figure>
              <figure className={`${cardCls} overflow-hidden`}>
                <img src={bcaLabImg} alt="The BCA computer lab at Vedantha College" className="aspect-[16/9] w-full object-cover" loading="lazy" />
                <figcaption className="p-5"><span className="flex items-center gap-2 font-display text-lg font-semibold text-[var(--text)]"><MonitorSmartphone className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> BCA laboratory</span><p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">Programming and computing practicals for the BCA programme, organised semester-wise on this platform.</p></figcaption>
              </figure>
              <figure className={`${cardCls} overflow-hidden md:col-span-2`}>
                <img src={scienceImg} alt="A science class at Vedantha College" className="aspect-[16/7] w-full object-cover" loading="lazy" />
                <figcaption className="p-5"><span className="flex items-center gap-2 font-display text-lg font-semibold text-[var(--text)]"><FlaskConical className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Science learning</span><p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">Science teaching and practical work for PU Science students. Lab materials uploaded by staff appear in the E-Learning library.</p><button type="button" onClick={() => go("elearning")} className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--gold)]/55 bg-[var(--surface)]/85 px-4 py-2 text-sm font-semibold text-[var(--text)] shadow-sm backdrop-blur-md transition hover:border-[var(--gold)] hover:shadow">Open E-Learning <ArrowRight className="h-4 w-4" aria-hidden="true" /></button></figcaption>
              </figure>
            </div>
          </PageShell>
        ) : null}

        {page === "elearning" ? (
          <PageShell title="E-Learning" sub="Subject-wise notes, question papers and practical resources — the college's digital academic library." go={go} tinted>
            <div className="grid gap-4 sm:grid-cols-2">
              <figure className={`${cardCls} overflow-hidden`}>
                <img src={studyImg} alt="Students in a supervised study hour at Vedantha College" className="aspect-[16/9] w-full object-cover" loading="lazy" />
                <figcaption className="flex items-center gap-2 p-4 text-sm font-medium text-[var(--text)]"><Library className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" /> Supervised study hours and the digital library</figcaption>
              </figure>
              <figure className={`${cardCls} overflow-hidden`}>
                <img src={classroomImg} alt="A classroom at Vedantha College" className="aspect-[16/9] w-full object-cover" loading="lazy" />
                <figcaption className="flex items-center gap-2 p-4 text-sm font-medium text-[var(--text)]"><BookOpen className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" /> Subject-wise learning, organised by course and semester</figcaption>
              </figure>
            </div>
            <div className="glass-surface mt-6 rounded-3xl p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
              <div>
                <h3 className="font-display text-xl font-semibold text-[var(--text)]">Study materials folder</h3>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--dim)]">
                  {settings.driveLink ? "The college's shared Google Drive folder with notes, question papers and resources for all courses." : "The college will link its shared Google Drive folder for study materials here. Until then, use the subject-wise materials below — students can also download them from their dashboard."}
                </p>
              </div>
              {settings.driveLink ? (
                <a href={settings.driveLink} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] sm:mt-0">Open Drive folder <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
              ) : null}
            </div>
            <MaterialBrowser materials={data.materials} />
          </PageShell>
        ) : null}

        {page === "contact" ? (
          <PageShell title="Contact Us" sub="Reach the college office, visit the campus, or send an enquiry — the office replies using the details you share." go={go} tinted>
            <div className="grid gap-8 lg:grid-cols-2">
              <div className="space-y-3">
                <ContactRow icon={<MapPin className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />} label="Address" value={ADDRESS} action={{ href: MAPS_URL, text: "Open in Google Maps" }} />
                <ContactRow icon={<Phone className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />} label="Phone" value={PHONE_DISPLAY} action={{ href: PHONE_TEL, text: "Call the college" }} />
                <ContactRow icon={<MessageCircle className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />} label="WhatsApp" value="Chat with the college office on WhatsApp" action={{ href: WHATSAPP, text: "Open WhatsApp" }} />
                <ContactRow icon={<Clock className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />} label="Hours" value="Monday – Saturday, 9:00 AM – 7:00 PM · Sunday closed" />
                <ContactRow icon={<Star className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />} label="Google rating" value="4.1 out of 5, from 111 Google reviews" />
                <img src={entranceImg} alt="The entrance gate of Vedantha College, Raichur" className="aspect-[16/8] w-full rounded-2xl object-cover shadow-md" loading="lazy" />
              </div>
              <EnquiryForm />
            </div>
          </PageShell>
        ) : null}
      </main>

      {/* ── Detail dialogs opened from the cards ─────────────────── */}
      {programDetail ? (
        <Modal title={programDetail.name} onClose={() => setProgramDetail(null)}>
          <img src={coursePhoto(programDetail.name)} alt={`Students of the ${programDetail.name} programme at Vedantha College`} className="aspect-[16/8] w-full rounded-xl object-cover" />
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-[#0a1f44] px-3 py-1 text-xs font-semibold text-[var(--gold-soft)]">{programDetail.category === "PU" ? "Pre-University" : "Degree"}</span>
            {programDetail.departmentName ? <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--dim)]">{programDetail.departmentName}</span> : null}
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--dim)]">{courseDuration(programDetail)}</span>
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--dim)]">{programDetail.subjectCount} {programDetail.subjectCount === 1 ? "subject" : "subjects"} on this platform</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{programDetail.description}</p>
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            {programDetail.subjectCount > 0
              ? "Subject-wise notes, question papers and internal assessment for this programme are on the E-Learning page and in the student dashboard."
              : "Subjects for this programme will be listed on this platform as the administration adds them."}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <PrimaryBtn onClick={() => { setProgramDetail(null); onRegister(); }}>Register as a student</PrimaryBtn>
            {(() => {
              const dept = data.departments.find((d) => d.id === programDetail.departmentId);
              return dept ? (
                <button type="button" onClick={() => { setProgramDetail(null); setDeptDetail(dept); }} className="inline-flex min-h-12 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text)]">
                  View the {dept.name} department
                </button>
              ) : null;
            })()}
          </div>
        </Modal>
      ) : null}

      {deptDetail ? (
        <Modal title={deptDetail.name} onClose={() => setDeptDetail(null)}>
          <p className="text-sm leading-relaxed text-[var(--dim)]">{deptDetail.description || "Department details will be published by the administration."}</p>
          <h4 className="mt-5 font-display text-lg font-semibold text-[var(--text)]">Programmes in this department</h4>
          {(() => {
            const linked = data.courses.filter((c) => c.departmentId === deptDetail.id);
            if (linked.length === 0) {
              return <p className="mt-2 text-sm text-[var(--dim)]">No programmes are linked to this department yet.</p>;
            }
            return (
              <div className="mt-3 space-y-2">
                {linked.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { setDeptDetail(null); setProgramDetail(c); }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition hover:border-[var(--gold)]"
                  >
                    <span>
                      <span className="block font-semibold text-[var(--text)]">{c.name}</span>
                      <span className="block text-xs text-[var(--dim)]">{[c.category === "PU" ? "Pre-University" : "Degree", courseDuration(c)].join(" · ")}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            );
          })()}
        </Modal>
      ) : null}

      {facultyDetail ? (
        <Modal title={facultyDetail.name} onClose={() => setFacultyDetail(null)}>
          <div className="min-w-0">
            {facultyDetail.departmentName ? <p className="text-sm font-medium text-[var(--dim)]">{facultyDetail.departmentName}</p> : null}
            {facultyDetail.qualification ? (
              <p className="mt-3 flex gap-2 text-sm text-[var(--dim)]">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                <span><span className="font-medium text-[var(--text)]">Qualification:</span> {facultyDetail.qualification}</span>
              </p>
            ) : null}
            {facultyDetail.expertise ? (
              <p className="mt-1.5 flex gap-2 text-sm text-[var(--dim)]">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                <span><span className="font-medium text-[var(--text)]">Areas of expertise:</span> {facultyDetail.expertise}</span>
              </p>
            ) : null}
            {facultyDetail.responsibilities ? (
              <p className="mt-3 border-t border-[var(--border)] pt-3 text-sm leading-relaxed text-[var(--dim)]">{facultyDetail.responsibilities}</p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      <footer className="bg-[#061530] text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="flex items-center gap-3">
              <CollegeLogo size={46} />
              <span className="font-display text-xl font-bold">Vedantha College</span>
            </p>
            <p className="mt-3 text-sm leading-relaxed text-white/65">{ADDRESS}</p>
            <p className="mt-2 text-sm text-white/65">Phone: {PHONE_DISPLAY}</p>
            <p className="mt-2 text-sm text-white/65">Open Monday – Saturday, 9:00 AM – 7:00 PM · Sunday closed</p>
          </div>
          <nav aria-label="Footer — college pages">
            <p className="text-sm font-semibold tracking-wide text-[var(--gold-soft)] uppercase">College</p>
            <div className="mt-3 space-y-1">
              {NAV.slice(0, 6).map((n) => (
                <button key={n.id} type="button" onClick={() => go(n.id)} className={`flex min-h-10 items-center text-left text-sm ${page === n.id ? "font-semibold text-[var(--gold)]" : "text-white/75 hover:text-white"}`}>{n.label}</button>
              ))}
            </div>
          </nav>
          <nav aria-label="Footer — campus life">
            <p className="text-sm font-semibold tracking-wide text-[var(--gold-soft)] uppercase">Campus life & learning</p>
            <div className="mt-3 space-y-1">
              {NAV.slice(6).map((n) => (
                <button key={n.id} type="button" onClick={() => go(n.id)} className={`flex min-h-10 items-center text-left text-sm ${page === n.id ? "font-semibold text-[var(--gold)]" : "text-white/75 hover:text-white"}`}>{n.label}</button>
              ))}
            </div>
          </nav>
          <div>
            <p className="text-sm font-semibold tracking-wide text-[var(--gold-soft)] uppercase">Portals</p>
            <p className="mt-3 text-sm leading-relaxed text-white/65">Students, staff and administrators sign in to the platform for dashboards, marks, materials and management.</p>
            {user ? (
              <button type="button" onClick={onOpenDashboard} className="mt-3 inline-flex min-h-12 items-center rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-semibold text-[#0a1f44]">Open my dashboard</button>
            ) : (
              <button type="button" onClick={onSignIn} className="mt-3 inline-flex min-h-12 items-center rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-semibold text-[#0a1f44]">Sign in to the platform</button>
            )}
            <button type="button" onClick={() => go("home")} className="mt-3 flex min-h-12 items-center gap-2 text-sm font-medium text-white/80 hover:text-white"><Home className="h-4 w-4" aria-hidden="true" /> Back to Home</button>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-white/50">Vedantha College, Raichur — Digital Academic Management Platform</div>
      </footer>
    </div>
  );
}

/* ── Page shell: breadcrumb + back-to-Home + heading ─────────────────── */
function BackHome({ go, light }: { go: (p: PageId) => void; light?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => go("home")}
        className={`inline-flex min-h-12 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
          light
            ? "bg-white/10 text-white hover:bg-white/15"
            : "border border-[var(--gold)]/55 bg-[var(--surface)]/85 text-[var(--text)] shadow-sm backdrop-blur-md transition hover:border-[var(--gold)] hover:shadow active:bg-[var(--gold-soft)]/40"
        }`}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Home
      </button>
      <span className={`inline-flex items-center gap-1.5 text-sm ${light ? "text-white/60" : "text-[var(--dim)]"}`}>
        <button type="button" onClick={() => go("home")} className="font-medium hover:underline">Home</button>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span aria-current="page">This page</span>
      </span>
    </div>
  );
}

function PageShell({
  title,
  sub,
  go,
  tinted,
  children,
}: {
  title: string;
  sub?: string;
  go: (p: PageId) => void;
  tinted?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={tinted ? "bg-[var(--surface)]" : undefined}>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
        <BackHome go={go} />
        <SectionHead title={title} sub={sub} />
        {children}
      </div>
    </section>
  );
}

/* ── Admissions celebration video ──────────────────────────────────────
   The college's own admissions video (vertical). It plays on a loop for
   as long as it is on screen: it starts by itself when it scrolls into
   view, pauses when scrolled away or when the tab/screen is hidden, and
   resumes when it comes back. Browsers refuse autoplay with sound, so
   it starts muted and the video itself is the tap target: tapping
   anywhere on the video turns the voice on, and tapping again mutes it
   — a tap is a user gesture, after which the browser allows the audio.
   If the voice is still refused, the next tap anywhere retries it.
   There is no button, no play/pause control and no progress bar. */
function AdmissionsVideo() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [soundOn, setSoundOn] = useState(false);
  const soundWantedRef = useRef(false);
  const onScreenRef = useRef(false);

  useEffect(() => {
    const el = videoRef.current;
    const wrap = wrapRef.current;
    if (!el || !wrap) return;
    el.muted = true;

    const playNow = () => {
      if (!onScreenRef.current || document.hidden) return;
      el.muted = !soundWantedRef.current;
      void el.play().catch(() => {
        if (soundWantedRef.current) {
          // Voice refused without a fresh tap — keep the picture playing
          // muted; the next tap anywhere on the page retries the sound.
          el.muted = true;
          void el.play().catch(() => {
            // Autoplay refused entirely (e.g. data-saver) — first frame stays.
          });
        }
      });
    };

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        onScreenRef.current = entry.isIntersecting;
        if (entry.isIntersecting) playNow();
        else el.pause();
      },
      { threshold: 0.25 },
    );
    io.observe(wrap);

    const onVisibility = () => {
      if (document.hidden) el.pause();
      else playNow();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const retrySound = () => {
      if (soundWantedRef.current && el.muted && onScreenRef.current && !document.hidden) {
        el.muted = false;
        void el.play().catch(() => {
          el.muted = true;
        });
      }
    };
    window.addEventListener("pointerdown", retrySound);
    window.addEventListener("keydown", retrySound);

    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", retrySound);
      window.removeEventListener("keydown", retrySound);
    };
  }, []);

  function toggleSound() {
    const el = videoRef.current;
    const next = !soundOn;
    soundWantedRef.current = next;
    setSoundOn(next);
    if (!el) return;
    el.muted = !next;
    if (next) {
      void el.play().catch(() => {
        // Still refused — stay muted; the next tap retries via retrySound.
        el.muted = true;
      });
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <video
        ref={videoRef}
        src={admissionsVideo}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        onClick={toggleSound}
        role="button"
        tabIndex={0}
        aria-pressed={soundOn}
        aria-label={
          soundOn
            ? "Admissions video — tap to mute"
            : "Admissions video — tap to turn the sound on"
        }
        className="aspect-[9/16] w-full cursor-pointer object-cover"
      />
    </div>
  );
}

/* ── Home page ───────────────────────────────────────────────────────── */
function HomePage({
  data,
  user,
  upcoming,
  go,
  onRegister,
  onOpenDashboard,
  programFilter,
  onFilterProgram,
  onOpenProgram,
}: {
  data: PublicSiteData;
  user: User | null;
  upcoming: PublicSiteData["events"];
  go: (p: PageId) => void;
  onRegister: () => void;
  onOpenDashboard: () => void;
  programFilter: number | "all";
  onFilterProgram: (f: number | "all") => void;
  onOpenProgram: (c: Course) => void;
}) {
  const visibleCourses = programFilter === "all" ? data.courses : data.courses.filter((c) => c.id === programFilter);
  const { settings } = data;
  const explore: { id: PageId; label: string; desc: string; icon: ReactNode }[] = [
    { id: "about", label: "About", desc: "Vision, mission and the college at a glance.", icon: <GraduationCap className="h-5 w-5" aria-hidden="true" /> },
    { id: "programs", label: "Academic Programs", desc: "PU Science, PU Commerce, BCA, B.Com, BBA and BA.", icon: <BookOpen className="h-5 w-5" aria-hidden="true" /> },
    { id: "departments", label: "Departments", desc: "The departments behind every programme.", icon: <Users className="h-5 w-5" aria-hidden="true" /> },
    { id: "faculty", label: "Faculty & Staff", desc: "Meet the teaching and administrative staff.", icon: <Users className="h-5 w-5" aria-hidden="true" /> },
    { id: "events", label: "Events & Activities", desc: "Festivals, workshops, seminars and celebrations.", icon: <CalendarDays className="h-5 w-5" aria-hidden="true" /> },
    { id: "sports", label: "Sports", desc: "Competitions, participation and achievements.", icon: <Trophy className="h-5 w-5" aria-hidden="true" /> },
    { id: "nss", label: "NSS Activities", desc: "Social service and community development.", icon: <HeartHandshake className="h-5 w-5" aria-hidden="true" /> },
    { id: "laboratory", label: "Laboratory", desc: "Computer and science labs for practical learning.", icon: <FlaskConical className="h-5 w-5" aria-hidden="true" /> },
    { id: "elearning", label: "E-Learning", desc: "Notes, question papers and the digital library.", icon: <Library className="h-5 w-5" aria-hidden="true" /> },
    { id: "contact", label: "Contact Us", desc: "Address, phone, hours and the enquiry form.", icon: <Phone className="h-5 w-5" aria-hidden="true" /> },
  ];
  return (
    <>
      <section className="bg-[#0a1f44] text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--gold)]/50 bg-white/5 px-3 py-1 text-xs font-medium tracking-wide text-[var(--gold-soft)] backdrop-blur">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Mantralayam Road, Raichur, Karnataka
            </p>
            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">One campus.<br />One digital platform.</h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
              Vedantha College's academics, students, staff, events and campus life — organised in a single platform. Check your internal assessment marks, download subject-wise notes, and stay up to date with everything happening on campus.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {user ? (
                <button type="button" onClick={onOpenDashboard} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/95 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_10px_26px_rgba(3,10,26,0.35)] ring-1 ring-white/60 backdrop-blur transition hover:bg-white active:bg-[var(--gold-soft)]">Open my dashboard</button>
              ) : (
                <>
                  <button type="button" onClick={onRegister} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/95 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_10px_26px_rgba(3,10,26,0.35)] ring-1 ring-white/60 backdrop-blur transition hover:bg-white active:bg-[var(--gold-soft)]">Register as a student</button>
                  <button type="button" onClick={() => go("programs")} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--gold)]/60 bg-white/90 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_8px_22px_rgba(10,31,68,0.12)] backdrop-blur-md transition hover:border-[var(--gold)] hover:bg-white active:bg-[var(--gold-soft)]">Explore programmes</button>
                </>
              )}
            </div>
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-5 text-sm">
              <div><dt className="text-white/55">Programmes</dt><dd className="mt-0.5 font-display text-xl font-semibold text-white">PU + Degree</dd></div>
              <div><dt className="text-white/55">Google rating</dt><dd className="mt-0.5 inline-flex items-center gap-1 font-display text-xl font-semibold text-white">4.1 <Star className="h-4 w-4 fill-[var(--gold)] text-[var(--gold)]" aria-hidden="true" /></dd><dd className="text-xs text-white/55">111 reviews</dd></div>
              <div><dt className="text-white/55">College hours</dt><dd className="mt-0.5 font-display text-lg font-semibold whitespace-nowrap text-white sm:text-xl">9 AM – 7 PM</dd><dd className="text-xs text-white/55">Mon–Sat</dd></div>
            </dl>
          </div>
          <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute -inset-2 rounded-3xl border border-[var(--gold)]/40" aria-hidden="true" />
            <img src={entranceImg} alt="The entrance gate of Vedantha College, Raichur" className="relative aspect-[4/3] w-full rounded-3xl object-cover shadow-2xl lg:aspect-[5/4]" loading="eager" />
            <figcaption className="absolute bottom-3 left-3 rounded-full bg-[#061530]/85 px-3.5 py-1.5 text-xs text-white backdrop-blur">The college entrance, Mantralayam Road</figcaption>
          </figure>
        </div>
      </section>

      <section aria-label="Admissions at Vedantha College" className="bg-[#0a1f44] text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-2 sm:pb-16 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--gold)]/50 bg-white/5 px-3 py-1 text-xs font-medium tracking-wide text-[var(--gold-soft)] backdrop-blur">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> Admissions open
            </p>
            <h2 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">New admissions are flying in at Vedantha</h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80">
              A glimpse of the celebration on campus as new students join Vedantha College. Admissions are open for PU Science, PU Commerce, BCA, B.Com, BBA and BA — register online or visit the college office on Mantralayam Road.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {user ? (
                <button type="button" onClick={onOpenDashboard} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/95 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_10px_26px_rgba(3,10,26,0.35)] ring-1 ring-white/60 backdrop-blur transition hover:bg-white active:bg-[var(--gold-soft)]">Open my dashboard</button>
              ) : (
                <>
                  <button type="button" onClick={onRegister} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/95 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_10px_26px_rgba(3,10,26,0.35)] ring-1 ring-white/60 backdrop-blur transition hover:bg-white active:bg-[var(--gold-soft)]">Register as a student</button>
                  <button type="button" onClick={() => go("programs")} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--gold)]/60 bg-white/90 px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_8px_22px_rgba(10,31,68,0.12)] backdrop-blur-md transition hover:border-[var(--gold)] hover:bg-white active:bg-[var(--gold-soft)]">Explore programmes</button>
                </>
              )}
            </div>
          </div>
          <figure className="relative mx-auto w-full max-w-[300px] sm:max-w-[340px]">
            <div className="absolute -inset-2 rounded-[2rem] border border-[var(--gold)]/40" aria-hidden="true" />
            <div className="glass-navy relative overflow-hidden rounded-[2rem]">
              <AdmissionsVideo />
            </div>
            <figcaption className="mt-4 text-center text-xs text-white/60">Celebrating new admissions at Vedantha College</figcaption>
          </figure>
        </div>
      </section>

      {data.announcements.length > 0 ? (
        <section aria-label="Announcements" className="border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto max-w-7xl px-4 py-8">
            <h2 className="mb-4 flex items-center gap-2 font-display text-2xl font-semibold text-[var(--text)]"><Pin className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" /> Notice board</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {data.announcements.slice(0, 4).map((a) => (
                <article key={a.id} className={`${glassCard} p-4`}>
                  <h3 className="font-semibold text-[var(--text)]">{a.title}</h3>
                  <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-[var(--dim)]">{a.body}</p>
                  <p className="mt-2 text-xs text-[var(--dim)]">{fmtDateTime(a.createdAt)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section aria-label="Explore the college">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:py-16">
          <SectionHead title="Explore the college" sub="Every section now has its own page — pick where you want to go." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {explore.map((e) => (
              <button key={e.id} type="button" onClick={() => go(e.id)} className={`${glassCard} group p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(10,31,68,0.12)]`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0a1f44] text-[var(--gold)]">{e.icon}</span>
                <span className="mt-3 flex items-center justify-between gap-2 font-display text-xl font-semibold text-[var(--text)]">{e.label}<ArrowRight className="h-4 w-4 shrink-0 text-[var(--gold)] transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
                <span className="mt-1 block text-sm leading-relaxed text-[var(--dim)]">{e.desc}</span>
              </button>
            ))}
            <div className="glass-navy-panel rounded-2xl p-5 text-white">
              <p className="font-display text-xl font-semibold">Assessment, clearly structured</p>
              <p className="mt-1.5 text-sm leading-relaxed text-white/80">{`Subjects are assessed out of ${settings.externalMax + settings.internalMax} marks — ${settings.externalMax} external + ${settings.internalMax} internal.`}</p>
              <p className="mt-2 text-xs text-[var(--gold-soft)]">{settings.assessmentNote}</p>
              <button type="button" onClick={() => go("about")} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-semibold text-[#0a1f44]">About the college <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </section>

      {upcoming.length > 0 ? (
        <section className="bg-[#0a1f44]" aria-label="Upcoming events preview">
          <div className="mx-auto max-w-7xl px-4 py-12">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <SectionHead light title="Coming up on campus" />
              <button type="button" onClick={() => go("events")} className="mb-6 inline-flex min-h-12 items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">All events <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{upcoming.slice(0, 3).map((e) => <EventCard key={e.id} event={e} />)}</div>
          </div>
        </section>
      ) : null}

      <section aria-label="Programmes preview">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:py-16">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
            <SectionHead title="Programmes at a glance" sub="Pick a programme to see just that one — tap a card for its full details." />
            <button type="button" onClick={() => { onFilterProgram("all"); go("programs"); }} className="mb-6 inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--gold)]/55 bg-[var(--surface)]/85 px-4 py-2 text-sm font-semibold text-[var(--text)] shadow-sm backdrop-blur-md transition hover:border-[var(--gold)] hover:shadow">All programmes <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <ProgramFilterChips courses={data.courses} value={programFilter} onChange={onFilterProgram} label="Filter programmes" />
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCourses.map((c) => (
              <CourseCard key={c.id} course={c} onOpen={onOpenProgram} />
            ))}
          </div>
          {visibleCourses.length === 0 ? <EmptyState text="No programmes are listed yet." /> : null}
          <img src={degreeImg} alt="Degree students at Vedantha College" className="mt-8 aspect-[16/7] w-full rounded-3xl object-cover shadow-lg" loading="lazy" />
        </div>
      </section>
    </>
  );
}

/* ── Shared building blocks ──────────────────────────────────────────── */
/* Filter chips shared by the Home preview and the Academic Programs page:
   "All programmes" or one programme — the grids below show only the match. */
function ProgramFilterChips({
  courses,
  value,
  onChange,
  label,
}: {
  courses: Course[];
  value: number | "all";
  onChange: (f: number | "all") => void;
  label: string;
}) {
  const chipCls = (active: boolean) =>
    `inline-flex min-h-12 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
      active
        ? "bg-[var(--gold)] font-semibold text-[#0a1f44] shadow-sm"
        : "border border-[var(--border)] bg-[var(--surface)]/85 text-[var(--text)] backdrop-blur-md hover:border-[var(--gold)]"
    }`;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      <button type="button" aria-pressed={value === "all"} onClick={() => onChange("all")} className={chipCls(value === "all")}>
        All programmes
      </button>
      {courses.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)} className={chipCls(value === c.id)}>
          {c.name}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${value === c.id ? "bg-[#0a1f44]/15 text-[#0a1f44]" : "bg-[#0a1f44] text-[var(--gold-soft)]"}`}>{c.category}</span>
        </button>
      ))}
    </div>
  );
}

/* One programme card — a real button that opens the programme's details. */
function CourseCard({ course, onOpen }: { course: Course; onOpen: (c: Course) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(course)}
      aria-label={`View details of the ${course.name} programme`}
      className={`${cardCls} group block w-full overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(10,31,68,0.12)]`}
    >
      <img src={coursePhoto(course.name)} alt={`Students of the ${course.name} programme at Vedantha College`} className="aspect-[16/8] w-full object-cover" loading="lazy" />
      <div className="p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="font-display text-xl font-bold text-[var(--text)]">{course.name}</h4>
          <span className="shrink-0 rounded-full bg-[#0a1f44] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-soft)]">{course.category}</span>
        </div>
        <p className="mt-1.5 text-xs font-medium text-[var(--dim)]">{[course.departmentName, courseDuration(course), `${course.subjectCount} subjects`].filter(Boolean).join(" · ")}</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{course.description}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">View programme details <ArrowRight className="h-4 w-4 text-[var(--gold)] transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
      </div>
    </button>
  );
}

function CourseGroup({ title, courses, onOpen }: { title: string; courses: Course[]; onOpen: (c: Course) => void }) {
  if (courses.length === 0) return null;
  return (
    <div>
      <h3 className="font-display text-2xl font-semibold text-[var(--text)]">{title}</h3>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((c) => (
          <CourseCard key={c.id} course={c} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function EventCard({ event, muted, light }: { event: PublicSiteData["events"][number]; muted?: boolean; light?: boolean }) {
  if (light) {
    return (
      <article className={`${glassCard} overflow-hidden ${muted ? "opacity-75" : ""}`}>
        {event.imageUrl ? <img src={event.imageUrl} alt={`Photograph from ${event.title}`} className="aspect-[16/8] w-full object-cover" loading="lazy" /> : null}
        <div className="p-5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]"><CalendarDays className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />{fmtEventDate(event.eventDate)}</p>
          <h3 className="mt-1.5 font-display text-lg font-semibold text-[var(--text)]">{event.title}</h3>
          <p className="text-xs text-[var(--dim)]">{[event.category, event.venue].filter(Boolean).join(" · ")}</p>
          {event.description ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--dim)]">{event.description}</p> : null}
        </div>
      </article>
    );
  }
  return (
    <article className={`overflow-hidden rounded-2xl border border-white/15 bg-white/[0.07] shadow-lg backdrop-blur-md ${muted ? "opacity-75" : ""}`}>
      {event.imageUrl ? <img src={event.imageUrl} alt={`Photograph from ${event.title}`} className="aspect-[16/8] w-full object-cover" loading="lazy" /> : null}
      <div className="p-5">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gold-soft)]"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{fmtEventDate(event.eventDate)}</p>
        <h3 className="mt-1.5 font-display text-lg font-semibold text-white">{event.title}</h3>
        <p className="text-xs text-white/60">{[event.category, event.venue].filter(Boolean).join(" · ")}</p>
        {event.description ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/75">{event.description}</p> : null}
      </div>
    </article>
  );
}

function ActivityList({ items, empty }: { items: PublicSiteData["activities"]; empty: string }) {
  if (items.length === 0) return <EmptyState text={empty} />;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((a) => (
        <article key={a.id} className={`${glassCard} p-5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[var(--text)]">{a.title}</h3>
            {a.activityDate ? <span className="text-xs font-medium text-[var(--dim)]">{fmtEventDate(a.activityDate)}</span> : null}
          </div>
          {a.description ? <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{a.description}</p> : null}
          {a.achievement ? <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--gold)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--text)]"><Award className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />{a.achievement}</p> : null}
        </article>
      ))}
    </div>
  );
}

function MaterialBrowser({ materials }: { materials: Material[] }) {
  const [kind, setKind] = useState<string>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const filtered = useMemo(() => (kind === "all" ? materials : materials.filter((m) => m.kind === kind)), [materials, kind]);
  const chips: { key: string; label: string }[] = [
    { key: "all", label: "All materials" },
    { key: "notes", label: "Notes" },
    { key: "question-paper", label: "Question papers" },
    { key: "resource", label: "Resources" },
    { key: "lab", label: "Lab" },
  ];
  return (
    <div className="mt-10">
      <h3 className="font-display text-2xl font-semibold text-[var(--text)]">Study materials</h3>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter materials by type">
        {chips.map((c) => (
          <button key={c.key} type="button" aria-pressed={kind === c.key} onClick={() => setKind(c.key)} className={`min-h-12 rounded-full px-4 py-2 text-sm font-medium transition ${kind === c.key ? "bg-[var(--gold)] font-semibold text-[#0a1f44] shadow-sm" : "border border-[var(--border)] bg-[var(--surface)]/85 text-[var(--text)] backdrop-blur-md hover:border-[var(--gold)]"}`}>{c.label}</button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <div className="mt-4"><EmptyState text="No materials here yet. Staff upload notes and question papers from their portal, and they appear in this library." /></div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => (
            <article key={m.id} className={`${cardCls} flex flex-col p-4`}>
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#0a1f44]/5 px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]"><BookOpen className="h-3 w-3 text-[var(--gold)]" aria-hidden="true" />{KIND_LABEL[m.kind]}</span>
              <h4 className="mt-2 font-semibold leading-snug text-[var(--text)]">{m.title}</h4>
              <p className="mt-1 text-xs text-[var(--dim)]">{[m.courseName, m.subjectName, m.semester ? `Semester ${m.semester}` : null].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-xs text-[var(--dim)]">{m.uploadedByName ? `By ${m.uploadedByName} · ` : ""}{fmtDateTime(m.createdAt)}</p>
              <button type="button" disabled={busyId === m.id} onClick={async () => { setBusyId(m.id); try { await downloadMaterial(m.id); } finally { setBusyId(null); } }} className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--text)] hover:border-[var(--gold)] disabled:opacity-50">
                <Download className="h-4 w-4" aria-hidden="true" />{m.hasFile ? "Download" : "Open link"}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ContactRow({ icon, label, value, action }: { icon: ReactNode; label: string; value: string; action?: { href: string; text: string } }) {
  return (
    <div className={`${glassCard} flex gap-3 p-4`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div>
        <p className="text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">{label}</p>
        <p className="mt-0.5 text-base text-[var(--text)]">{value}</p>
        {action ? <a href={action.href} target={action.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="mt-1 inline-block py-1 text-sm font-medium text-[#0a1f44] underline decoration-[var(--gold)] decoration-2 underline-offset-4 dark:text-[var(--gold-soft)]">{action.text}</a> : null}
      </div>
    </div>
  );
}

function EnquiryForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submit = useMutation({
    mutationFn: async () => await api.submitEnquiry({ name, phone, email, message }),
    onSuccess: () => setSent(true),
    onError: (e) => setError(e instanceof Error ? e.message : "Could not send. Please try again."),
  });
  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter your name.");
    if (message.trim().length < 5) return setError("Please write a short message.");
    submit.mutate();
  }
  if (sent) {
    return (
      <div className="rounded-3xl border border-[var(--gold)]/60 bg-[var(--surface-alt)] p-6 text-center shadow-sm">
        <p className="font-display text-xl font-semibold text-[var(--text)]">Thank you, {name.split(" ")[0]}.</p>
        <p className="mt-2 text-sm text-[var(--dim)]">Your enquiry has been received by the college office. They will respond using the contact details you shared.</p>
        <button type="button" onClick={() => { setSent(false); setName(""); setPhone(""); setEmail(""); setMessage(""); }} className="mt-4 inline-flex min-h-12 items-center rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium">Send another enquiry</button>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_6px_24px_rgba(10,31,68,0.05)]">
      <h3 className="font-display text-xl font-semibold text-[var(--text)]">Send an enquiry</h3>
      <Field label="Your name"><input {...FIELDS.submitEnquiry.name} aria-label="Your name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone (optional)"><input {...FIELDS.submitEnquiry.phone} aria-label="Phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" /></Field>
        <Field label="Email (optional)"><input {...FIELDS.submitEnquiry.email} aria-label="Email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" /></Field>
      </div>
      <Field label="Message"><textarea {...FIELDS.submitEnquiry.message} aria-label="Message" className={inputCls} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
      <FormError message={error} />
      <PrimaryBtn type="submit" disabled={submit.isPending}>{submit.isPending ? "Sending…" : "Send enquiry"}</PrimaryBtn>
    </form>
  );
}
