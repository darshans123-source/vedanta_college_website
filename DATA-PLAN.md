# Data Plan

## Context provenance
- `Use the attached handwritten academic scheme as the primary reference for the project modules and requirements.` (brief) — the parent agent confirmed in chat (seq 17430) that the handwritten scheme did not come through with the message, and told Darshan the build proceeds from the brief text; the only concrete scheme detail in the brief is the 80 + 20 assessment structure, which is implemented as configurable settings.
- `Include the 80 + 20 assessment structure mentioned in the handwritten scheme, subject to college confirmation.` (brief) — assessment maxima (external 80, internal 20) are stored as admin-editable settings and labelled 'subject to college confirmation' wherever marks are shown.
- Parent-agent message to Darshan (seq 17430, accepted framing for this build): `BA, faculty names, events, alumni and sports achievements aren't verified anywhere I checked, so those parts will be clearly sample / empty and editable in Admin — not presented as real college facts. The verified bits I do have are the Raichur address, phone 074068 39000, hours and 4.1★ / 111 reviews.`
- Verified college facts (from MEMORY.md, sourced from the official site vedantacollege.com and the Google listing in earlier verified work): 'Vedanta College Raichur', address '1st main 4th croos, Anusanagar, Mantralayam Rd, Raichur 584103' (spelling as shown on the listing), phone 074068 39000, Mon–Sat 9 am–7 pm, Sun Closed, 4.1/5 from 111 reviews; official site shows PU Science/Commerce and UG BCA/BCom/BBA. WhatsApp enquiry link wa.me/917406839000 was used on the prior verified site.
- Brief structure (user-supplied, treated as the college's requested configuration, all admin-editable): PU Courses — Science (+ other streams as configured); Degree Courses — BCA, B.Com, BBA, BA.

## Tested sources
### Official college photos already owned in the sibling artifact (vedanta-academy-raichur)
**Used by**: build-time asset copy into `client/src/assets/` (hero, About, programme cards, Laboratory, E-Learning, Events/Sports sections)
**Test command**: `ls ~/workspace/ts-spaces/vedanta-academy-raichur/assets/` and `gm identify` on candidates
**Sample output**: campus-entrance.jpg JPEG 864x1536 (user-supplied gate photo); official-computer-lab.jpg 1024x683; official-science-class.jpg 1024x683; official-degree-students.jpg 1024x683; official-student-activities.jpg 1024x683; official-building.jpg 512x512 (card-size use only); plus official-commerce-class.jpg, official-bca-lab.jpg, official-classroom-wide.jpg, official-study-hours.jpg, official-teaching.jpg
**Processing**: copy the curated set byte-for-byte into this artifact's `client/src/assets/`, import from the client, add `declare module '*.jpg'` to globals.d.ts. These are the college's own photos from vedantacollege.com, previously verified and approved by Darshan for use on his Vedanta site. No remote image URLs are rendered.

### College logo (user-supplied, from the sibling Vedanta artifact)
**Used by**: site header + footer, sign-in/register screen, portal shells and loading splash — via the shared `CollegeLogo` component in `client/src/lib.tsx` (clean circle, gold ring, slight zoom so only the white disc shows, matching the treatment Darshan approved on the Vedanta Academy site)
**Test command**: `md5sum` on source and copy — identical (`c1d1f7e5…`), `gm identify` JPEG 807x829
**Processing**: copied byte-for-byte from `~/workspace/ts-spaces/vedanta-academy-raichur/assets/vedanta-logo.jpg` (the logo Darshan supplied for the college) into this artifact's `client/src/assets/college-logo.jpg` and imported by the client. No remote URL is rendered.

### Image search (fallback check only)
**Used by**: nothing in the final build — official photos cover every slot
**Test command**: `/opt/hatch/bin/image-search "college campus students walking india university building" --max-results 5`
**Sample output**: 5 results from other institutions (findmycollege, MVJCE, IUL, Shutterstock) — rejected: they depict other colleges, and the college's own verified photos are available.

## Long-term data behavior
- **Admin credential reset (2026-11-29)**: the owner asked for the existing admin account's email/password to be changed to credentials he supplied in chat (not recorded here or anywhere in code). Implemented as a one-time reset: migration 0003 arms it by storing only a salted PBKDF2 hash of a single-use reset code in `settings` (`admin_reset_code`); the `resetAdminCredentials` action verifies the code, updates the existing admin account (no new admin is created), deletes the code row and writes an `admin_reset_used` tombstone, so the reset can never be replayed and the migration never re-arms it. The sign-in screen shows the reset form only while `getPublicSite.adminResetAvailable` is true. The reset is fired once against the durable database via the build's post-submit action; the password itself appears in no file, UI or log.
- **Refresh policy**: none — all records are user/admin-entered through the UI and read live from ctx.db on every load. No external feed.
- **Growth**: users (students/staff/alumni), subjects, materials (file bytes in ctx.blobs, key in DB), marks, announcements, events, activities and enquiries grow through portal/admin use; lists are paginated or capped server-side.
- **Ordering**: announcements newest first (pinned first); events by date ascending for upcoming; marks by subject; directory lists alphabetical.
- **Time semantics**: event/activity dates are plain calendar dates entered by staff/admin, rendered as entered; created_at timestamps render viewer-local.

## Rejected approaches
- **Tried**: image-search stock photos of Indian college campuses for the hero/sections. **Why rejected**: they show other institutions; the college's own verified photos are already owned locally.
- **Tried**: seeding invented faculty names, student records, events, alumni and sports achievements to make the platform look full. **Why rejected**: content-integrity — the parent already told Darshan these start empty and are created through registration/admin; only the brief-named course structure, the departments implied by it, the verified contact facts, and one bootstrap admin account are seeded.
- **Tried**: Supabase/Express stack named in the brief. **Why rejected**: this artifact runtime provides the equivalent (server actions + per-artifact SQL DB + blob storage + token sessions with salted password hashes); the parent already told Darshan it builds as a working fullstack app here, not a separate Vercel/Supabase repo.
