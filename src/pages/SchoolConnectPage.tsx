import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon, type IconName } from "../components/icons/NavIcons";
import { StudentManagerPanel } from "../components/school/StudentManagerPanel";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { fetchAnnouncements } from "../api/adminApi";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchSchoolClasses,
  fetchSchoolInfo,
  fetchSchoolStudents,
  updateSchoolInfo,
  type SchoolCalendarEvent,
  type SchoolClassRecord,
  type SchoolInfo,
  type StudentRosterRecord,
} from "../api/schoolApi";
import type { AnnouncementRecord } from "../types/models";

const CORE_CARDS: Array<{
  title: string;
  subtitle: string;
  icon: IconName;
  fg: string;
  bg: string;
  path: string;
}> = [
  {
    title: "Marks",
    subtitle: "Grades, Reports & Excel",
    icon: "marks",
    fg: "var(--color-primary)",
    bg: "var(--color-primary-bg)",
    path: "/marks",
  },
  {
    title: "Homework",
    subtitle: "Tasks, Uploads & Excel",
    icon: "homework",
    fg: "var(--color-orange)",
    bg: "var(--color-orange-bg)",
    path: "/homework",
  },
  {
    title: "Timetable",
    subtitle: "Schedule & Excel Import",
    icon: "timetable",
    fg: "var(--color-green)",
    bg: "var(--color-green-bg)",
    path: "/timetable",
  },
];

const SCHOOL_TOOLS: Array<{
  title: string;
  subtitle: string;
  icon: IconName;
  fg: string;
  bg: string;
  path: string;
}> = [
  {
    title: "Daily Notices",
    subtitle: "Campus Announcements",
    icon: "announcements",
    fg: "var(--color-orange)",
    bg: "var(--color-orange-bg)",
    path: "/announcements",
  },
  {
    title: "Attendance",
    subtitle: "Daily Register & Excel",
    icon: "attendance",
    fg: "var(--color-green)",
    bg: "var(--color-green-bg)",
    path: "/attendance",
  },
  {
    title: "Fees & Ledger",
    subtitle: "Charges, Payments & Excel",
    icon: "fees",
    fg: "var(--color-primary)",
    bg: "var(--color-primary-bg)",
    path: "/fees",
  },
  {
    title: "Classroom",
    subtitle: "Live Slides & Sync",
    icon: "classroom",
    fg: "var(--color-purple)",
    bg: "var(--color-purple-bg)",
    path: "/classroom",
  },
];

export function SchoolConnectPage() {
  const {
    isAuthenticated,
    loading: authLoading,
    user,
    effectiveSchoolId,
    canTeach,
    canAccessAdmin,
    openSignInModal,
  } = useAuth();

  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRosterRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [events, setEvents] = useState<SchoolCalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  // Edit School Info modal
  const [editInfoOpen, setEditInfoOpen] = useState(false);
  const [infoName, setInfoName] = useState("");
  const [infoTagline, setInfoTagline] = useState("");
  const [infoEmail, setInfoEmail] = useState("");
  const [infoWeb, setInfoWeb] = useState("");
  const [infoCountry, setInfoCountry] = useState("Cameroon");

  // Add Calendar Event modal
  const [eventOpen, setEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evCategory, setEvCategory] =
    useState<SchoolCalendarEvent["category"]>("academic");
  const [evDate, setEvDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [evLocation, setEvLocation] = useState("");
  const [evDesc, setEvDesc] = useState("");

  const loadAll = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    const [info, cls, stuRes, annRes, evs] = await Promise.all([
      fetchSchoolInfo(effectiveSchoolId),
      fetchSchoolClasses(effectiveSchoolId),
      canTeach
        ? fetchSchoolStudents(effectiveSchoolId)
        : Promise.resolve({ data: [], error: null }),
      fetchAnnouncements(),
      fetchCalendarEvents(effectiveSchoolId),
    ]);
    setSchoolInfo(info);
    setClasses(cls);
    setStudents(stuRes.data);
    if (stuRes.error) {
      setToast({
        tone: "err",
        text: `Student roster load warning: ${stuRes.error}`,
      });
    }
    setAnnouncements(annRes.data.slice(0, 4));
    setEvents(evs);
    setLoading(false);
  }, [authLoading, effectiveSchoolId, canTeach]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, isAuthenticated]);

  const openEditInfo = () => {
    setInfoName(schoolInfo?.school_name || BRAND.appName);
    setInfoTagline(schoolInfo?.tagline || BRAND.tagline);
    setInfoEmail(schoolInfo?.contact_email || "");
    setInfoWeb(schoolInfo?.website_url || "");
    setInfoCountry(schoolInfo?.country || "Cameroon");
    setEditInfoOpen(true);
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await updateSchoolInfo(effectiveSchoolId, {
      school_name: infoName.trim(),
      tagline: infoTagline.trim(),
      contact_email: infoEmail.trim(),
      website_url: infoWeb.trim(),
      country: infoCountry.trim(),
    });
    if (error) {
      setToast({ tone: "err", text: error });
      return;
    }
    setEditInfoOpen(false);
    setToast({ tone: "ok", text: "School information updated in Supabase." });
    await loadAll();
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const { error } = await createCalendarEvent({
      schoolId: effectiveSchoolId,
      title: evTitle,
      category: evCategory,
      startDate: evDate,
      location: evLocation,
      description: evDesc,
      createdBy: user?.id ?? null,
    });
    if (error) {
      setToast({ tone: "err", text: error });
      return;
    }
    setEventOpen(false);
    setEvTitle("");
    setEvLocation("");
    setEvDesc("");
    setToast({ tone: "ok", text: "Calendar event published." });
    await loadAll();
  };

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-4 py-5 sm:px-7">
      {toast && (
        <div
          className="flex items-center justify-between rounded-[12px] border px-4 py-2.5 text-[12.5px] font-semibold"
          style={
            toast.tone === "ok"
              ? {
                  backgroundColor: "var(--color-green-bg)",
                  borderColor: "var(--color-green)",
                  color: "var(--color-green)",
                }
              : {
                  backgroundColor: "var(--color-red-bg)",
                  borderColor: "var(--color-red)",
                  color: "var(--color-red)",
                }
          }
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Real School Information Card */}
      <section className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-md)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
              <img
                src={schoolInfo?.logo_url || BRAND.logoPath}
                alt={schoolInfo?.school_name || BRAND.appName}
                className="h-16 w-16 scale-125 object-contain"
              />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[17px] font-semibold text-[var(--color-txt)]">
                  {schoolInfo?.school_name || BRAND.appName}
                </h2>
                <span className="rounded bg-[var(--color-primary-bg)] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[var(--color-primary)]">
                  Code: {schoolInfo?.school_code || BRAND.voucherPrefix}
                </span>
              </div>
              <div className="mt-0.5 text-[12.5px] text-[var(--color-txt-2)]">
                {schoolInfo?.tagline || BRAND.fullName}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[var(--color-txt-2)]">
                <span>Session: {BRAND.academicSession}</span>
                <span>Country: {schoolInfo?.country || "Cameroon"}</span>
                {schoolInfo?.contact_email && (
                  <span>Email: {schoolInfo.contact_email}</span>
                )}
                {schoolInfo?.website_url && (
                  <span>Web: {schoolInfo.website_url}</span>
                )}
                <span>
                  {classes.length} Class{classes.length === 1 ? "" : "es"}
                  {canTeach ? ` • ${students.length} Students` : ""}
                </span>
              </div>
            </div>
          </div>

          {canAccessAdmin && (
            <button
              type="button"
              onClick={openEditInfo}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt)]"
            >
              <AppIcon name="edit" size={14} />
              <span>Edit School Info</span>
            </button>
          )}
        </div>
      </section>

      {/* Core Academics 3-Card Row */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {CORE_CARDS.map((card) => (
          <Link
            key={card.title}
            to={card.path}
            className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3.5 no-underline shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/40"
          >
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ backgroundColor: card.bg, color: card.fg }}
            >
              <AppIcon name={card.icon} size={19} />
            </span>
            <div className="mt-2.5 text-[13.5px] font-bold text-[var(--color-txt)]">
              {card.title}
            </div>
            <div className="text-[11px] text-[var(--color-muted)]">
              {card.subtitle}
            </div>
          </Link>
        ))}
      </section>

      {/* Academic Tools 4-Card Row */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SCHOOL_TOOLS.map((tool) => (
          <Link
            key={tool.title}
            to={tool.path}
            className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-3.5 no-underline shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--color-primary)]/40"
          >
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: tool.bg, color: tool.fg }}
            >
              <AppIcon name={tool.icon} size={17} />
            </span>
            <div className="mt-2 text-[13px] font-bold text-[var(--color-txt)]">
              {tool.title}
            </div>
            <div className="text-[10.5px] text-[var(--color-muted)]">
              {tool.subtitle}
            </div>
          </Link>
        ))}
      </section>

      {/* Always-visible Student Records & Classes CRUD Workspace for Staff/Admins */}
      {canTeach && (
        <StudentManagerPanel
          schoolId={effectiveSchoolId}
          actorUserId={user?.id ?? null}
          canManageClasses={canAccessAdmin}
          classes={classes}
          students={students}
          loading={loading}
          onRefresh={loadAll}
          onNotify={(tone, text) => setToast({ tone, text })}
        />
      )}

      {/* Side-by-Side Live Announcements & Live School Calendar Events */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
              School Announcements
            </h3>
            <Link
              to="/announcements"
              className="text-[11.5px] font-bold text-[var(--color-primary)] no-underline"
            >
              Manage all
            </Link>
          </div>
          {loading ? (
            <p className="text-[12px] text-[var(--color-txt-2)]">
              Loading announcements…
            </p>
          ) : announcements.length === 0 ? (
            <p className="text-[12px] text-[var(--color-txt-2)]">
              No school announcements published yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl bg-[var(--color-surf-2)] p-3"
                >
                  <div className="text-[12.5px] font-bold text-[var(--color-txt)]">
                    {a.title}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11.5px] text-[var(--color-txt-2)]">
                    {a.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[14px] font-bold text-[var(--color-txt)]">
              Academic Calendar &amp; Events
            </h3>
            {canAccessAdmin && (
              <button
                type="button"
                onClick={() =>
                  isAuthenticated ? setEventOpen(true) : openSignInModal()
                }
                className="text-[11.5px] font-bold text-[var(--color-primary)] hover:underline"
              >
                + Add Event
              </button>
            )}
          </div>
          {loading ? (
            <p className="text-[12px] text-[var(--color-txt-2)]">
              Loading calendar…
            </p>
          ) : events.length === 0 ? (
            <p className="text-[12px] text-[var(--color-txt-2)]">
              No calendar events scheduled yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {events.slice(0, 5).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[var(--color-surf-2)] p-3"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="rounded-lg bg-[var(--color-gold-bg)] px-2 py-1 text-[10px] font-semibold text-[#92400E]">
                      {ev.start_date}
                    </span>
                    <div>
                      <div className="text-[12.5px] font-bold text-[var(--color-txt)]">
                        {ev.title}
                      </div>
                      <div className="text-[11px] text-[var(--color-txt-2)]">
                        {[ev.category, ev.location].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                  </div>
                  {canAccessAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        void deleteCalendarEvent(ev.id).then(() => loadAll())
                      }
                      className="text-[11px] font-bold text-[var(--color-red)]"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Edit School Info Modal */}
      {editInfoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setEditInfoOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveInfo(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Edit School Information
            </h3>
            <input
              required
              placeholder="School Name"
              value={infoName}
              onChange={(e) => setInfoName(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              placeholder="Tagline / Motto"
              value={infoTagline}
              onChange={(e) => setInfoTagline(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <input
              type="email"
              placeholder="Contact Email"
              value={infoEmail}
              onChange={(e) => setInfoEmail(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                placeholder="Website URL"
                value={infoWeb}
                onChange={(e) => setInfoWeb(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Country"
                value={infoCountry}
                onChange={(e) => setInfoCountry(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditInfoOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Save School Info
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Calendar Event Modal */}
      {eventOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setEventOpen(false)}
        >
          <form
            onSubmit={(e) => void handleAddEvent(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Add Academic Calendar Event
            </h3>
            <input
              required
              placeholder="Event Title *"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                required
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              />
              <select
                value={evCategory}
                onChange={(e) =>
                  setEvCategory(
                    e.target.value as SchoolCalendarEvent["category"],
                  )
                }
                className="rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
              >
                <option value="academic">Academic</option>
                <option value="exam">Exam</option>
                <option value="meeting">Meeting</option>
                <option value="sports">Sports</option>
                <option value="holiday">Holiday</option>
              </select>
            </div>
            <input
              placeholder="Location (e.g. Main Hall)"
              value={evLocation}
              onChange={(e) => setEvLocation(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <textarea
              rows={2}
              placeholder="Description (optional)"
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              className="w-full rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[12.5px] text-[var(--color-txt)] outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEventOpen(false)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold"
                style={{ backgroundColor: "var(--color-shell-accent)", color: "var(--color-shell-accent-ink)" }}
              >
                Save Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
