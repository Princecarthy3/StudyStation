"use client";

/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import katex from "katex";
import {
  Archive,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Clipboard,
  Clock3,
  Download,
  FileDown,
  FileText,
  Layers3,
  LoaderCircle,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import { PdfPageViewer } from "@/components/pdf-page-viewer";
import { WorkspaceHolidayBanner } from "@/components/festive-christmas";
import { AiStudyLab } from "@/components/ai-study-lab";
import type { ReactNode } from "react";
import { AudioPlayer } from "@/components/audio-player";
import { exportNoteToPdf } from "@/lib/pdf-export";
import {
  createStudyTask,
  removeCourse,
  saveCourse,
  setCourseArchived,
  type Stage6ActionResult,
} from "@/app/app/stage6-actions";
import type { PlannerData } from "@/components/study-planner";

export type Stage6Course = {
  id: string;
  title: string;
  code: string;
  color: string;
  term: string | null;
  archived: boolean;
};

export type Stage6Task = {
  id: string;
  title: string;
  dueAt: string | null;
  status: string;
  courseId: string | null;
};

export type Stage6Event = {
  id: string;
  title: string;
  type: string;
  location: string | null;
  startsAt: string;
  endsAt: string;
  courseId: string | null;
};

export type OrganizedKeyTerm = {
  term: string;
  definition: string;
};

export type OrganizedNoteSection = {
  heading: string;
  body: string;
  bullets?: string[];
  takeaways?: string[];
};

export type OrganizedStudyQuestion = {
  question: string;
  answer?: string;
};

export type OrganizedNoteContent = {
  title: string;
  summary: string;
  keyTerms?: OrganizedKeyTerm[];
  sections?: OrganizedNoteSection[];
  takeaways?: string[];
  studyQuestions?: OrganizedStudyQuestion[];
  actionChecklist?: string[];
};

export type OrganizedNoteData = {
  id?: string;
  title: string;
  summary: string;
  content: OrganizedNoteContent;
  createdAt?: string;
  updatedAt?: string;
};

export type Stage6Lecture = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  durationSeconds: number | null;
  courseId: string | null;
  transcript?: string | null;
  note?: OrganizedNoteData | null;
  sourceType?: string | null;
  mediaUrl?: string | null;
  processingError?: string | null;
  processing_error?: string | null;
};

export type Stage6DashboardData = {
  courses: Stage6Course[];
  tasks: Stage6Task[];
  events: Stage6Event[];
  lectures: Stage6Lecture[];
  errors: {
    courses: boolean;
    tasks: boolean;
    events: boolean;
    lectures: boolean;
  };
  context: string[];
  currentSemester: string | null;
  timezone: string;
};

function displayDate(value: string, timezone: string, includeTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: timezone || "UTC",
  }).format(date);
}

function dateStatus(value: string | null, timezone: string) {
  if (!value) return "No deadline";
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return "Date unavailable";
  if (due.getTime() < Date.now()) return `Overdue · ${displayDate(value, timezone)}`;
  return `Due ${displayDate(value, timezone)}`;
}

function SectionError({ children }: { children: string }) {
  return <p role="status" className="rounded-xl bg-[#fff1ef] px-3 py-2.5 text-xs leading-5 text-[#a44e48]">{children}</p>;
}

function EmptyState({ title, copy, action }: { title: string; copy: string; action?: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-[#e3deeb] bg-[#fbfaff] px-4 py-7 text-center">
    <p className="text-sm font-extrabold text-[#373145]">{title}</p>
    <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#8a8494]">{copy}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>;
}

function QuickAction({ icon: Icon, title, copy, onClick, disabled = false }: {
  icon: typeof Upload;
  title: string;
  copy: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const content = <><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f0edff] text-[#7259e8]"><Icon className="size-4" /></span><span className="min-w-0 text-left"><span className="block text-xs font-extrabold">{title}</span><span className="mt-0.5 block text-[10px] leading-4 text-[#8a8494]">{copy}</span></span>{disabled && <span className="ml-auto shrink-0 rounded-full bg-[#f1eff5] px-2 py-1 text-[8px] font-black uppercase tracking-wide text-[#85808d]">Later</span>}</>;
  const className = `flex min-h-[72px] items-center gap-3 rounded-2xl border border-[#e9e5ef] bg-white p-3 text-left transition ${disabled ? "cursor-not-allowed opacity-75" : "hover:-translate-y-0.5 hover:border-[#cfc5f3] hover:shadow-[0_10px_25px_rgba(39,29,74,.07)]"}`;
  return disabled ? <div aria-disabled="true" className={className}>{content}</div> : <button type="button" onClick={onClick} className={className}>{content}</button>;
}

export function Stage6Dashboard({
  data,
  plannerData,
  fullName,
  onCapture,
  onAssistant,
  onGroups,
  onOpenCourse,
  onOpenCourses,
  onOpenLecture,
  onOpenLectures,
  onOpenPlanner,
}: {
  data: Stage6DashboardData;
  plannerData: PlannerData;
  fullName: string;
  onCapture: () => void;
  onAssistant: () => void;
  onGroups: () => void;
  onOpenCourse: (id: string) => void;
  onOpenCourses: () => void;
  onOpenLecture?: (lecture: Stage6Lecture) => void;
  onOpenLectures: () => void;
  onOpenPlanner: () => void;
}) {
  const router = useRouter();
  const [taskDialog, setTaskDialog] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const rawFirst = fullName.trim().split(/\s+/).filter(Boolean)[0] || "";
  const firstName = !rawFirst || /^studystation$/i.test(rawFirst) ? "Student" : rawFirst;
  const activeCourses = useMemo(() => data.courses.filter((course) =>
    !course.archived && (!data.currentSemester || !course.term || course.term === data.currentSemester)), [data.courses, data.currentSemester]);
  const courseNames = useMemo(() => new Map(data.courses.map((course) => [course.id, `${course.code} · ${course.title}`])), [data.courses]);
  const calendarItems = [
    ...data.events
      .map((event) => ({
        id: `event-${event.id}`,
        title: event.title,
        startsAt: event.startsAt,
        detail: event.location || (event.type === "review" ? "Review block" : event.type === "exam" ? "Exam" : event.type === "lab" ? "Lab" : event.type === "lecture" ? "Class lecture" : "Study block"),
      })),
    ...plannerData.groupSessions.map((session) => ({
      id: `group-${session.id}`,
      title: session.title,
      startsAt: session.startsAt,
      detail: `Study group · ${session.groupName}`,
    })),
  ].sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt)).slice(0, 5);
  const progressCards = [
    { label: "Tasks completed", value: plannerData.progress.completedTasks, detail: "Saved tasks marked complete" },
    { label: "Lectures processed", value: plannerData.progress.processedLectures, detail: "Ready transcripts in your library" },
    {
      label: "Quiz attempts",
      value: plannerData.progress.quizAttempts,
      detail: plannerData.progress.recentQuizAverage === null
        ? "No scored attempts yet"
        : `${plannerData.progress.recentQuizAverage}% average · latest 10`,
    },
  ];

  function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    startTransition(async () => {
      const result = await createStudyTask(new FormData(form));
      setMessage(result.error ?? result.success ?? "Task update completed.");
      if (!result.error) {
        form.reset();
        setTaskDialog(false);
        router.refresh();
      }
    });
  }

  return <div className="fade-up space-y-5">
    <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">Your study space</p>
        <h1 className="mt-1 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">Welcome back, {firstName}</h1>
        <p className="mt-1.5 text-[12px] leading-5 text-[#7d7789]">{data.context.length ? data.context.join(" · ") : "Your courses, study tasks, and lectures in one place."}</p>
      </div>
      <button type="button" onClick={() => setTaskDialog(true)} className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#7259e8] px-4 text-[11px] font-extrabold text-white transition hover:bg-[#8069ed] sm:self-auto"><Plus className="size-4" /> Add a task</button>
    </section>

    <WorkspaceHolidayBanner
      firstName={firstName}
      onAskAssistant={onAssistant}
      onOpenPlanner={onOpenPlanner}
    />

    <section aria-label="Quick actions" className="grid gap-2 sm:grid-cols-3">
      <QuickAction icon={Upload} title="Upload a lecture" copy="Turn class material into notes" onClick={onCapture} />
      <QuickAction icon={Sparkles} title="Ask StudyStation" copy="Get help with your studies" onClick={onAssistant} />
      <QuickAction icon={UsersRound} title="Study groups" copy="Find classmates and plan sessions" onClick={onGroups} />
    </section>

    {message && <p role="status" className="rounded-xl bg-[#f1efff] px-4 py-3 text-xs font-semibold text-[#5b47bd]">{message}</p>}

    <section aria-label="Learning progress from saved records" className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">Your learning overview</p><h2 className="mt-1 text-[16px] font-extrabold">Progress at a glance</h2></div>
        <button type="button" onClick={onOpenPlanner} className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-xl bg-[#f3f0ff] px-3 text-[10px] font-extrabold text-[#7259e8] transition hover:bg-[#ebe6ff] sm:self-auto"><CalendarDays className="size-3.5" /> Open planner</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {progressCards.map((item) => <article key={item.label} className="rounded-2xl border border-[#f0edf4] bg-[#fbfaff] p-3.5">
          <p className="text-[9px] font-black uppercase tracking-[.1em] text-[#908a98]">{item.label}</p>
          {plannerData.errors.progress
            ? <p className="mt-2 text-xs font-bold text-[#a44e48]">Could not load</p>
            : <><p className="mt-1.5 text-[22px] font-black tracking-tight text-[#17132d]">{item.value}</p><p className="mt-0.5 text-[9px] text-[#8a8494]">{item.detail}</p></>}
        </article>)}
      </div>
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <div className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">Your next steps</p><h2 className="mt-1 text-[16px] font-extrabold">Upcoming tasks</h2></div><button type="button" onClick={() => setTaskDialog(true)} className="text-[10px] font-extrabold text-[#7259e8]">Add task</button></div>
        {data.errors.tasks ? <SectionError>Tasks could not be loaded. Check that the Stage 4 migration is applied, then refresh.</SectionError> : data.tasks.length ? <ul className="divide-y divide-[#f0edf4]">{data.tasks.slice(0, 5).map((task) => <li key={task.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]"><Check className="size-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold">{task.title}</p><p className="mt-1 text-[10px] text-[#85808d]">{task.courseId ? courseNames.get(task.courseId) ?? "Course" : "Personal task"} · {dateStatus(task.dueAt, data.timezone)}</p></div></li>)}</ul> : <EmptyState title="Nothing due yet" copy="Add a study task or deadline and it will appear here." action={<button type="button" onClick={() => setTaskDialog(true)} className="text-xs font-extrabold text-[#7259e8]">Create your first task</button>} />}
      </div>

      <div className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-xl bg-[#e6f7ef] text-[#2f946f]"><CalendarDays className="size-4" /></span><div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">On your calendar</p><h2 className="mt-1 text-[16px] font-extrabold">Next up</h2></div></div><button type="button" onClick={onOpenPlanner} className="text-[10px] font-extrabold text-[#7259e8]">View planner</button></div>
        {data.errors.events || plannerData.errors.groupSessions
          ? <SectionError>Some calendar items could not be loaded. Open the planner or refresh to try again.</SectionError>
          : calendarItems.length
            ? <ul className="divide-y divide-[#f0edf4]">{calendarItems.map((item) => <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[#e6f7ef] text-[#2f946f]"><Clock3 className="size-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold">{item.title}</p><p className="mt-1 text-[10px] text-[#85808d]">{displayDate(item.startsAt, data.timezone, true)} · {item.detail}</p></div></li>)}</ul>
            : <EmptyState title="Nothing scheduled yet" copy="Your study blocks, review time, and group sessions will appear here." />}
      </div>
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
      <div className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between"><div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">Your semester</p><h2 className="mt-1 text-[16px] font-extrabold">Active courses</h2></div><button type="button" onClick={onOpenCourses} className="text-[10px] font-extrabold text-[#7259e8]">View all</button></div>
        {data.errors.courses ? <SectionError>Your courses could not be loaded. Refresh to try again.</SectionError> : activeCourses.length ? <div className="space-y-2">{activeCourses.slice(0, 4).map((course) => <button type="button" key={course.id} onClick={() => onOpenCourse(course.id)} className="flex w-full items-center gap-3 rounded-xl border border-[#f0edf4] p-3 text-left transition hover:border-[#cfc5f3] hover:bg-[#fbfaff]"><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: course.color }} /><span className="min-w-0 flex-1"><span className="block min-w-0 truncate text-xs font-extrabold">{course.title}</span><span className="mt-0.5 block truncate text-[10px] text-[#85808d]">{course.code}{course.term ? ` · ${course.term}` : ""}</span></span><ArrowRight className="size-3.5 shrink-0 text-[#9993a0]" /></button>)}</div> : <EmptyState title="Your course list is empty" copy="Add your first course to keep its study work organized." action={<button type="button" onClick={onOpenCourses} className="text-xs font-extrabold text-[#7259e8]">Add your first course</button>} />}
      </div>

      <div className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between"><div><p className="text-[9px] font-black uppercase tracking-[.12em] text-[#9a94a3]">Pick up where you left off</p><h2 className="mt-1 text-[16px] font-extrabold">Recent lectures</h2></div><button type="button" onClick={onOpenLectures} className="text-[10px] font-extrabold text-[#7259e8]">View all</button></div>
        {data.errors.lectures ? <SectionError>Your recent lectures could not be loaded. Refresh to try again.</SectionError> : data.lectures.length ? <div className="space-y-2">{data.lectures.slice(0, 4).map((lecture) => <button key={lecture.id} type="button" onClick={() => (onOpenLecture ? onOpenLecture(lecture) : onOpenLectures())} className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-[#f0edf4] p-3 text-left transition hover:border-[#cfc5f3] hover:bg-[#fbfaff]"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]"><FileText className="size-4" /></span><span className="min-w-0 flex-1"><span className="block min-w-0 truncate text-xs font-extrabold">{lecture.title}</span><span className="mt-1 block truncate text-[10px] text-[#85808d]">{lecture.courseId ? courseNames.get(lecture.courseId) ?? "Course" : "Unassigned lecture"} · {lecture.status} · {displayDate(lecture.createdAt, data.timezone)}</span></span><ArrowRight className="size-3.5 shrink-0 text-[#9993a0]" /></button>)}</div> : <EmptyState title="No lectures yet" copy="Imported recordings and materials will appear here." action={<button type="button" onClick={onCapture} className="text-xs font-extrabold text-[#7259e8]">Upload your first lecture</button>} />}
      </div>
    </section>

    {taskDialog && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#17132d]/45 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="task-dialog-title" className="w-full max-w-[440px] rounded-[24px] bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">Stay on track</p><h2 id="task-dialog-title" className="mt-1 text-xl font-black">Add a study task</h2></div><button type="button" aria-label="Close" onClick={() => setTaskDialog(false)} className="grid size-8 place-items-center rounded-lg bg-[#f4f2f7]"><X className="size-4" /></button></div><form onSubmit={submitTask} className="mt-5 space-y-3"><label className="block text-xs font-bold">Task title<input name="title" required minLength={2} maxLength={160} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] px-3 text-sm outline-none focus:border-[#a99aed]" placeholder="e.g. Review lecture notes" /></label><label className="block text-xs font-bold">Course (optional)<select name="courseId" defaultValue="" className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] bg-white px-3 text-sm outline-none focus:border-[#a99aed]"><option value="">Personal task</option>{activeCourses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}</select></label><label className="block text-xs font-bold">Deadline (optional)<input name="dueAt" type="datetime-local" className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] px-3 text-sm outline-none focus:border-[#a99aed]" /></label><input type="hidden" name="timezone" value={data.timezone} />{message && <p role="status" className="text-xs font-semibold text-[#a44e48]">{message}</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setTaskDialog(false)} className="h-10 rounded-xl px-4 text-xs font-bold text-[#777180]">Cancel</button><button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white disabled:opacity-60">{pending && <LoaderCircle className="size-3.5 animate-spin" />}Add task</button></div></form></section></div>}
  </div>;
}

export function Stage6Courses({
  data,
  search,
  selectedCourseId,
  initialCourseTab,
  initialCourseTabNonce,
  videoStudioEnabled = false,
  onOpenCourse,
  onOpenLecture,
  onDeleteLecture,
  onCapture,
}: {
  data: Stage6DashboardData;
  search: string;
  selectedCourseId: string | null;
  initialCourseTab?: "lectures" | "recent" | "studio";
  initialCourseTabNonce?: number;
  videoStudioEnabled?: boolean;
  onOpenCourse: (id: string | null) => void;
  onOpenLecture: (lecture: Stage6Lecture) => void;
  onDeleteLecture?: (lecture: Stage6Lecture) => void;
  onCapture: (courseId?: string) => void;
}) {
  const router = useRouter();
  const [showArchived, setShowArchived] = useState(false);
  // Optimistic courses so add/edit stays visible even if refresh fails on mobile/PWA.
  const [localCourses, setLocalCourses] = useState<Stage6Course[] | null>(null);
  useEffect(() => {
    setLocalCourses(null);
  }, [data.courses]);
  const courses = localCourses ?? data.courses;
  const terms = useMemo(() => [...new Set(courses.map((course) => course.term).filter((term): term is string => Boolean(term)))].sort(), [courses]);
  const currentTerm = data.currentSemester && terms.includes(data.currentSemester) ? data.currentSemester : "all";
  const [selectedTerm, setSelectedTerm] = useState(currentTerm);
  const [editing, setEditing] = useState<Stage6Course | null | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const listedCourses = useMemo(() => courses
    .filter((course) => Boolean(course.archived) === showArchived)
    .filter((course) => selectedTerm === "all" || !course.term || course.term === selectedTerm)
    .filter((course) => `${course.code} ${course.title} ${course.term ?? ""}`.toLowerCase().includes(search.toLowerCase())), [courses, search, selectedTerm, showArchived]);
  const selectedCourse = courses.find((course) => course.id === selectedCourseId) ?? null;
  const courseLectures = useMemo(
    () => (selectedCourse ? data.lectures.filter((lecture) => lecture.courseId === selectedCourse.id) : []),
    [data.lectures, selectedCourse]
  );

  function runAction(action: () => Promise<Stage6ActionResult>, successCallback?: () => void) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.error ?? result.success ?? "Update completed.");
      if (!result.error) {
        successCallback?.();
        router.refresh();
      }
    });
  }

  function submitCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      try {
        const result = await saveCourse(formData);
        setMessage(result.error ?? result.success ?? "Update completed.");
        if (result.error) return;
        if (result.course) {
          setLocalCourses((previous) => {
            const base = previous ?? data.courses;
            if (base.some((item) => item.id === result.course!.id)) {
              return base.map((item) => (item.id === result.course!.id ? { ...item, ...result.course! } : item));
            }
            return [{ ...result.course!, archived: false }, ...base];
          });
        } else {
          // Edit path without course payload — merge from form
          const editId = String(formData.get("id") || "");
          if (editId) {
            setLocalCourses((previous) => {
              const base = previous ?? data.courses;
              return base.map((item) =>
                item.id === editId
                  ? {
                      ...item,
                      code: String(formData.get("code") || item.code).toUpperCase(),
                      title: String(formData.get("title") || item.title),
                      term: String(formData.get("term") || "") || null,
                      color: String(formData.get("color") || item.color),
                    }
                  : item,
              );
            });
          }
        }
        setEditing(undefined);
        try {
          router.refresh();
        } catch {
          /* keep optimistic list if soft refresh fails */
        }
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : "The course could not be saved. Try again.");
      }
    });
  }

  const selectedTab = selectedCourse ? (
    <CourseDetail
      key={selectedCourse.id}
      course={selectedCourse}
      lectures={courseLectures}
      lectureError={data.errors.lectures}
      timezone={data.timezone}
      videoStudioEnabled={videoStudioEnabled}
      initialTab={initialCourseTab}
      initialTabNonce={initialCourseTabNonce}
      onBack={() => onOpenCourse(null)}
      onCapture={() => onCapture(selectedCourse.id)}
      onOpenLecture={onOpenLecture}
      onDeleteLecture={onDeleteLecture}
    />
  ) : null;

  return <div className="fade-up">
    {selectedTab ? selectedTab : <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-[10px] font-black uppercase tracking-[.15em] text-[#7259e8]">Your semester</p><h1 className="mt-1 text-[25px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[29px]">{showArchived ? "Archived courses" : "My courses"}</h1><p className="mt-1.5 text-[12px] leading-5 text-[#7d7789]">Keep your lectures and study work organized by course.</p></div>
        <div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor="course-term-filter">Filter courses by term</label><select id="course-term-filter" value={selectedTerm} onChange={(event) => setSelectedTerm(event.target.value)} className="h-10 max-w-[180px] rounded-xl border border-[#e5e1eb] bg-white px-3 text-[10px] font-extrabold text-[#625b6d]"><option value="all">All terms</option>{terms.map((term) => <option key={term} value={term}>{term}</option>)}</select><button type="button" onClick={() => {setShowArchived((value) => !value); setSelectedTerm(showArchived ? currentTerm : "all"); setMessage("");}} className="h-10 rounded-xl border border-[#e5e1eb] bg-white px-3 text-[10px] font-extrabold text-[#625b6d]">{showArchived ? "View active courses" : "View archived"}</button>{!showArchived && <button type="button" onClick={() => setEditing(null)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#7259e8] px-4 text-[10px] font-extrabold text-white"><Plus className="size-4" /> Add course</button>}</div>
      </div>
      {message && <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-xs font-semibold ${message.includes("couldn’t") || message.includes("no longer") || message.includes("could not") ? "bg-[#fff1ef] text-[#a44e48]" : "bg-[#f1efff] text-[#5b47bd]"}`}>{message}</p>}
      <div className="mt-5">
        {data.errors.courses ? <SectionError>Courses could not be loaded. Check that the Stage 4 migration is applied, then refresh.</SectionError> : listedCourses.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{listedCourses.map((course) => <article key={course.id} className="min-w-0 overflow-hidden rounded-[22px] border border-[#e9e5ef] bg-white p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><span className="grid size-10 place-items-center rounded-2xl text-sm font-black" style={{ color: course.color || "#7259e8", backgroundColor: `${course.color || "#7259e8"}18` }}><BookOpen className="size-5" /></span><div className="flex items-center gap-1"><button type="button" aria-label={`Edit ${course.title}`} onClick={() => setEditing(course)} className="grid size-8 place-items-center rounded-lg text-[#85808d] hover:bg-[#f3f0ff] hover:text-[#7259e8]"><Pencil className="size-3.5" /></button><button type="button" aria-label={showArchived ? `Restore ${course.title}` : `Archive ${course.title}`} onClick={() => runAction(() => setCourseArchived(course.id, !showArchived))} className="grid size-8 place-items-center rounded-lg text-[#85808d] hover:bg-[#f3f0ff] hover:text-[#7259e8]"><Archive className="size-3.5" /></button><button type="button" aria-label={`Remove ${course.title}`} onClick={() => { if (window.confirm(`Remove ${course.code} from your course list? Its lectures will remain in your account.`)) runAction(() => removeCourse(course.id)); }} className="grid size-8 place-items-center rounded-lg text-[#85808d] hover:bg-[#fff1ef] hover:text-[#a44e48]"><Trash2 className="size-3.5" /></button></div></div><p className="mt-4 text-[10px] font-black uppercase tracking-[.1em] text-[#85808d]">{course.code}{course.term ? ` · ${course.term}` : ""}</p><h2 className="mt-1 truncate text-base font-extrabold">{course.title}</h2><button type="button" onClick={() => onOpenCourse(course.id)} className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-extrabold text-[#7259e8]">Open course <ArrowRight className="size-3.5" /></button></article>)}</div> : search ? <EmptyState title={`No courses match “${search}”`} copy="Try a different code, title, or term." /> : showArchived ? <EmptyState title="No archived courses" copy="Courses you archive will be listed here, ready to restore later." /> : <EmptyState title="Your course list is empty" copy="Add your first course to organize lectures, tasks, and study work." action={<button type="button" onClick={() => setEditing(null)} className="inline-flex items-center gap-2 rounded-xl bg-[#7259e8] px-4 py-2.5 text-xs font-extrabold text-white"><Plus className="size-4" /> Add your first course</button>} />}
      </div>
    </>}

    {editing !== undefined && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#17132d]/45 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="course-dialog-title" className="w-full max-w-[440px] rounded-[24px] bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">{editing ? "Course details" : "Build your course list"}</p><h2 id="course-dialog-title" className="mt-1 text-xl font-black">{editing ? "Edit course" : "Add a course"}</h2></div><button type="button" aria-label="Close" onClick={() => setEditing(undefined)} className="grid size-8 place-items-center rounded-lg bg-[#f4f2f7]"><X className="size-4" /></button></div><form onSubmit={submitCourse} className="mt-5 space-y-3"><input type="hidden" name="id" value={editing?.id ?? ""} /><label className="block text-xs font-bold">Course code<input name="code" required maxLength={30} defaultValue={editing?.code ?? ""} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] px-3 text-sm outline-none focus:border-[#a99aed]" placeholder="e.g. BIO 202" /></label><label className="block text-xs font-bold">Course title<input name="title" required minLength={2} maxLength={120} defaultValue={editing?.title ?? ""} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] px-3 text-sm outline-none focus:border-[#a99aed]" placeholder="e.g. Cell Biology" /></label><label className="block text-xs font-bold">Term or semester (optional)<input name="term" maxLength={80} defaultValue={editing?.term ?? ""} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] px-3 text-sm outline-none focus:border-[#a99aed]" placeholder="e.g. Fall 2026" /></label><label className="block text-xs font-bold">Course color<input name="color" type="color" defaultValue={editing?.color ?? "#7259e8"} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e1eb] bg-white px-2" /></label>{message && <p role="status" className="text-xs font-semibold text-[#a44e48]">{message}</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setEditing(undefined)} className="h-10 rounded-xl px-4 text-xs font-bold text-[#777180]">Cancel</button><button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white disabled:opacity-60">{pending && <LoaderCircle className="size-3.5 animate-spin" />}{editing ? "Save changes" : "Add course"}</button></div></form></section></div>}
  </div>;
}

type LectureDetail = Stage6Lecture & {
  sourceType: string;
  mimeType: string | null;
  transcript: string | null;
  processingError: string | null;
  updatedAt: string;
  mediaUrl?: string | null;
  note?: OrganizedNoteData | null;
};

export function formatNoteMarkdown(note: OrganizedNoteData, lectureTitle: string, courseName?: string) {
  let md = `# ${note.title || lectureTitle}\n\n`;
  if (courseName) md += `**Course**: ${courseName}\n\n`;
  md += `## Executive Summary\n${note.summary}\n\n`;

  const terms = note.content?.keyTerms ?? [];
  if (terms.length > 0) {
    md += `## Key Concepts & Vocabulary\n`;
    for (const t of terms) {
      md += `- **${t.term}**: ${t.definition}\n`;
    }
    md += `\n`;
  }

  const sections = note.content?.sections ?? [];
  if (sections.length > 0) {
    md += `## Lecture Breakdown\n`;
    for (const sec of sections) {
      md += `### ${sec.heading}\n${sec.body}\n\n`;
      if (sec.bullets && sec.bullets.length > 0) {
        for (const b of sec.bullets) md += `- ${b}\n`;
        md += `\n`;
      }
      if (sec.takeaways && sec.takeaways.length > 0) {
        md += `> **Key Takeaway**: ${sec.takeaways.join("; ")}\n\n`;
      }
    }
  }

  const takeaways = note.content?.takeaways ?? [];
  if (takeaways.length > 0) {
    md += `## High-Yield Exam Takeaways\n`;
    for (const t of takeaways) md += `- ${t}\n`;
    md += `\n`;
  }

  const questions = note.content?.studyQuestions ?? [];
  if (questions.length > 0) {
    md += `## Active Recall Questions\n`;
    for (let i = 0; i < questions.length; i++) {
      md += `**Q${i + 1}: ${questions[i].question}**\n`;
      if (questions[i].answer) md += `*Answer*: ${questions[i].answer}\n\n`;
    }
  }

  return md;
}

function ReadableNoteText({ text }: { text: string }) {
  const segments = text.split(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+\$)/g);

  return segments.map((segment, index) => {
    let formula: string | null = null;
    let displayMode = false;

    if (segment.startsWith("$$") && segment.endsWith("$$")) {
      formula = segment.slice(2, -2);
      displayMode = true;
    } else if (segment.startsWith("\\[") && segment.endsWith("\\]")) {
      formula = segment.slice(2, -2);
      displayMode = true;
    } else if (segment.startsWith("\\(") && segment.endsWith("\\)")) {
      formula = segment.slice(2, -2);
    } else if (segment.startsWith("$") && segment.endsWith("$")) {
      formula = segment.slice(1, -1);
    }

    if (formula === null) return segment;

    const looksLikeMath =
      /^[a-zA-Z]$/.test(formula.trim()) ||
      /[=+*/^_<>]|\\[a-zA-Z]+|[a-zA-Z]\d|\d[a-zA-Z]/.test(formula);
    if (!looksLikeMath) return segment;

    const html = katex.renderToString(formula, {
      displayMode,
      throwOnError: false,
      trust: false,
    });

    return (
      <span
        key={index}
        className={displayMode ? "block max-w-full overflow-x-auto py-1 text-center" : "inline-block max-w-full overflow-x-auto align-middle"}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  });
}

export function OrganizedNotesDisplay({ note, fullscreen = false }: { note: OrganizedNoteData; fullscreen?: boolean }) {
  const [revealedQuestions, setRevealedQuestions] = useState<Record<number, boolean>>({});
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});

  const terms = note.content?.keyTerms ?? [];
  const sections = note.content?.sections ?? [];
  const takeaways = note.content?.takeaways ?? [];
  const questions = note.content?.studyQuestions ?? [];
  const checklist = note.content?.actionChecklist ?? [];

  const fsBody = fullscreen ? "text-[15px] sm:text-base leading-relaxed" : "text-xs leading-relaxed";
  const fsSmall = fullscreen ? "text-sm sm:text-[15px] leading-relaxed" : "text-[11px] leading-relaxed";
  const fsHeading = fullscreen ? "text-sm sm:text-base" : "text-xs";

  return (
    <div className={`organized-notes-display ${fullscreen ? "mt-4 space-y-8" : "mt-4 space-y-6"}`}>
      {/* Executive Summary */}
      <div className={`rounded-2xl border border-[#e2daf8] bg-gradient-to-br from-[#faf8ff] via-[#f7f5ff] to-[#f2efff] ${fullscreen ? "p-6 sm:p-7" : "p-5"} shadow-sm`}>
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-[#7259e8] text-white">
            <Sparkles className="size-3.5" />
          </span>
          <h3 className={`${fsHeading} font-black uppercase tracking-wider text-[#7259e8]`}>Executive Summary</h3>
        </div>
        <p className={`mt-3 ${fsBody} text-[#352e46]`}><ReadableNoteText text={note.summary} /></p>
      </div>

      {/* Key Concepts / Vocabulary */}
      {terms.length > 0 && (
        <div>
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-lg bg-[#efe9fb] text-[#7259e8]">
              <BookOpen className="size-3.5" />
            </span>
            <h4 className={`${fsHeading} font-black uppercase tracking-wider text-[#17132d]`}>Key Concepts & Vocabulary</h4>
            <span className="rounded-full bg-[#f0edf7] px-2 py-0.5 text-[10px] font-bold text-[#767082]">{terms.length}</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {terms.map((item, idx) => (
              <div key={idx} className={`rounded-xl border border-[#eae5f2] bg-white ${fullscreen ? "p-4 sm:p-5" : "p-3.5"} transition hover:border-[#cfc3f5] hover:shadow-sm`}>
                <p className={`break-words ${fullscreen ? "text-sm sm:text-base" : "text-[11px]"} font-black text-[#7259e8]`}><ReadableNoteText text={item.term} /></p>
                <p className={`mt-1.5 break-words ${fsSmall} text-[#564e65]`}><ReadableNoteText text={item.definition} /></p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Structured Sections */}
      {sections.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-lg bg-[#efe9fb] text-[#7259e8]">
              <Layers3 className="size-3.5" />
            </span>
            <h4 className={`${fsHeading} font-black uppercase tracking-wider text-[#17132d]`}>Lecture Breakdown</h4>
          </div>
          {sections.map((section, idx) => (
            <div key={idx} className={`rounded-2xl border border-[#ebe7f2] bg-white ${fullscreen ? "p-6 sm:p-7" : "p-5"} shadow-sm`}>
              <h5 className={`${fullscreen ? "text-base sm:text-lg" : "text-[13px]"} font-black text-[#17132d]`}><ReadableNoteText text={section.heading} /></h5>
              <p className={`mt-2.5 ${fsBody} text-[#403950] whitespace-pre-line`}><ReadableNoteText text={section.body} /></p>
              {section.bullets && section.bullets.length > 0 && (
                <ul className="mt-3.5 space-y-2 border-l-2 border-[#7259e8]/30 pl-4">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bIdx} className={`${fsSmall} text-[#5a5367]`}>
                      • <ReadableNoteText text={bullet} />
                    </li>
                  ))}
                </ul>
              )}
              {section.takeaways && section.takeaways.length > 0 && (
                <div className={`mt-3.5 rounded-xl bg-[#f5f3fc] px-4 py-2.5 ${fullscreen ? "text-xs sm:text-sm" : "text-[10px]"} text-[#634cc7]`}>
                  <span className="font-extrabold uppercase tracking-wide">Key Insight: </span>
                  <ReadableNoteText text={section.takeaways.join("; ")} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* High-Yield Exam Takeaways */}
      {takeaways.length > 0 && (
        <div className={`rounded-2xl border border-[#cbe9d8] bg-[#f4fbf7] ${fullscreen ? "p-6 sm:p-7" : "p-5"}`}>
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-lg bg-[#d4f2e1] text-[#22774d]">
              <Check className="size-3.5" />
            </span>
            <h4 className={`${fsHeading} font-black uppercase tracking-wider text-[#1d6b43]`}>High-Yield Exam Takeaways</h4>
          </div>
          <ul className="mt-3 space-y-2.5">
            {takeaways.map((takeaway, idx) => (
              <li key={idx} className={`flex items-start gap-2.5 ${fsBody} text-[#2a5d40]`}>
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#2da365]" />
                <span><ReadableNoteText text={takeaway} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Active Recall Questions */}
      {questions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-lg bg-[#efe9fb] text-[#7259e8]">
              <Clock3 className="size-3.5" />
            </span>
            <h4 className={`${fsHeading} font-black uppercase tracking-wider text-[#17132d]`}>Active Recall Questions</h4>
            <span className={`${fullscreen ? "text-xs sm:text-sm" : "text-[10px]"} text-[#868093]`}>(Test yourself before reading the answer)</span>
          </div>
          <div className="space-y-3">
            {questions.map((q, idx) => {
              const isRevealed = Boolean(revealedQuestions[idx]);
              return (
                <div key={idx} className={`rounded-xl border border-[#ebe7f2] bg-white ${fullscreen ? "p-5" : "p-4"} shadow-sm`}>
                  <div className="flex items-start justify-between gap-3">
                    <p className={`${fsBody} font-bold text-[#17132d]`}>
                      <span className="font-black text-[#7259e8]">Q{idx + 1}. </span>
                      <ReadableNoteText text={q.question} />
                    </p>
                    {q.answer && (
                      <button
                        type="button"
                        onClick={() => setRevealedQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className={`shrink-0 rounded-lg bg-[#f4f1fa] px-3 py-1.5 ${fullscreen ? "text-xs" : "text-[9px]"} font-extrabold text-[#7259e8] hover:bg-[#eae4f7]`}
                      >
                        {isRevealed ? "Hide answer" : "Show answer"}
                      </button>
                    )}
                  </div>
                  {isRevealed && q.answer && (
                    <div className={`mt-3 rounded-lg border border-[#e5def7] bg-[#faf8ff] p-3.5 ${fsSmall} text-[#4e4560]`}>
                      <span className="font-black text-[#7259e8]">Answer: </span>
                      <ReadableNoteText text={q.answer} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Study Action Checklist */}
      {checklist.length > 0 && (
        <div className={`rounded-2xl border border-[#ebe7f2] bg-[#faf9fd] ${fullscreen ? "p-5 sm:p-6" : "p-4.5"}`}>
          <h4 className={`${fsHeading} font-black uppercase tracking-wider text-[#5f586d]`}>Next Revision Steps</h4>
          <div className="mt-3 space-y-2.5">
            {checklist.map((item, idx) => {
              const isDone = Boolean(checkedActions[idx]);
              return (
                <label key={idx} className={`flex cursor-pointer items-start gap-2.5 ${fsBody} text-[#40384f]`}>
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={() => setCheckedActions((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className="mt-1 size-4 accent-[#7259e8]"
                  />
                  <span className={isDone ? "line-through opacity-60" : ""}><ReadableNoteText text={item} /></span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function LectureStudio({
  lectures,
  courses,
  timezone,
  loadError,
  autoOpenLectureId,
  onAutoOpen,
  onUpload,
  onToast,
}: {
  lectures: Stage6Lecture[];
  courses: Stage6Course[];
  timezone: string;
  loadError: boolean;
  autoOpenLectureId: string | null;
  onAutoOpen: () => void;
  onUpload: () => void;
  onToast?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<LectureDetail | null>(null);
  const [studioTab, setStudioTab] = useState<"notes" | "transcript">("notes");
  const [transcriptDraft, setTranscriptDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [generatingNotes, setGeneratingNotes] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [fullScreenDoc, setFullScreenDoc] = useState(false);
  const [notesFullscreen, setNotesFullscreen] = useState(false);
  const [lectureList, setLectureList] = useState(lectures);
  useEffect(() => { setLectureList(lectures); }, [lectures]);
  const courseNames = useMemo(() => new Map(courses.map((course) => [course.id, `${course.code} · ${course.title}`])), [courses]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setFullScreenDoc(false); setNotesFullscreen(false); }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchLectureDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/lectures/${id}`);
    const body = await response.json() as { lecture?: LectureDetail; error?: string };
    if (!response.ok || !body.lecture) throw new Error(body.error || "Lecture could not be loaded.");
    return body.lecture;
  }, []);

  const openLecture = useCallback(async (id: string) => {
    if (selected?.id === id && !error && !busy) return;

    const preview = lectures.find((lecture) => lecture.id === id);
    // Optimistic selection so the right panel reacts immediately.
    if (preview) {
      setSelected({
        id: preview.id,
        title: preview.title,
        status: preview.status,
        createdAt: preview.createdAt,
        durationSeconds: preview.durationSeconds,
        courseId: preview.courseId,
        transcript: preview.transcript ?? null,
        note: preview.note ?? null,
        sourceType: preview.sourceType ?? "recording",
        mediaUrl: preview.mediaUrl ?? null,
        mimeType: null,
        processingError: null,
        updatedAt: preview.createdAt,
      } as LectureDetail);
      setTranscriptDraft(preview.transcript ?? "");
      setStudioTab(preview.note ? "notes" : "transcript");
      setDirty(false);
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const lecture = await fetchLectureDetail(id);
      setSelected(lecture);
      setTranscriptDraft(lecture.transcript ?? "");
      setStudioTab(lecture.note ? "notes" : "transcript");
      setDirty(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lecture could not be loaded.");
    } finally {
      setBusy(false);
    }
  }, [busy, error, fetchLectureDetail, lectures, selected?.id]);

  useEffect(() => {
    if (!autoOpenLectureId) return;
    onAutoOpen();
    void openLecture(autoOpenLectureId);
  }, [autoOpenLectureId, onAutoOpen, openLecture]);

  // Auto-open the most recent ready lecture once when the studio mounts with data.
  const didAutoOpenRef = useRef(false);
  useEffect(() => {
    if (didAutoOpenRef.current || selected || busy || autoOpenLectureId || !lectures.length) return;
    const firstReady = [...lectures]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .find((lecture) => lecture.status === "ready");
    if (firstReady) {
      didAutoOpenRef.current = true;
      void openLecture(firstReady.id);
    }
  }, [autoOpenLectureId, busy, lectures, openLecture, selected]);

  // Poll while any lecture (or the selected one) is processing so long transcriptions show live part progress.
  useEffect(() => {
    const hasProcessing =
      lectureList.some((l) => l.status === "processing") || selected?.status === "processing";
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      router.refresh();
      if (selected?.status === "processing" && selected.id) {
        void fetchLectureDetail(selected.id)
          .then((lecture) => {
            setSelected(lecture);
            if (lecture.status === "ready" && lecture.transcript) {
              setTranscriptDraft(lecture.transcript);
              setStudioTab(lecture.note ? "notes" : "transcript");
            }
          })
          .catch(() => undefined);
      }
    }, 8_000);
    return () => clearInterval(timer);
  }, [lectureList, selected?.id, selected?.status, router, fetchLectureDetail]);

  async function saveTranscript() {
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/lectures/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: transcriptDraft }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Transcript could not be saved.");
      setSelected({ ...selected, transcript: transcriptDraft });
      setDirty(false);
      setNotice("Transcript saved.");
      onToast?.("Transcript saved.", "success");
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Transcript could not be saved.";
      setError(message);
      onToast?.(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function generateNotes() {
    if (!selected) return;
    setGeneratingNotes(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/lectures/${selected.id}/notes`, {
        method: "POST",
      });
      const body = (await response.json()) as { note?: OrganizedNoteData; error?: string; message?: string };
      if (!response.ok || !body.note) throw new Error(body.error || "Could not generate organized notes.");
      setSelected({ ...selected, note: body.note });
      setStudioTab("notes");
      const successMessage = body.message || "Organized study notes generated successfully!";
      setNotice(successMessage);
      onToast?.(successMessage, "success");
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Note generation failed.";
      setError(message);
      onToast?.(message, "error");
    } finally {
      setGeneratingNotes(false);
    }
  }

  async function deleteGeneratedNote() {
    if (!selected?.note) return;
    if (!window.confirm(`Delete the generated notes for "${selected.title}"? The original lecture and transcript will remain.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/lectures/${selected.id}/notes`, { method: "DELETE" });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "The generated notes could not be deleted.");
      setSelected({ ...selected, note: null });
      setNotice("Generated notes deleted.");
      onToast?.("Generated notes deleted.", "success");
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The generated notes could not be deleted.";
      setError(message);
      onToast?.(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function retryLecture(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lectureId: id }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Lecture processing could not start.");
      await openLecture(id);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lecture processing could not start.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteLecture(lecture: Stage6Lecture) {
    if (!window.confirm(`Delete "${lecture.title}" and its transcript? This also deletes its derived notes and study materials.`)) return;
    setError("");
    setNotice("");
    const previous = lectureList;
    setLectureList((list) => list.filter((item) => item.id !== lecture.id));
    if (selected?.id === lecture.id) {
      setSelected(null);
      setTranscriptDraft("");
    }
    setNotice("Lecture deleted.");
    onToast?.("Lecture deleted.", "success");
    try {
      const response = await fetch(`/api/lectures/${lecture.id}`, { method: "DELETE" });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Lecture could not be deleted.");
      router.refresh();
    } catch (cause) {
      setLectureList(previous);
      const message = cause instanceof Error ? cause.message : "Lecture could not be deleted.";
      setError(message);
      onToast?.(message, "error");
    }
  }

  function copyTranscript() {
    if (!selected?.transcript) return;
    void navigator.clipboard.writeText(transcriptDraft).then(
      () => {
        setNotice("Transcript copied.");
        onToast?.("Transcript copied.", "success");
      },
      () => {
        setError("Clipboard access was unavailable. Select and copy the transcript manually.");
        onToast?.("Clipboard access was unavailable.", "error");
      },
    );
  }

  function downloadTranscript() {
    if (!selected) return;
    const blob = new Blob([transcriptDraft], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected.title.replace(/[^\w.-]+/g, "-").slice(0, 80) || "lecture"}-transcript.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function copyNoteMarkdownAction() {
    if (!selected?.note) return;
    const courseName = selected.courseId ? courseNames.get(selected.courseId) : undefined;
    const md = formatNoteMarkdown(selected.note, selected.title, courseName);
    void navigator.clipboard.writeText(md).then(
      () => {
        setNotice("Organized study notes copied as Markdown!");
        onToast?.("Notes copied as Markdown.", "success");
      },
      () => {
        setError("Clipboard access unavailable.");
        onToast?.("Clipboard access unavailable.", "error");
      }
    );
  }

  function exportNotePdfAction() {
    if (!selected?.note) return;
    const courseName = selected.courseId ? courseNames.get(selected.courseId) : undefined;
    try {
      exportNoteToPdf(selected.note, selected.title, courseName);
      setNotice("Organized study guide PDF downloaded!");
      onToast?.("Study guide PDF downloaded.", "success");
      onToast?.("Study guide PDF downloaded.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate PDF.");
    }
  }

  function downloadNoteMarkdownAction() {
    if (!selected?.note) return;
    const courseName = selected.courseId ? courseNames.get(selected.courseId) : undefined;
    const md = formatNoteMarkdown(selected.note, selected.title, courseName);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected.title.replace(/[^\w.-]+/g, "-").slice(0, 80) || "lecture"}-study-notes.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const sortedLectures = useMemo(() => [...lectureList].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [lectureList]);

  return <div className="fade-up">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-xs font-black uppercase tracking-[.15em] text-[#7259e8]">Lecture Studio</p><h1 className="mt-1 text-[27px] font-black tracking-[-1.1px] text-[#17132d] sm:text-[32px]">Your lecture library</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#7d7789]">Upload authorized audio or video recordings, or lecture documents (PDF, Word, PPT, text). Content is parsed and organized into comprehensive study notes with AI.</p></div>
      <button type="button" onClick={onUpload} className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#7259e8] px-4 text-xs font-extrabold text-white sm:self-auto"><Upload className="size-4" /> Add a lecture</button>
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[.72fr_1.28fr]">
      <section className="rounded-[24px] border border-[#e9e5ef] bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-base font-extrabold">Recent lectures</h2><span className="text-xs font-bold text-[#8a8494]">{sortedLectures.length}</span></div>
        {loadError ? <SectionError>Lecture history could not be loaded. Check the Stage 4 migration and refresh.</SectionError> : sortedLectures.length ? <ul className="space-y-2">{sortedLectures.map((lecture) => {
            const isActive = selected?.id === lecture.id;
            return (
              <li key={lecture.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => void openLecture(lecture.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      void openLecture(lecture.id);
                    }
                  }}
                  className={`flex min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-2xl border p-3 transition ${isActive ? "border-[#c8bcf2] bg-[#f8f6ff] shadow-sm" : "border-[#f0edf4] hover:border-[#d9d0f5] hover:bg-[#fbfaff]"}`}
                >
                  <div className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-extrabold">{lecture.title}</span>
                    <span className="mt-1 block truncate text-xs text-[#85808d]">{lecture.sourceType === "document" ? "Document" : lecture.sourceType === "video" ? "Video" : lecture.sourceType === "audio" ? "Audio" : "Recording"} · {lecture.courseId ? courseNames.get(lecture.courseId) ?? "Course" : "Unassigned"} · {displayDate(lecture.createdAt, timezone)}</span>
                    {lecture.note && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#f3f0ff] px-2 py-0.5 text-[10px] font-extrabold text-[#7259e8]">
                        <Sparkles className="size-3" /> Notes ready
                      </span>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${lecture.status === "ready" ? "bg-[#e5f7ed] text-[#2f946f]" : lecture.status === "failed" ? "bg-[#fff0ee] text-[#ae544d]" : "bg-[#fff4db] text-[#9b741f]"}`}>{lecture.status}</span>
                  {lecture.status !== "ready" && lecture.status !== "processing" && (
                    <button type="button" disabled={busy} aria-label={`Retry ${lecture.title}`} onClick={(event) => { event.stopPropagation(); void retryLecture(lecture.id); }} className="grid size-7 shrink-0 place-items-center rounded-lg text-[#7259e8] hover:bg-[#f1edff] disabled:opacity-50">
                      <RefreshCw className="size-3.5" />
                    </button>
                  )}
                  <button type="button" disabled={busy || lecture.status === "processing"} aria-label={`Delete ${lecture.title}`} onClick={(event) => { event.stopPropagation(); void deleteLecture(lecture); }} className="grid size-7 shrink-0 place-items-center rounded-lg text-[#85808d] hover:bg-[#fff1ef] hover:text-[#a44e48] disabled:opacity-50">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            );
          })}</ul> : <EmptyState title="No lectures yet" copy="Upload an authorized audio or video recording, or lecture document to create your first notes." action={<button type="button" onClick={onUpload} className="text-xs font-extrabold text-[#7259e8]">Upload a lecture</button>} />}
      </section>

      <section className="min-h-[420px] rounded-[24px] border border-[#e9e5ef] bg-white p-4 sm:p-6">
        {!selected ? (
          <div className="grid h-full min-h-[360px] place-items-center text-center">
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f0edff] text-[#7259e8]">
                {busy ? <LoaderCircle className="size-5 animate-spin" /> : <FileText className="size-5" />}
              </span>
              <h2 className="mt-4 text-sm font-extrabold">{busy ? "Opening lecture…" : "Transcript & notes workspace"}</h2>
              <p className="mt-1 max-w-sm text-xs leading-5 text-[#8a8494]">
                {busy
                  ? "Loading transcript and notes for the selected lecture."
                  : "Choose a completed lecture to view its generated notes and original source."}
              </p>
              {error && <p role="alert" className="mx-auto mt-4 max-w-sm rounded-xl bg-[#fff1ef] px-3 py-2.5 text-xs text-[#a44e48]">{error}</p>}
            </div>
          </div>
        ) : <>
          <div className="flex flex-col justify-between gap-3 border-b border-[#eeeaf2] pb-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[.12em] text-[#7259e8]">{selected.sourceType} · {selected.status}</p>
              <h2 className="mt-1 truncate text-lg sm:text-xl font-black">{selected.title}</h2>
              <p className="mt-1 text-xs text-[#85808d]">{displayDate(selected.createdAt, timezone, true)}{selected.courseId ? ` · ${courseNames.get(selected.courseId) ?? "Course"}` : ""}</p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-1.5">
              {selected.status === "ready" && selected.transcript && (
                <>
                  {selected.note ? (
                    <>
                      <button type="button" onClick={exportNotePdfAction} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#cfc4f6] bg-[#f5f2ff] px-2.5 text-[11px] font-extrabold text-[#7259e8] hover:bg-[#ece7ff] shadow-sm"><FileDown className="size-3.5" /> Export PDF</button>
                      <button type="button" onClick={copyNoteMarkdownAction} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] px-2.5 text-[11px] font-bold hover:bg-[#faf9fd]"><Clipboard className="size-3.5" /> Copy Notes</button>
                      <button type="button" onClick={downloadNoteMarkdownAction} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] px-2.5 text-[11px] font-bold hover:bg-[#faf9fd]"><Download className="size-3.5" /> Download .md</button>
                      <button type="button" disabled={busy} onClick={() => void deleteGeneratedNote()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#efdedc] px-2.5 text-[11px] font-bold text-[#a44e48] hover:bg-[#fff5f4] disabled:opacity-50"><Trash2 className="size-3.5" /> Delete Notes</button>
                      <button type="button" disabled={generatingNotes} onClick={() => void generateNotes()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] px-2.5 text-[11px] font-bold hover:bg-[#faf9fd] disabled:opacity-50">
                        {generatingNotes ? <LoaderCircle className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Regenerate Notes
                      </button>
                      <button type="button" onClick={() => setNotesFullscreen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e2eb] px-2.5 text-[11px] font-bold hover:bg-[#faf9fd]" title="Open notes full screen">
                        <Maximize2 className="size-3.5" /> Full Screen
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={generatingNotes} onClick={() => void generateNotes()} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7259e8] px-3 text-[11px] font-black text-white shadow-sm hover:bg-[#6045de] disabled:opacity-50">
                      {generatingNotes ? <LoaderCircle className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Generate AI Notes
                    </button>
                  )}
                </>
              )}
              {selected.status !== "ready" && <button type="button" disabled={busy} onClick={() => void retryLecture(selected.id)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#7259e8] px-2.5 text-[11px] font-extrabold text-white disabled:opacity-50"><RefreshCw className="size-3.5" /> Retry</button>}
            </div>
          </div>

          {/* Media Audio / Video Player or Document Card */}
          <div className="mt-4">
            {selected.sourceType === "video" ? (
              <div className="overflow-hidden rounded-2xl border border-[#e4ddfa] bg-black shadow-sm">
                <video
                  src={`/api/lectures/${selected.id}/media`}
                  controls
                  playsInline
                  className="max-h-[260px] w-full"
                />
              </div>
            ) : selected.sourceType === "document" ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#e4ddfa] bg-[#faf8ff] p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ede8ff] text-[#7259e8]">
                    <FileText className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1e1730]">Document Lecture Material</p>
                    <p className="text-xs text-[#7e778b]">View the original uploaded file alongside its generated notes</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setFullScreenDoc(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#cfc4f6] bg-[#f5f2ff] px-3 text-xs font-black text-[#7259e8] hover:bg-[#ece7ff] shadow-sm transition"
                  >
                    <Maximize2 className="size-3.5" /> Full Screen
                  </button>
                  {selected.mediaUrl && (
                    <a
                      href={selected.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      download
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#cfc4f6] bg-white px-2.5 text-xs font-bold text-[#7259e8] hover:bg-[#f5f2ff]"
                    >
                      <Download className="size-3.5" /> Download
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <AudioPlayer
                src={`/api/lectures/${selected.id}/media`}
                title={selected.title}
                variant="card"
                durationHintSeconds={selected.durationSeconds ?? undefined}
              />
            )}
          </div>

          {selected.status === "processing" && (
            <p className="mt-4 rounded-xl bg-[#fff5df] px-3 py-2.5 text-xs leading-5 text-[#8e6d25]">
              {selected.processingError && !selected.processingError.toLowerCase().includes("fail")
                ? selected.processingError
                : "Transcription is in progress for this lecture. Long recordings are processed in parts — this page will refresh automatically."}
            </p>
          )}
          {selected.status === "uploaded" && <p className="mt-4 rounded-xl bg-[#f2efff] px-3 py-2.5 text-xs text-[#5d4cb7]">Your upload is private and ready to process. Configure your server transcription key (GROQ_API_KEY) if processing is not set up yet.</p>}
          {selected.status === "failed" && <p className="mt-4 rounded-xl bg-[#fff1ef] px-3 py-2.5 text-xs leading-5 text-[#a44e48]">{selected.processingError || "This lecture could not be processed. Your private media is retained; retry when the provider is available."}</p>}

          {selected.status === "ready" && selected.transcript && (
            <div className="mt-5">
              {/* Studio Tabs Switcher */}
              <div className="flex flex-col gap-2 border-b border-[#ece8f4] pb-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setStudioTab("notes")}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-[11px] font-black transition sm:text-xs ${
                      studioTab === "notes" ? "bg-[#7259e8] text-white shadow-sm" : "text-[#767082] hover:bg-[#f6f4fa]"
                    }`}
                  >
                    <Sparkles className="size-3.5 shrink-0" />
                    <span>Generated Notes</span>
                    {selected.note && (
                      <span className="inline-flex shrink-0 items-center rounded-full bg-white/20 px-1.5 py-0.5 text-[8px] font-extrabold leading-none">
                        Ready
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTab("transcript")}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-[11px] font-black transition sm:text-xs ${
                      studioTab === "transcript" ? "bg-[#7259e8] text-white shadow-sm" : "text-[#767082] hover:bg-[#f6f4fa]"
                    }`}
                  >
                    <FileText className="size-3.5 shrink-0" />
                    <span>{selected.sourceType === "document" ? "Original File" : "Transcript"}</span>
                  </button>
                </div>
                {studioTab === "transcript" && selected.sourceType !== "document" && (
                  <div className="flex items-center gap-2">
                    <button type="button" disabled={!selected.transcript || busy} onClick={copyTranscript} className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e6e2eb] px-2 text-[9px] font-bold"><Clipboard className="size-3" /> Copy</button>
                    <button type="button" disabled={!selected.transcript || busy} onClick={downloadTranscript} className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e6e2eb] px-2 text-[9px] font-bold"><Download className="size-3" /> Download</button>
                  </div>
                )}
              </div>

              {/* Tab 1: Organized Notes */}
              {studioTab === "notes" && (
                <div>
                  {selected.note ? (
                    <OrganizedNotesDisplay note={selected.note} />
                  ) : (
                    <div className="mt-5 rounded-2xl border border-dashed border-[#d8d0ee] bg-[#faf8ff] p-8 text-center">
                      <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#eee7ff] text-[#7259e8]">
                        <Sparkles className="size-6" />
                      </div>
                      <h3 className="mt-3 text-base font-black text-[#17132d]">Organize this lecture into notes</h3>
                      <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#736c81]">
                        Turn this lecture into an executive summary, topic breakdown, key vocabulary glossary, and active-recall test questions.
                      </p>
                      <button
                        type="button"
                        disabled={generatingNotes}
                        onClick={() => void generateNotes()}
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7259e8] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#6045de] disabled:opacity-60"
                      >
                        {generatingNotes ? (
                          <>
                            <LoaderCircle className="size-4 animate-spin" /> Organizing lecture notes with AI…
                          </>
                        ) : (
                          <>
                            <Sparkles className="size-4" /> Generate Organized Notes with AI
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Raw Transcript / Document */}
              {studioTab === "transcript" && selected.sourceType === "document" && (
                <div className="mt-4 overflow-hidden rounded-2xl border border-[#e9e5ef] bg-[#fdfcff]">
                  <div className="flex items-center justify-between border-b border-[#ece8f4] bg-[#faf9fe] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#2a2440]">
                      <FileText className="size-4 text-[#7259e8]" />
                      <span>Original Document Preview</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFullScreenDoc(true)}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[#cfc4f6] bg-white px-2.5 text-xs font-bold text-[#7259e8] hover:bg-[#f5f2ff] shadow-sm transition"
                      >
                        <Maximize2 className="size-3" /> Full Screen
                      </button>
                      <a
                        href={selected.mediaUrl || `/api/lectures/${selected.id}/media`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e6e2eb] bg-white px-2 text-xs font-bold text-[#555064] hover:bg-[#fbfaff]"
                      >
                        New tab
                      </a>
                    </div>
                  </div>
                  {selected.mediaUrl ? (
                    <div className="h-[min(65vh,700px)] w-full overflow-hidden bg-white">
                      <PdfPageViewer src={`/api/lectures/${selected.id}/media?proxy=1`} title={selected.title} className="h-full" />
                    </div>
                  ) : (
                    <iframe title={`Original file: ${selected.title}`} src={`/api/lectures/${selected.id}/media`} className="h-[min(65vh,700px)] w-full bg-white" />
                  )}
                </div>
              )}
              {studioTab === "transcript" && selected.sourceType !== "document" && (
                <>
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-[11px] font-black uppercase tracking-[.12em] text-[#8a8494]">Original transcript · editable</p>
                    {dirty && <span className="text-[11px] font-bold text-[#a16b17]">Unsaved changes</span>}
                  </div>
                  <textarea
                    aria-label="Lecture transcript"
                    value={transcriptDraft}
                    onChange={(event) => {
                      setTranscriptDraft(event.target.value);
                      setDirty(true);
                    }}
                    maxLength={1_500_000}
                    className="mt-2 min-h-[310px] w-full resize-y rounded-2xl border border-[#e9e5ef] bg-[#fdfcff] p-4 text-xs leading-6 text-[#403b4b] outline-none focus:border-[#c9bdf1]"
                  />
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[#8a8494]">{transcriptDraft.length.toLocaleString()} / 500,000 characters</span>
                    <button
                      type="button"
                      disabled={!dirty || busy || !transcriptDraft.trim()}
                      onClick={() => void saveTranscript()}
                      className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#7259e8] px-3.5 text-xs font-extrabold text-white disabled:opacity-50"
                    >
                      {busy && <LoaderCircle className="size-3.5 animate-spin" />} Save transcript
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>}
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#fff1ef] px-3 py-2.5 text-xs text-[#a44e48]">{error}</p>}
        {notice && <p role="status" className="mt-3 rounded-xl bg-[#e8f7ef] px-3 py-2.5 text-xs text-[#2f946f]">{notice}</p>}
      </section>
    </div>
    <p className="mt-4 text-xs leading-5 text-[#8a8494]">Only upload materials you have permission to use. Files stay private to your account.</p>

    
      {notesFullscreen && selected?.note && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-white">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece8f4] bg-[#faf9fc] px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[.14em] text-[#7259e8]">Generated notes</p>
              <h2 className="truncate text-sm font-black text-[#17132d] sm:text-base">{selected.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => setNotesFullscreen(false)}
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e6e2eb] bg-white text-[#5f586d] hover:bg-[#f4f1fb]"
              aria-label="Close full screen notes"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8">
            <div className="mx-auto w-full max-w-5xl">
              <OrganizedNotesDisplay note={selected.note} fullscreen />
            </div>
          </div>
        </div>
      )}

      {/* Full Screen Document / PDF Modal */}
    {fullScreenDoc && selected && selected.sourceType === "document" && (
      <div className="fixed inset-0 z-[120] flex flex-col bg-[#12101e] p-0 sm:bg-[#12101e]/90 sm:p-4 sm:backdrop-blur-md animate-in fade-in">
        {/* Top Bar — stacks on mobile so title never collapses letter-by-letter */}
        <div className="shrink-0 border-b border-white/10 bg-[#1d192e] px-3 py-2.5 text-white sm:mb-2 sm:rounded-2xl sm:border sm:px-4 sm:py-3 sm:shadow-xl">
          <div className="flex items-center gap-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#7259e8] text-white sm:size-9 sm:rounded-xl">
              <FileText className="size-4 sm:size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[13px] font-black sm:text-base">{selected.title}</h3>
              <p className="truncate text-[10px] text-[#a9a2bc] sm:text-xs">Original document · Full screen</p>
            </div>
            <button
              type="button"
              onClick={() => setFullScreenDoc(false)}
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
              aria-label="Exit Full Screen"
              title="Exit Full Screen (Esc)"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <a
              href={`/api/lectures/${selected.id}/media`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 transition sm:flex-none"
            >
              Open in Tab
            </a>
            <a
              href={`/api/lectures/${selected.id}/media`}
              target="_blank"
              rel="noreferrer"
              download
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 transition sm:flex-none"
            >
              <Download className="size-3.5" /> Download
            </a>
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden bg-white sm:rounded-2xl sm:border sm:border-black/10 sm:shadow-2xl">
          <PdfPageViewer
            src={`/api/lectures/${selected.id}/media?proxy=1`}
            title={selected.title}
            className="h-full"
          />
        </div>
      </div>
    )}
  </div>;
}

function CourseDetail({
  course,
  lectures,
  lectureError,
  timezone,
  videoStudioEnabled = false,
  initialTab,
  initialTabNonce,
  onBack,
  onCapture,
  onOpenLecture,
  onDeleteLecture,
}: {
  course: Stage6Course;
  lectures: Stage6Lecture[];
  lectureError: boolean;
  timezone: string;
  videoStudioEnabled?: boolean;
  initialTab?: "lectures" | "recent" | "studio";
  initialTabNonce?: number;
  onBack: () => void;
  onCapture: () => void;
  onOpenLecture: (lecture: Stage6Lecture) => void;
  onDeleteLecture?: (lecture: Stage6Lecture) => void;
}) {
  const [tab, setTab] = useState<"lectures" | "recent" | "studio">(initialTab ?? "lectures");
  const [prevNonce, setPrevNonce] = useState(initialTabNonce);
  if (initialTabNonce !== prevNonce) {
    setPrevNonce(initialTabNonce);
    if (initialTab) setTab(initialTab);
  }
  const [studioInitialAction, setStudioInitialAction] = useState<"flashcards" | "quiz" | "video" | null>(null);
  const [recentGenerationId, setRecentGenerationId] = useState<string | null>(null);
  const [recentVideoId, setRecentVideoId] = useState<string | null>(null);
  const courseLectureIds = useMemo(() => lectures.map((l) => l.id), [lectures]);

  const tabs: Array<{ id: "lectures" | "recent" | "studio"; label: string }> = [
    { id: "lectures", label: "Lectures" },
    { id: "recent", label: "Generations" },
    { id: "studio", label: "Studio" },
  ];

  return (
    <div>
      <button type="button" onClick={onBack} className="mb-4 text-xs font-extrabold text-[#7259e8]">← All courses</button>
      <div className="rounded-[24px] border border-[#e9e5ef] bg-white p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <span
            className="grid size-12 shrink-0 place-items-center rounded-2xl"
            style={{ color: course.color || "#7259e8", backgroundColor: `${course.color || "#7259e8"}18` }}
          >
            <BookOpen className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[.12em] text-[#85808d]">
              {course.code}{course.term ? ` · ${course.term}` : ""}
            </p>
            <h1 className="mt-1 truncate text-2xl font-black tracking-[-.7px]">{course.title}</h1>
            <p className="mt-1 text-xs text-[#85808d]">Your personal course workspace</p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Course sections"
          className="course-pill-track mt-6 flex items-center justify-between gap-1 rounded-full p-1 overflow-x-auto [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (item.id === "studio") setStudioInitialAction(null);
                  setTab(item.id);
                }}
                className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-center text-[11px] font-extrabold transition sm:px-4 sm:text-xs ${
                  active ? "course-pill-active" : "course-pill-idle"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === "lectures" && (
          <div className="space-y-4 py-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#756f82]">{lectures.length} lecture{lectures.length === 1 ? "" : "s"} in {course.code}</p>
              <button
                type="button"
                onClick={onCapture}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#7259e8] px-3.5 text-[11px] font-extrabold text-white"
              >
                <Plus className="size-3.5" /> Add lecture
              </button>
            </div>
            {lectureError ? (
              <SectionError>Course lectures could not be loaded. Refresh to try again.</SectionError>
            ) : lectures.length ? (
              <ul className="divide-y divide-[#f0edf4]">
                {lectures.map((lecture) => (
                  <li key={lecture.id} className="flex items-center gap-2 py-2.5 first:pt-0">
                    <button
                      type="button"
                      onClick={() => onOpenLecture(lecture)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left hover:bg-[#fbfaff]"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3f0ff] text-[#7259e8]">
                        <FileText className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block min-w-0 truncate text-xs font-extrabold">{lecture.title}</span>
                        <span className="mt-1 block text-[10px] text-[#85808d]">
                          {lecture.status} · {displayDate(lecture.createdAt, timezone)}
                        </span>
                      </span>
                      <ArrowRight className="size-3.5 shrink-0 text-[#9993a0]" />
                    </button>
                    {onDeleteLecture && (
                      <button
                        type="button"
                        onClick={() => onDeleteLecture(lecture)}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-[#9e98a8] transition hover:bg-[#fee2e2] hover:text-[#dc2626]"
                        aria-label={`Delete ${lecture.title}`}
                        title="Delete lecture and notes"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No lectures in this course yet"
                copy="Add a lecture to build a course-specific study space."
                action={
                  <button type="button" onClick={onCapture} className="text-xs font-extrabold text-[#7259e8]">
                    Upload a lecture
                  </button>
                }
              />
            )}
          </div>
        )}

        {tab === "recent" && (
          <div className="py-5">
            <AiStudyLab
              courseId={course.id}
              courseLectureIds={courseLectureIds}
              displayMode="recent"
              initialGenerationId={recentGenerationId}
              initialVideoId={recentVideoId}
              videoStudioEnabled={videoStudioEnabled}
              onSwitchToStudio={() => setTab("studio")}
            />
          </div>
        )}

        {tab === "studio" && (
          <div className="py-5">
            <AiStudyLab
              courseId={course.id}
              courseLectureIds={courseLectureIds}
              displayMode="studio"
              initialAction={studioInitialAction}
              videoStudioEnabled={videoStudioEnabled}
              onGeneratedStudyMaterial={(generationId) => {
                setRecentGenerationId(generationId);
                setTab("recent");
              }}
              onVideoCreated={(videoId) => {
                setRecentVideoId(videoId);
                setTab("recent");
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
