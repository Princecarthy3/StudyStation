"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Download,
  FileText,
  LoaderCircle,
  LogOut,
  Mail,
  MessageCircle,
  Monitor,
  Moon,
  Shield,
  Smartphone,
  Star,
  Sun,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { saveProfile } from "@/app/app/profile-actions";
import { createClient } from "@/lib/supabase/client";
import type { ThemePreference } from "@/components/theme-provider";
import { useInstallApp } from "@/components/install-app";
import { ReviewModal } from "@/components/review-section";
import { NotificationPreferences } from "@/components/notification-preferences";
import { WindowsIntegrationSettings } from "@/components/windows-integration-settings";
import { WhatsAppFeedbackSection } from "@/components/whatsapp-feedback-section";
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from "@/lib/legal-content";
import { SleekLoader } from "@/components/sleek-loader";

type ProfileSettingsData = {
  fullName: string;
  email: string;
  programme: string;
  university: string;
  semester: string;
  timezone: string;
  avatarUrl: string | null;
  avatarPath: string;
  isAdmin?: boolean;
};

type SectionId =
  | "hub"
  | "profile"
  | "appearance"
  | "notifications"
  | "install"
  | "windows"
  | "feedback"
  | "support"
  | "privacy"
  | "terms"
  | "account";

const maxAvatarSize = 5 * 1024 * 1024;
const avatarTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function SettingsRow({
  icon,
  tone = "neutral",
  title,
  subtitle,
  trailing,
  onClick,
  danger,
}: {
  icon: ReactNode;
  tone?: "neutral" | "purple" | "blue" | "green" | "amber" | "rose" | "indigo";
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`settings-row flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
        onClick ? "settings-row-clickable" : ""
      }`}
    >
      <span className={`settings-icon settings-icon-${tone} grid size-9 shrink-0 place-items-center rounded-[11px]`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] font-semibold ${danger ? "text-[#a44e48]" : "settings-row-title"}`}>
          {title}
        </span>
        {subtitle ? <span className="settings-row-sub mt-0.5 block truncate text-[11px]">{subtitle}</span> : null}
      </span>
      {trailing ?? (onClick ? <ChevronRight className="settings-chevron size-4 shrink-0" /> : null)}
    </Comp>
  );
}

function SettingsGroup({ children }: { children: ReactNode }) {
  return (
    <div className="settings-group overflow-hidden rounded-[18px] divide-y">
      {children}
    </div>
  );
}

function SectionShell({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to settings"
          className="settings-back-btn grid size-9 place-items-center rounded-xl shadow-sm transition"
        >
          <ArrowLeft className="size-4" />
        </button>
        <h1 className="text-[18px] font-black tracking-tight text-[#17132d]">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export function ProfileSettings({
  profile,
  theme,
  onThemeChange,
}: {
  profile: ProfileSettingsData;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}) {
  const router = useRouter();
  const { openInstallInstructions, isInstalled } = useInstallApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SectionId>("hub");
  const [editingField, setEditingField] = useState<
    null | "fullName" | "programme" | "university" | "semester" | "timezone"
  >(null);
  const [fieldDraft, setFieldDraft] = useState("");
  const [avatarPath, setAvatarPath] = useState(profile.avatarPath);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [saving, startSaving] = useTransition();
  const [signingOut, setSigningOut] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const initials =
    profile.fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "ST";
  const avatar = avatarPreview || profile.avatarUrl;
  const isAdmin =
    Boolean(profile.isAdmin) || profile.email?.toLowerCase() === "studystation.support@gmail.com";
  const inputClass =
    "mt-1.5 h-11 w-full rounded-xl border border-[#e5e1eb] bg-white px-3 text-sm text-[#302a40] outline-none focus:border-[#a99aed]";
  const themeLabel = theme === "dark" ? "Dark" : theme === "light" ? "Light" : "System";

  async function chooseAvatar(file?: File) {
    if (!file) return;
    if (!avatarTypes[file.type]) {
      setMessage("Use a JPG, PNG, or WebP image.");
      setMessageIsError(true);
      return;
    }
    if (file.size > maxAvatarSize) {
      setMessage("Keep profile pictures under 5 MB.");
      setMessageIsError(true);
      return;
    }
    setAvatarUploading(true);
    setMessage("");
    try {
      const extension = avatarTypes[file.type];
      const path = `${profile.email.split("@")[0] || "student"}-${Date.now()}.${extension}`;
      const supabase = createClient();
      const { error } = await supabase.storage.from("avatars").upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setAvatarPath(path);
      setAvatarPreview(data.publicUrl);
      // Persist immediately (WhatsApp-style photo update)
      const form = new FormData();
      form.set("fullName", profile.fullName);
      form.set("programme", profile.programme);
      form.set("university", profile.university);
      form.set("semester", profile.semester);
      form.set("timezone", profile.timezone || "UTC");
      form.set("avatarPath", path);
      const result = await saveProfile(form);
      setMessage(result.error ?? "Photo updated.");
      setMessageIsError(Boolean(result.error));
      if (!result.error) router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Picture could not be uploaded.");
      setMessageIsError(true);
    } finally {
      setAvatarUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function removeAvatar() {
    setAvatarPath("");
    setAvatarPreview(null);
    setMessage("");
    startSaving(async () => {
      const form = new FormData();
      form.set("fullName", profile.fullName);
      form.set("programme", profile.programme);
      form.set("university", profile.university);
      form.set("semester", profile.semester);
      form.set("timezone", profile.timezone || "UTC");
      form.set("avatarPath", "");
      const result = await saveProfile(form);
      setMessage(result.error ?? "Photo removed.");
      setMessageIsError(Boolean(result.error));
      if (!result.error) router.refresh();
    });
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } catch (err) {
      setSigningOut(false);
      setMessage(err instanceof Error ? err.message : "We couldn’t sign you out. Please try again.");
      setMessageIsError(true);
    }
  }

  function submitProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("avatarPath", avatarPath);
    setMessage("");
    startSaving(async () => {
      const result = await saveProfile(form);
      setMessage(result.error ?? result.success ?? "Profile update finished.");
      setMessageIsError(Boolean(result.error));
      if (!result.error) {
        setAvatarPreview(null);
        router.refresh();
      }
    });
  }

  async function deleteAccount() {
    setDeleting(true);
    setMessage("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirmation }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Your account could not be deleted.");
      await createClient().auth.signOut();
      router.replace("/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your account could not be deleted.");
      setMessageIsError(true);
      setDeleteDialog(false);
    } finally {
      setDeleting(false);
    }
  }

  const backToHub = () => setSection("hub");

  /* ---------- Detail sections ---------- */

  if (section === "profile") {
    const fieldMeta: Record<
      "fullName" | "programme" | "university" | "semester" | "timezone",
      { label: string; placeholder: string; maxLength: number; hint?: string }
    > = {
      fullName: { label: "Name", placeholder: "Your full name", maxLength: 100 },
      programme: { label: "Programme", placeholder: "e.g. Computer Science", maxLength: 160 },
      university: { label: "University", placeholder: "Your university", maxLength: 160 },
      semester: { label: "Semester", placeholder: "e.g. Semester 2 · 2026", maxLength: 80 },
      timezone: {
        label: "Timezone",
        placeholder: "e.g. Africa/Accra",
        maxLength: 80,
        hint: "Use an IANA timezone such as Africa/Accra or America/New_York.",
      },
    };

    async function saveField(
      field: "fullName" | "programme" | "university" | "semester" | "timezone",
      value: string
    ) {
      const trimmed = value.trim();
      if (field === "fullName" && trimmed.length < 2) {
        setMessage("Name needs at least 2 characters.");
        setMessageIsError(true);
        return;
      }
      setMessage("");
      startSaving(async () => {
        const form = new FormData();
        form.set("fullName", field === "fullName" ? trimmed : profile.fullName);
        form.set("programme", field === "programme" ? trimmed : profile.programme);
        form.set("university", field === "university" ? trimmed : profile.university);
        form.set("semester", field === "semester" ? trimmed : profile.semester);
        form.set("timezone", field === "timezone" ? trimmed || "UTC" : profile.timezone || "UTC");
        form.set("avatarPath", avatarPath);
        const result = await saveProfile(form);
        setMessage(result.error ?? "Saved.");
        setMessageIsError(Boolean(result.error));
        if (!result.error) {
          setEditingField(null);
          router.refresh();
        }
      });
    }

    function openField(field: "fullName" | "programme" | "university" | "semester" | "timezone") {
      const current =
        field === "fullName"
          ? profile.fullName
          : field === "programme"
            ? profile.programme
            : field === "university"
              ? profile.university
              : field === "semester"
                ? profile.semester
                : profile.timezone || "UTC";
      setFieldDraft(current);
      setEditingField(field);
      setMessage("");
    }

    // Inline editor for one field (WhatsApp-style)
    if (editingField) {
      const meta = fieldMeta[editingField];
      return (
        <SectionShell title={meta.label} onBack={() => setEditingField(null)}>
          {message && (
            <p
              role={messageIsError ? "alert" : "status"}
              className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                messageIsError ? "bg-[#fff1ef] text-[#a44e48]" : "bg-[#f1efff] text-[#5b47bd]"
              }`}
            >
              {message}
            </p>
          )}
          <div className="settings-group rounded-[18px] p-4">
            <label className="block text-xs font-bold text-[#625b6d]">
              {meta.label}
              <input
                autoFocus
                value={fieldDraft}
                maxLength={meta.maxLength}
                onChange={(e) => setFieldDraft(e.target.value)}
                placeholder={meta.placeholder}
                className={inputClass}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void saveField(editingField, fieldDraft);
                  }
                }}
              />
            </label>
            {meta.hint && (
              <p className="mt-2 text-[11px] leading-5 text-[#8a8494]">{meta.hint}</p>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveField(editingField, fieldDraft)}
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white transition hover:bg-[#8069ed] disabled:opacity-60"
            >
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
              Save
            </button>
          </div>
        </SectionShell>
      );
    }

    const rows: {
      key: "fullName" | "programme" | "university" | "semester" | "timezone" | "email" | "password";
      label: string;
      value: string;
      muted?: boolean;
      onClick?: () => void;
    }[] = [
      {
        key: "fullName",
        label: "Name",
        value: profile.fullName || "Not set",
        muted: !profile.fullName,
        onClick: () => openField("fullName"),
      },
      {
        key: "programme",
        label: "Programme",
        value: profile.programme || "Add programme",
        muted: !profile.programme,
        onClick: () => openField("programme"),
      },
      {
        key: "university",
        label: "University",
        value: profile.university || "Add university",
        muted: !profile.university,
        onClick: () => openField("university"),
      },
      {
        key: "semester",
        label: "Semester",
        value: profile.semester || "Add semester",
        muted: !profile.semester,
        onClick: () => openField("semester"),
      },
      {
        key: "timezone",
        label: "Timezone",
        value: profile.timezone || "UTC",
        onClick: () => openField("timezone"),
      },
      {
        key: "email",
        label: "Email",
        value: profile.email,
      },
    ];

    return (
      <div className="mx-auto max-w-lg">
        {/* Top bar */}
        <div className="mb-6 flex items-center gap-2">
          <button
            type="button"
            onClick={backToHub}
            aria-label="Back to settings"
            className="settings-back-btn grid size-9 place-items-center rounded-xl shadow-sm transition"
          >
            <ArrowLeft className="size-4" />
          </button>
          <h1 className="flex-1 text-center text-[17px] font-black tracking-tight text-[#17132d] -ml-9">
            Profile
          </h1>
        </div>

        {message && (
          <p
            role={messageIsError ? "alert" : "status"}
            className={`mb-4 rounded-xl px-4 py-3 text-xs font-semibold ${
              messageIsError ? "bg-[#fff1ef] text-[#a44e48]" : "bg-[#f1efff] text-[#5b47bd]"
            }`}
          >
            {message}
          </p>
        )}

        {/* Centered avatar — WhatsApp style */}
        <div className="flex flex-col items-center pb-6">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={avatarUploading}
            className="relative size-[120px] shrink-0 disabled:opacity-60"
            aria-label="Edit photo"
          >
            {avatar ? (
              <Image
                src={avatar}
                alt=""
                width={120}
                height={120}
                unoptimized
                className="size-[120px] rounded-full border-2 border-[#ece8f3] object-cover shadow-sm"
              />
            ) : (
              <span className="grid size-[120px] place-items-center rounded-full bg-gradient-to-tr from-[#7259e8] to-[#a18bff] text-3xl font-black text-white shadow-sm">
                {initials}
              </span>
            )}
            {avatarUploading && (
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/35">
                <LoaderCircle className="size-7 animate-spin text-white" />
              </span>
            )}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => void chooseAvatar(event.currentTarget.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={avatarUploading}
            className="mt-3 text-[14px] font-semibold text-[#7259e8]"
          >
            Edit photo
          </button>
          {avatar && (
            <button
              type="button"
              onClick={removeAvatar}
              className="mt-1 text-[12px] font-semibold text-[#a44e48]"
            >
              Remove photo
            </button>
          )}
        </div>

        {/* Field rows */}
        <div className="settings-group overflow-hidden rounded-[16px] divide-y">
          {rows.map((row) => {
            const clickable = Boolean(row.onClick);
            const Comp = clickable ? "button" : "div";
            return (
              <Comp
                key={row.key}
                type={clickable ? "button" : undefined}
                onClick={row.onClick}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left ${
                  clickable ? "hover:bg-[#f7f5fc] active:bg-[#f0edf8]" : ""
                }`}
              >
                <span className="w-[100px] shrink-0 settings-row-title text-[14px] font-semibold">
                  {row.label}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-right text-[14px] ${
                    row.muted ? "text-[#7259e8]" : "text-[#8a8494]"
                  }`}
                >
                  {row.value}
                </span>
                {clickable ? <ChevronRight className="size-4 shrink-0 text-[#b0a9bc]" /> : null}
              </Comp>
            );
          })}
        </div>

        <div className="settings-group mt-4 overflow-hidden rounded-[16px]">
          <a
            href="/auth/forgot-password"
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-[#f7f5fc]"
          >
            <span className="flex-1 settings-row-title text-[14px] font-semibold">Change password</span>
            <ChevronRight className="size-4 shrink-0 text-[#b0a9bc]" />
          </a>
        </div>

        <p className="mt-4 px-1 text-center text-[11px] leading-5 text-[#9a94a3]">
          Email is used for sign-in and can’t be changed here. Contact support if you need help.
        </p>
      </div>
    );
  }

  if (section === "appearance") {
    return (
      <SectionShell title="Appearance" onBack={backToHub}>
        <SettingsGroup>
          {(
            [
              { value: "light" as const, label: "Light", Icon: Sun },
              { value: "dark" as const, label: "Dark", Icon: Moon },
              { value: "system" as const, label: "System", Icon: Monitor },
            ] as const
          ).map(({ value, label, Icon }) => (
            <SettingsRow
              key={value}
              icon={<Icon className="size-4" />}
              tone="purple"
              title={label}
              subtitle={
                value === "system"
                  ? "Match your device setting"
                  : value === "dark"
                    ? "Easier on the eyes at night"
                    : "Bright study workspace"
              }
              onClick={() => onThemeChange(value)}
              trailing={
                theme === value ? (
                  <Check className="size-4 text-[#7259e8]" />
                ) : (
                  <span className="size-4" />
                )
              }
            />
          ))}
        </SettingsGroup>
      </SectionShell>
    );
  }

  if (section === "notifications") {
    return (
      <SectionShell title="Notifications" onBack={backToHub}>
        <NotificationPreferences />
      </SectionShell>
    );
  }

  if (section === "install") {
    return (
      <SectionShell title="Install app" onBack={backToHub}>
        <section className="settings-group rounded-[18px] p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]">
              <Smartphone className="size-4" />
            </span>
            <div>
              <h2 className="settings-row-title text-sm font-extrabold">StudyStation on your device</h2>
              <p className="mt-1 settings-row-sub text-xs leading-5">
                Install the web app for faster access, home-screen launch, and a fuller mobile experience.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openInstallInstructions}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white transition hover:bg-[#8069ed]"
          >
            <Download className="size-4" />
            {isInstalled ? "App installed · View options" : "Install app"}
          </button>
        </section>
      </SectionShell>
    );
  }

  if (section === "windows") {
    return (
      <SectionShell title="Windows integration" onBack={backToHub}>
        <WindowsIntegrationSettings />
      </SectionShell>
    );
  }

  if (section === "feedback") {
    return (
      <SectionShell title="Feedback & review" onBack={backToHub}>
        <p className="settings-help text-[13px] leading-5">
          Share how StudyStation is working for you, or message the team on WhatsApp with a ready-made template.
        </p>

        <SettingsGroup>
          <SettingsRow
            icon={<Star className="size-4" />}
            tone="amber"
            title="Leave a public review"
            subtitle="Shown on the StudyStation landing page"
            onClick={() => setReviewModalOpen(true)}
          />
        </SettingsGroup>

        <div className="mt-5 space-y-2">
          <p className="px-1 text-[10px] font-black uppercase tracking-[.14em] text-[#8a8494]">
            Message on WhatsApp
          </p>
          <WhatsAppFeedbackSection studentName={profile.fullName} university={profile.university} />
        </div>

        {reviewModalOpen && <ReviewModal onClose={() => setReviewModalOpen(false)} />}
      </SectionShell>
    );
  }

  if (section === "support") {
    return (
      <SectionShell title="Support" onBack={backToHub}>
        <p className="settings-help text-[13px] leading-5">
          Need help with StudyStation? Reach us directly — we usually reply within a day.
        </p>
        <SettingsGroup>
          <a
            href="https://wa.me/233536918893?text=Hi%20StudyStation%20support%2C%20I%20need%20help%20with%3A%20"
            target="_blank"
            rel="noopener noreferrer"
            className="settings-row settings-row-clickable flex w-full items-center gap-3 px-3.5 py-3 text-left no-underline"
          >
            <span className="settings-icon settings-icon-green grid size-9 shrink-0 place-items-center rounded-[11px]">
              <MessageCircle className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="settings-row-title block text-[14px] font-semibold">WhatsApp</span>
              <span className="settings-row-sub mt-0.5 block text-[11px]">+233 53 691 8893</span>
            </span>
            <ChevronRight className="settings-chevron size-4 shrink-0" />
          </a>
          <a
            href="mailto:studystation.support@gmail.com?subject=StudyStation%20support"
            className="settings-row settings-row-clickable flex w-full items-center gap-3 px-3.5 py-3 text-left no-underline"
          >
            <span className="settings-icon settings-icon-blue grid size-9 shrink-0 place-items-center rounded-[11px]">
              <Mail className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="settings-row-title block text-[14px] font-semibold">Email</span>
              <span className="settings-row-sub mt-0.5 block text-[11px]">studystation.support@gmail.com</span>
            </span>
            <ChevronRight className="settings-chevron size-4 shrink-0" />
          </a>
        </SettingsGroup>
      </SectionShell>
    );
  }


  if (section === "privacy" || section === "terms") {
    const isPrivacy = section === "privacy";
    const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
    return (
      <SectionShell title={isPrivacy ? "Privacy Policy" : "Terms of Service"} onBack={backToHub}>
        <div className="settings-group space-y-5 rounded-[18px] p-4 sm:p-5">
          {sections.map((block) => (
            <div key={block.heading}>
              <h2 className="settings-row-title text-[14px] font-extrabold">{block.heading}</h2>
              {(block.paragraphs ?? []).map((p) => (
                <p key={p.slice(0, 40)} className="settings-row-sub mt-2 text-[13px] leading-5">
                  {p}
                </p>
              ))}
              {block.bullets && block.bullets.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-5">
                  {block.bullets.map((b) => (
                    <li key={b.slice(0, 40)} className="settings-row-sub text-[13px] leading-5">
                      {b}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      </SectionShell>
    );
  }

  if (section === "account") {
    return (
      <SectionShell title="Session & account" onBack={backToHub}>
        {message && (
          <p
            role={messageIsError ? "alert" : "status"}
            className={`rounded-xl px-4 py-3 text-xs font-semibold ${
              messageIsError ? "bg-[#fff1ef] text-[#a44e48]" : "bg-[#f1efff] text-[#5b47bd]"
            }`}
          >
            {message}
          </p>
        )}
        <SettingsGroup>
          <SettingsRow
            icon={<LogOut className="size-4" />}
            tone="neutral"
            title="Sign out"
            subtitle="End your session on this device"
            onClick={() => void handleSignOut()}
          />
          <SettingsRow
            icon={<Trash2 className="size-4" />}
            tone="rose"
            title="Delete account"
            subtitle="Permanently remove your StudyStation data"
            danger
            onClick={() => {
              setDeleteConfirmation("");
              setDeleteDialog(true);
            }}
          />
        </SettingsGroup>

        {signingOut &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed inset-0 z-[300]">
              <SleekLoader label="Signing you out safely…" />
            </div>,
            document.body
          )}

        {deleteDialog && (
          <div className="fixed inset-0 z-[100] grid place-items-center bg-[#17132d]/55 p-4 backdrop-blur-sm">
            <section
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              className="w-full max-w-md rounded-[24px] bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#b14f49]">
                    Permanent action
                  </p>
                  <h2 id="delete-account-title" className="mt-1 text-xl font-black text-[#28233a]">
                    Delete your account?
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setDeleteDialog(false)}
                  className="grid size-8 place-items-center rounded-lg bg-[#f4f2f7]"
                >
                  <X className="size-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#706a79]">
                This permanently deletes your StudyStation account and associated study data. This cannot be
                undone.
              </p>
              <label className="mt-4 block text-xs font-bold text-[#625b6d]">
                Type DELETE to confirm
                <input
                  autoFocus
                  value={deleteConfirmation}
                  onChange={(event) => setDeleteConfirmation(event.target.value)}
                  className={inputClass}
                />
              </label>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteDialog(false)}
                  className="h-10 rounded-xl px-4 text-xs font-bold text-[#777180]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void deleteAccount()}
                  disabled={deleteConfirmation !== "DELETE" || deleting}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#ae4d48] px-4 text-xs font-extrabold text-white disabled:opacity-50"
                >
                  {deleting && <LoaderCircle className="size-4 animate-spin" />}
                  Permanently delete
                </button>
              </div>
            </section>
          </div>
        )}
      </SectionShell>
    );
  }

  /* ---------- Hub (Telegram-style) ---------- */

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">Your account</p>
        <h1 className="mt-1 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[28px]">
          Settings
        </h1>
      </header>

      {/* Profile card */}
      <button
        type="button"
        onClick={() => setSection("profile")}
        className="settings-profile-card flex w-full items-center gap-3.5 rounded-[18px] p-3.5 text-left transition"
      >
        <div className="relative size-14 shrink-0">
          {avatar ? (
            <Image
              src={avatar}
              alt=""
              width={56}
              height={56}
              unoptimized
              className="size-14 rounded-2xl object-cover"
            />
          ) : (
            <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-tr from-[#7259e8] to-[#a18bff] text-base font-black text-white">
              {initials}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-extrabold text-[#17132d]">{profile.fullName}</p>
          <p className="mt-0.5 truncate text-[12px] text-[#8a8494]">{profile.email}</p>
          {(profile.programme || profile.university) && (
            <p className="mt-0.5 truncate text-[11px] text-[#a39dad]">
              {[profile.programme, profile.university].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <ChevronRight className="size-5 shrink-0 text-[#b0a9bc]" />
      </button>

      <SettingsGroup>
        <SettingsRow
          icon={<UserRound className="size-4" />}
          tone="indigo"
          title="My Profile"
          subtitle="Name, photo, programme, university"
          onClick={() => setSection("profile")}
        />
        <SettingsRow
          icon={theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
          tone="purple"
          title="Appearance"
          subtitle={themeLabel}
          onClick={() => setSection("appearance")}
        />
        <SettingsRow
          icon={<Bell className="size-4" />}
          tone="rose"
          title="Notifications"
          subtitle="Tasks, lessons, and announcements"
          onClick={() => setSection("notifications")}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          icon={<Download className="size-4" />}
          tone="green"
          title="Install app"
          subtitle={isInstalled ? "Installed on this device" : "Add StudyStation to your home screen"}
          onClick={() => setSection("install")}
        />
        <SettingsRow
          icon={<Monitor className="size-4" />}
          tone="blue"
          title="Windows integration"
          subtitle="Desktop companion & notifications"
          onClick={() => setSection("windows")}
        />
        <SettingsRow
          icon={<Star className="size-4" />}
          tone="amber"
          title="Feedback & review"
          subtitle="Rate the app or message support"
          onClick={() => setSection("feedback")}
        />
      </SettingsGroup>

      {isAdmin && (
        <SettingsGroup>
          <SettingsRow
            icon={<Shield className="size-4" />}
            tone="purple"
            title="Admin portal"
            subtitle="Metrics, users, and system tools"
            onClick={() => {
              window.location.href = "/admin";
            }}
          />
        </SettingsGroup>
      )}

      <SettingsGroup>
        <SettingsRow
          icon={<MessageCircle className="size-4" />}
          tone="green"
          title="Support"
          subtitle="WhatsApp or email the StudyStation team"
          onClick={() => setSection("support")}
        />
        <SettingsRow
          icon={<Shield className="size-4" />}
          tone="neutral"
          title="Privacy Policy"
          subtitle="How we handle your data"
          onClick={() => setSection("privacy")}
        />
        <SettingsRow
          icon={<FileText className="size-4" />}
          tone="neutral"
          title="Terms of Service"
          subtitle="Rules for using StudyStation"
          onClick={() => setSection("terms")}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          icon={<LogOut className="size-4" />}
          tone="neutral"
          title="Session & account"
          subtitle="Sign out or delete your account"
          onClick={() => setSection("account")}
        />
      </SettingsGroup>
    </div>
  );
}
