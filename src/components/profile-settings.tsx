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
  LoaderCircle,
  LogOut,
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
  | "account";

const maxAvatarSize = 5 * 1024 * 1024;
const avatarTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function SettingsRow({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  trailing,
  onClick,
  danger,
}: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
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
      className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
        onClick ? "hover:bg-[#f7f5fc] active:bg-[#f0edf8]" : ""
      }`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-[11px] ${iconBg} ${iconColor}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] font-semibold ${danger ? "text-[#a44e48]" : "text-[#1c1830]"}`}>
          {title}
        </span>
        {subtitle ? <span className="mt-0.5 block truncate text-[11px] text-[#8a8494]">{subtitle}</span> : null}
      </span>
      {trailing ?? (onClick ? <ChevronRight className="size-4 shrink-0 text-[#b0a9bc]" /> : null)}
    </Comp>
  );
}

function SettingsGroup({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-[#ebe7f2] bg-white divide-y divide-[#f0edf5]">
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
          className="grid size-9 place-items-center rounded-xl border border-[#e8e4ef] bg-white text-[#4e485b] shadow-sm transition hover:bg-[#f7f5fc]"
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
      setMessage("Picture ready. Save your profile to apply it.");
      setMessageIsError(false);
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
    setMessage("Picture removal is ready. Save your profile to apply it.");
    setMessageIsError(false);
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
    return (
      <SectionShell title="My Profile" onBack={backToHub}>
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
        <section className="rounded-[18px] border border-[#ebe7f2] bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 border-b border-[#f0edf4] pb-5 sm:flex-row sm:items-center">
            <div className="relative size-[88px] shrink-0">
              {avatar ? (
                <Image
                  src={avatar}
                  alt={`${profile.fullName} profile`}
                  width={88}
                  height={88}
                  unoptimized
                  className="size-[88px] rounded-[26px] border border-[#ece8f3] object-cover"
                />
              ) : (
                <span className="grid size-[88px] place-items-center rounded-[26px] bg-gradient-to-tr from-[#7259e8] to-[#a18bff] text-2xl font-black text-white">
                  {initials}
                </span>
              )}
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={avatarUploading}
                aria-label="Upload profile picture"
                className="absolute -bottom-2 -right-2 grid size-9 place-items-center rounded-xl border-2 border-white bg-[#7259e8] text-white shadow-sm disabled:opacity-60"
              >
                <Camera className="size-4" />
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => void chooseAvatar(event.currentTarget.files?.[0])}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-extrabold text-[#28233a]">{profile.fullName}</h2>
              <p className="mt-1 truncate text-xs text-[#85808d]">{profile.email}</p>
              <p className="mt-2 text-[10px] text-[#9993a0]">JPG, PNG, or WebP · up to 5 MB</p>
            </div>
            {avatar && (
              <button
                type="button"
                onClick={removeAvatar}
                className="self-start rounded-lg px-3 py-2 text-xs font-bold text-[#8c5960] hover:bg-[#fff1f1]"
              >
                Remove picture
              </button>
            )}
          </div>

          <form onSubmit={submitProfile} className="pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-bold text-[#625b6d]">
                Full name
                <input
                  name="fullName"
                  required
                  minLength={2}
                  maxLength={100}
                  defaultValue={profile.fullName}
                  className={inputClass}
                />
              </label>
              <label className="text-xs font-bold text-[#625b6d]">
                Email address
                <input
                  value={profile.email}
                  readOnly
                  className={`${inputClass} cursor-not-allowed bg-[#f8f7fa]`}
                />
                <span className="mt-1 block text-[10px] font-normal text-[#9993a0]">
                  Contact support to change your sign-in email.
                </span>
              </label>
              <label className="text-xs font-bold text-[#625b6d]">
                Programme or degree
                <input
                  name="programme"
                  maxLength={160}
                  defaultValue={profile.programme}
                  className={inputClass}
                  placeholder="e.g. Computer Science"
                />
              </label>
              <label className="text-xs font-bold text-[#625b6d]">
                University
                <input
                  name="university"
                  maxLength={160}
                  defaultValue={profile.university}
                  className={inputClass}
                  placeholder="Your university"
                />
              </label>
              <label className="text-xs font-bold text-[#625b6d]">
                Current semester
                <input
                  name="semester"
                  maxLength={80}
                  defaultValue={profile.semester}
                  className={inputClass}
                  placeholder="e.g. Semester 2 · 2026"
                />
              </label>
              <label className="text-xs font-bold text-[#625b6d]">
                Timezone
                <input
                  name="timezone"
                  maxLength={80}
                  defaultValue={profile.timezone || "UTC"}
                  className={inputClass}
                  placeholder="e.g. Africa/Accra"
                />
                <span className="mt-1 block text-[10px] font-normal text-[#9993a0]">
                  Use an IANA timezone such as Africa/Accra or America/New_York.
                </span>
              </label>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-3 border-t border-[#f0edf4] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <a href="/auth/forgot-password" className="text-xs font-bold text-[#7259e8] hover:underline">
                Change password
              </a>
              <button
                type="submit"
                disabled={saving || avatarUploading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white transition hover:bg-[#8069ed] disabled:opacity-60"
              >
                {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                Save profile
              </button>
            </div>
          </form>
        </section>
      </SectionShell>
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
              iconBg={theme === value ? "bg-[#f3f0ff]" : "bg-[#f4f2f8]"}
              iconColor={theme === value ? "text-[#624bc7]" : "text-[#6b6578]"}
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
        <section className="rounded-[18px] border border-[#ebe7f2] bg-white p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]">
              <Smartphone className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#28233a]">StudyStation on your device</h2>
              <p className="mt-1 text-xs leading-5 text-[#85808d]">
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
        <SettingsGroup>
          <SettingsRow
            icon={<Star className="size-4" />}
            iconBg="bg-[#fff8e8]"
            iconColor="text-[#d4a106]"
            title="Share a StudyStation review"
            subtitle="Help other students discover the app"
            onClick={() => setReviewModalOpen(true)}
          />
        </SettingsGroup>
        <div className="mt-4">
          <WhatsAppFeedbackSection studentName={profile.fullName} university={profile.university} />
        </div>
        {reviewModalOpen && <ReviewModal onClose={() => setReviewModalOpen(false)} />}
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
            iconBg="bg-[#f4f2f8]"
            iconColor="text-[#4e485b]"
            title="Sign out"
            subtitle="End your session on this device"
            onClick={() => void handleSignOut()}
          />
          <SettingsRow
            icon={<Trash2 className="size-4" />}
            iconBg="bg-[#fff1ef]"
            iconColor="text-[#a44e48]"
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
        className="flex w-full items-center gap-3.5 rounded-[18px] border border-[#ebe7f2] bg-white p-3.5 text-left shadow-sm transition hover:bg-[#faf9fd] active:bg-[#f4f1fb]"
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
          iconBg="bg-[#eef2ff]"
          iconColor="text-[#4f46e5]"
          title="My Profile"
          subtitle="Name, photo, programme, university"
          onClick={() => setSection("profile")}
        />
        <SettingsRow
          icon={theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
          iconBg="bg-[#f3f0ff]"
          iconColor="text-[#7259e8]"
          title="Appearance"
          subtitle={themeLabel}
          onClick={() => setSection("appearance")}
        />
        <SettingsRow
          icon={<Bell className="size-4" />}
          iconBg="bg-[#fff1ef]"
          iconColor="text-[#e11d48]"
          title="Notifications"
          subtitle="Tasks, lessons, and announcements"
          onClick={() => setSection("notifications")}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          icon={<Download className="size-4" />}
          iconBg="bg-[#ecfdf5]"
          iconColor="text-[#059669]"
          title="Install app"
          subtitle={isInstalled ? "Installed on this device" : "Add StudyStation to your home screen"}
          onClick={() => setSection("install")}
        />
        <SettingsRow
          icon={<Monitor className="size-4" />}
          iconBg="bg-[#eff6ff]"
          iconColor="text-[#2563eb]"
          title="Windows integration"
          subtitle="Desktop companion & notifications"
          onClick={() => setSection("windows")}
        />
        <SettingsRow
          icon={<Star className="size-4" />}
          iconBg="bg-[#fff8e8]"
          iconColor="text-[#d4a106]"
          title="Feedback & review"
          subtitle="Rate the app or message support"
          onClick={() => setSection("feedback")}
        />
      </SettingsGroup>

      {isAdmin && (
        <SettingsGroup>
          <SettingsRow
            icon={<Shield className="size-4" />}
            iconBg="bg-[#f3e8ff]"
            iconColor="text-[#7c3aed]"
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
          icon={<LogOut className="size-4" />}
          iconBg="bg-[#f4f2f8]"
          iconColor="text-[#4e485b]"
          title="Session & account"
          subtitle="Sign out or delete your account"
          onClick={() => setSection("account")}
        />
      </SettingsGroup>
    </div>
  );
}
