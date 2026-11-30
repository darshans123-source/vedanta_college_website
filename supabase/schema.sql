-- ============================================================================
-- Vedantha College Digital Academic Management Platform — Supabase schema
-- ============================================================================
-- Target: Supabase (free tier) — PostgreSQL + Auth + Storage.
--
-- STATUS: This schema is the platform's data model written for Supabase. The
-- live preview currently runs on the artifact's built-in storage; run this
-- file in the Supabase SQL editor when the project is connected, then set
-- VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (see SUPABASE.md). No project
-- URL or keys are stored in this repository.
--
-- Model notes:
--   * Auth is Supabase Auth (auth.users). public.profiles holds the role
--     (admin / staff / student / alumni) and role-specific details.
--   * Internal assessment is 80 external + 20 internal by default and is
--     configurable via public.settings (external_max / internal_max).
--   * Study-material files live in the Storage bucket "materials";
--     event photographs in "event-photos". Rows keep the object path.
--   * The shared study-materials Google Drive folder link is the
--     settings key 'drive_link' (set from the admin dashboard; empty = slot
--     shown without a link — no link is seeded here).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'staff', 'student', 'alumni')),
  name text not null,
  email text not null unique,
  phone text not null default '',
  status text not null default 'active' check (status in ('active', 'disabled')),
  course_id bigint,
  semester int,
  department_id bigint,
  qualification text not null default '',
  expertise text not null default '',
  responsibilities text not null default '',
  graduation_year int,
  profession text not null default '',
  achievement text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Academic structure
-- ---------------------------------------------------------------------------
create table public.departments (
  id bigint generated always as identity primary key,
  name text not null,
  description text not null default ''
);

create table public.courses (
  id bigint generated always as identity primary key,
  name text not null,
  category text not null check (category in ('PU', 'Degree')),
  department_id bigint references public.departments (id) on delete set null,
  semesters int not null default 6,
  description text not null default ''
);

alter table public.profiles
  add constraint profiles_course_fk
  foreign key (course_id) references public.courses (id) on delete set null;
alter table public.profiles
  add constraint profiles_department_fk
  foreign key (department_id) references public.departments (id) on delete set null;

create table public.subjects (
  id bigint generated always as identity primary key,
  course_id bigint not null references public.courses (id) on delete cascade,
  semester int not null,
  name text not null,
  code text not null default ''
);

-- ---------------------------------------------------------------------------
-- Study materials (files in Storage bucket "materials")
-- ---------------------------------------------------------------------------
create table public.materials (
  id bigint generated always as identity primary key,
  title text not null,
  kind text not null check (kind in ('notes', 'question-paper', 'resource', 'lab')),
  course_id bigint references public.courses (id) on delete set null,
  subject_id bigint references public.subjects (id) on delete set null,
  semester int,
  storage_path text,          -- object path inside the "materials" bucket
  file_name text,
  external_url text,          -- e.g. a Drive / web link instead of a file
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Internal assessment marks (maxima come from public.settings)
-- ---------------------------------------------------------------------------
create table public.marks (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  subject_id bigint not null references public.subjects (id) on delete cascade,
  internal numeric,           -- out of settings.internal_max (default 20)
  external numeric,           -- out of settings.external_max (default 80)
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id)
);

-- ---------------------------------------------------------------------------
-- Communication & campus life
-- ---------------------------------------------------------------------------
create table public.announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null,
  audience text not null default 'all' check (audience in ('all', 'students', 'staff')),
  pinned boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.events (
  id bigint generated always as identity primary key,
  title text not null,
  category text not null default 'General',
  event_date date not null,
  venue text not null default '',
  description text not null default '',
  image_path text,            -- object path inside the "event-photos" bucket
  created_at timestamptz not null default now()
);

create table public.activities (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('sports', 'nss')),
  title text not null,
  activity_date date,
  description text not null default '',
  achievement text not null default '',
  created_at timestamptz not null default now()
);

create table public.enquiries (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null default '',
  email text not null default '',
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Site settings (assessment structure is configurable; 80 + 20 default,
-- subject to college confirmation)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value text not null
);

insert into public.settings (key, value) values
  ('external_max', '80'),
  ('internal_max', '20'),
  ('assessment_note', 'Assessment structure (80 + 20) is subject to college confirmation.'),
  ('drive_link', ''),  -- Google Drive study-materials folder; Darshan/admin adds it later
  ('about', ''),
  ('vision', ''),
  ('mission', '')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Storage buckets (create in Dashboard → Storage, or via SQL below)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('materials', 'materials', false),
       ('event-photos', 'event-photos', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security — enable on every table, then scope by role.
-- Helper: current user's role from profiles.
-- ---------------------------------------------------------------------------
create or replace function public.current_role()
returns text language sql stable security definer
set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.courses enable row level security;
alter table public.subjects enable row level security;
alter table public.materials enable row level security;
alter table public.marks enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.activities enable row level security;
alter table public.enquiries enable row level security;
alter table public.settings enable row level security;

-- Public read for website content
create policy "public read departments" on public.departments for select using (true);
create policy "public read courses" on public.courses for select using (true);
create policy "public read subjects" on public.subjects for select using (true);
create policy "public read events" on public.events for select using (true);
create policy "public read activities" on public.activities for select using (true);
create policy "public read settings" on public.settings for select using (true);
create policy "public read announcements" on public.announcements
  for select using (audience = 'all' or auth.uid() is not null);

-- Profiles: own profile readable/updatable; staff & alumni directories
-- readable by signed-in users; admin manages all.
create policy "read own or directory" on public.profiles
  for select using (id = auth.uid() or auth.uid() is not null);
create policy "update own profile" on public.profiles
  for update using (id = auth.uid());
create policy "admin manages profiles" on public.profiles
  for all using (public.current_role() = 'admin');

-- Materials: signed-in users read; staff/admin write their own uploads.
create policy "signed-in read materials" on public.materials
  for select using (auth.uid() is not null);
create policy "staff upload materials" on public.materials
  for insert with check (public.current_role() in ('staff', 'admin'));
create policy "owner or admin modify materials" on public.materials
  for update using (uploaded_by = auth.uid() or public.current_role() = 'admin');
create policy "owner or admin delete materials" on public.materials
  for delete using (uploaded_by = auth.uid() or public.current_role() = 'admin');

-- Marks: students read only their own; staff/admin read & write.
create policy "student reads own marks" on public.marks
  for select using (student_id = auth.uid() or public.current_role() in ('staff', 'admin'));
create policy "staff write marks" on public.marks
  for insert with check (public.current_role() in ('staff', 'admin'));
create policy "staff update marks" on public.marks
  for update using (public.current_role() in ('staff', 'admin'));

-- Admin-only management
create policy "admin manages departments" on public.departments
  for all using (public.current_role() = 'admin');
create policy "admin manages courses" on public.courses
  for all using (public.current_role() = 'admin');
create policy "admin manages subjects" on public.subjects
  for all using (public.current_role() = 'admin');
create policy "admin manages announcements" on public.announcements
  for all using (public.current_role() = 'admin');
create policy "admin manages events" on public.events
  for all using (public.current_role() = 'admin');
create policy "admin manages activities" on public.activities
  for all using (public.current_role() = 'admin');
create policy "admin manages settings" on public.settings
  for all using (public.current_role() = 'admin');

-- Enquiries: anyone may submit from the contact form; only admin reads.
create policy "anyone submits enquiry" on public.enquiries
  for insert with check (true);
create policy "admin reads enquiries" on public.enquiries
  for select using (public.current_role() = 'admin');
create policy "admin updates enquiries" on public.enquiries
  for update using (public.current_role() = 'admin');
