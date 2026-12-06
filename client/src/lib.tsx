// Shared types, helpers and small UI building blocks for the platform.

import { useState, type ReactNode } from "react";
/** Reads a File as base64 (data URL stripped to the raw payload). */
export async function fileToBase64(file: File): Promise<{ dataBase64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
  const dataBase64 = dataUrl.split(",", 2)[1] ?? "";
  return { dataBase64, mimeType: file.type || "application/octet-stream" };
}
import { api, type ApiResponse } from "./api";
import collegeLogo from "./assets/college-logo.jpg";

export type PublicSiteData = ApiResponse<typeof api, "getPublicSite">;
export type User = ApiResponse<typeof api, "me">["user"];
export type Course = PublicSiteData["courses"][number];
export type Subject = ApiResponse<typeof api, "getStudentDashboard">["subjects"][number];
export type Material = PublicSiteData["materials"][number];
export type Announcement = PublicSiteData["announcements"][number];
export type CollegeEvent = PublicSiteData["events"][number];
export type Activity = PublicSiteData["activities"][number];
export type Settings = PublicSiteData["settings"];
export type Mark = ApiResponse<typeof api, "getStudentDashboard">["marks"][number];

export const TOKEN_KEY = "vedantha-platform-token";

// The college's own logo (the Vedanta "Igniting Minds" emblem, supplied by
// the college and already used on its website), shown as a clean circle
// with a gold ring — the white disc is zoomed slightly so none of the
// photo's background shows inside the ring.
export function CollegeLogo({ size = 40 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-sm ring-2 ring-[var(--gold)]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src={collegeLogo}
        alt=""
        className="h-full w-full scale-[1.22] object-cover"
        loading="eager"
      />
    </span>
  );
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtEventDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export async function filePayload(
  file: File,
): Promise<{ dataBase64: string; fileName: string; mimeType: string }> {
  const { dataBase64, mimeType } = await fileToBase64(file);
  return { dataBase64, fileName: file.name, mimeType };
}

export async function downloadMaterial(id: number): Promise<void> {
  const res = await api.getMaterialDownload({ id });
  const target = res.url ?? res.externalUrl;
  if (target) window.open(target, "_blank", "noopener");
}

export const inputCls =
  "min-h-12 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)]/75 px-3 py-2.5 text-base text-[var(--text)] shadow-[inset_0_1px_2px_rgba(10,31,68,0.05)] backdrop-blur-md transition placeholder:text-[var(--dim)] focus:border-[var(--gold)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--gold)]/30";

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-[var(--text)]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[var(--dim)]">{hint}</span> : null}
    </label>
  );
}

export function PrimaryBtn({
  children,
  onClick,
  disabled,
  type,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "submit" | "button";
  className?: string;
}) {
  return (
    <button
      type={type ?? "button"}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--gold)]/60 bg-[var(--surface)]/90 px-5 py-3 text-sm font-semibold text-[var(--text)] shadow-[0_8px_22px_rgba(10,31,68,0.12)] backdrop-blur-md transition hover:border-[var(--gold)] hover:bg-[var(--surface)] hover:shadow-[0_10px_26px_rgba(10,31,68,0.16)] active:bg-[var(--gold-soft)]/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostBtn({
  children,
  onClick,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)]/80 px-4 py-2.5 text-sm font-medium text-[var(--text)] shadow-sm backdrop-blur-md transition hover:border-[var(--gold)] hover:shadow active:bg-[var(--gold-soft)]/40 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function GoldBtn({
  children,
  onClick,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-5 py-3 text-sm font-semibold text-[#0a1f44] shadow-[0_8px_22px_rgba(194,161,77,0.4)] ring-1 ring-white/25 transition hover:brightness-110 hover:shadow-[0_10px_28px_rgba(194,161,77,0.5)] active:brightness-95 ${className}`}
    >
      {children}
    </button>
  );
}

export function DeleteBtn({
  label,
  onDelete,
  pending,
}: {
  label: string;
  onDelete: () => void;
  pending?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-11 items-center rounded-md px-2.5 py-1 text-sm font-medium text-[var(--danger)] hover:bg-red-500/10"
      >
        Delete
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label={`Confirm ${label}`}
        disabled={pending}
        onClick={onDelete}
        className="inline-flex min-h-11 items-center rounded-md bg-[var(--danger)] px-2.5 py-1 text-sm font-semibold text-white disabled:opacity-50"
      >
        Confirm
      </button>
      <button
        type="button"
        aria-label="Cancel delete"
        onClick={() => setConfirming(false)}
        className="inline-flex min-h-11 items-center rounded-md px-2.5 py-1 text-sm text-[var(--dim)]"
      >
        Cancel
      </button>
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#061530]/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="glass-auth max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-display text-xl font-semibold text-[var(--text)]">{title}</h3>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border)] text-lg leading-none text-[var(--dim)]"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--gold)]/45 bg-[var(--surface)]/55 px-4 py-8 text-center text-sm text-[var(--dim)] backdrop-blur-md">
      {text}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-[var(--danger)]">
      {message}
    </p>
  );
}

export function SectionHead({
  title,
  sub,
  light,
}: {
  title: string;
  sub?: string;
  light?: boolean;
}) {
  return (
    <div className="mb-6">
      <div className="mb-2 h-0.5 w-12 bg-[var(--gold)]" aria-hidden="true" />
      <h2
        className={`font-display text-3xl font-bold sm:text-4xl ${
          light ? "text-white" : "text-[var(--text)]"
        }`}
      >
        {title}
      </h2>
      {sub ? (
        <p className={`mt-2 max-w-2xl text-base ${light ? "text-white/75" : "text-[var(--dim)]"}`}>
          {sub}
        </p>
      ) : null}
    </div>
  );
}

export const KIND_LABEL: Record<Material["kind"], string> = {
  notes: "Notes",
  "question-paper": "Question Paper",
  resource: "Resource",
  lab: "Lab Material",
};
