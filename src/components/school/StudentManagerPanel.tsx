import { useMemo, useRef, useState } from "react";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";
import {
  createSchoolClass,
  deleteSchoolClass,
  deleteSchoolStudent,
  updateSchoolStudent,
  upsertSchoolStudents,
  type SchoolClassRecord,
  type StudentInputRow,
  type StudentRosterRecord,
} from "../../api/schoolApi";
import {
  downloadExcelWorkbook,
  normalizeHeaderKey,
  parseSpreadsheetFile,
} from "../../lib/excelUtils";

interface StudentManagerPanelProps {
  schoolId: string;
  actorUserId: string | null;
  canManageClasses: boolean;
  canManageStudents?: boolean;
  classes: SchoolClassRecord[];
  students: StudentRosterRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (tone: "ok" | "err", text: string) => void;
}

const ROSTER_HEADERS = [
  "studentName",
  "classLevel",
  "matricule",
  "email",
  "parentContact",
  "gender",
];

function validateStudentDraft(draft: {
  student_name: string;
  class_level: string;
  email: string;
}): string | null {
  if (draft.student_name.trim().length < 2) {
    return "Student full name must be at least 2 characters.";
  }
  if (!draft.class_level.trim()) {
    return "Class level is required.";
  }
  if (
    draft.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())
  ) {
    return "Please enter a valid email address (or leave Email blank).";
  }
  return null;
}

export function StudentManagerPanel({
  schoolId,
  actorUserId,
  canManageClasses,
  canManageStudents = true,
  classes,
  students,
  loading,
  onRefresh,
  onNotify,
}: StudentManagerPanelProps) {
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");

  // Class quick-add state
  const [newClassName, setNewClassName] = useState("");
  const [newClassProg, setNewClassProg] = useState("");
  const [classBusy, setClassBusy] = useState(false);

  // Add / Edit Student modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] =
    useState<StudentRosterRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formClass, setFormClass] = useState("");
  const [formMatricule, setFormMatricule] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formParentContact, setFormParentContact] = useState("");
  const [formGender, setFormGender] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Excel import preview modal state
  const rosterFileRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<{
    filename: string;
    validRows: StudentInputRow[];
    errors: string[];
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const availableClassNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) if (c.name) set.add(c.name);
    for (const s of students) if (s.class_level) set.add(s.class_level);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [classes, students]);

  const filteredStudents = useMemo(() => {
    if (!classFilter) return [];
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== "All" && s.class_level !== classFilter) return false;
      if (!q) return true;
      return [
        s.student_name,
        s.class_level,
        s.matricule,
        s.email,
        s.parent_contact,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [students, classFilter, search]);

  const openAddModal = () => {
    setEditingStudent(null);
    setFormName("");
    setFormClass(
      classFilter && classFilter !== "All"
        ? classFilter
        : (availableClassNames[0] ?? ""),
    );
    setFormMatricule("");
    setFormEmail("");
    setFormParentContact("");
    setFormGender("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (stu: StudentRosterRecord) => {
    setEditingStudent(stu);
    setFormName(stu.student_name);
    setFormClass(stu.class_level);
    setFormMatricule(stu.matricule);
    setFormEmail(stu.email);
    setFormParentContact(stu.parent_contact);
    setFormGender(stu.gender);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateStudentDraft({
      student_name: formName,
      class_level: formClass,
      email: formEmail,
    });
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setFormBusy(true);
    setFormError(null);

    if (editingStudent) {
      const res = await updateSchoolStudent(editingStudent, {
        student_name: formName,
        class_level: formClass,
        email: formEmail,
        matricule: formMatricule,
        parent_contact: formParentContact,
        gender: formGender,
      });
      setFormBusy(false);
      if (res.error || !res.data) {
        setFormError(
          res.error ?? "Failed to update student record in database.",
        );
        return;
      }
      setFormOpen(false);
      await onRefresh();
      onNotify(
        "ok",
        `Saved changes for "${res.data.student_name}" (${res.data.class_level}) to database.`,
      );
      return;
    }

    const res = await upsertSchoolStudents(
      schoolId,
      [
        {
          student_name: formName,
          class_level: formClass,
          email: formEmail,
          matricule: formMatricule,
          parent_contact: formParentContact,
          gender: formGender,
        },
      ],
      actorUserId,
    );
    setFormBusy(false);
    if (res.error || res.count === 0) {
      setFormError(res.error ?? "Failed to register student in database.");
      return;
    }
    setFormOpen(false);
    await onRefresh();
    onNotify(
      "ok",
      `Registered "${formName.trim()}" in ${formClass.trim()} — permanently saved to database.`,
    );
  };

  const handleDeleteStudent = async (stu: StudentRosterRecord) => {
    setDeletingId(stu.id);
    const { error } = await deleteSchoolStudent(stu);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (error) {
      onNotify("err", error);
      return;
    }
    await onRefresh();
    onNotify("ok", `Deleted "${stu.student_name}" from the database.`);
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    setClassBusy(true);
    const res = await createSchoolClass({
      schoolId,
      name: newClassName,
      programme: newClassProg,
    });
    setClassBusy(false);
    if (res.error || !res.data) {
      onNotify("err", res.error ?? "Could not save class to database.");
      return;
    }
    setNewClassName("");
    setNewClassProg("");
    await onRefresh();
    onNotify("ok", `Class "${res.data.name}" permanently saved to database.`);
  };

  const handleDeleteClass = async (cls: SchoolClassRecord) => {
    const { error } = await deleteSchoolClass(cls);
    if (error) {
      onNotify("err", error);
      return;
    }
    await onRefresh();
    onNotify("ok", `Removed class "${cls.name}".`);
  };

  const handleDownloadFormat = () => {
    const sampleClass = availableClassNames[0] || "Form 5";
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Student_Roster_Format.xlsx`,
      "StudentRoster",
      ROSTER_HEADERS,
      [
        ["Brice Ngono", sampleClass, "CF-2026-001", "", "+237 670001122", "M"],
        [
          "Clarisse Tchakounte",
          sampleClass,
          "CF-2026-002",
          "",
          "+237 671112233",
          "F",
        ],
      ],
    );
    onNotify("ok", "Downloaded Student Roster Excel format (.xlsx).");
  };

  const handleExportCurrentRoster = () => {
    downloadExcelWorkbook(
      `${BRAND.voucherPrefix}_Student_Roster_Export.xlsx`,
      "StudentRoster",
      ROSTER_HEADERS,
      filteredStudents.map((s) => [
        s.student_name,
        s.class_level,
        s.matricule,
        s.email,
        s.parent_contact,
        s.gender,
      ]),
    );
    onNotify(
      "ok",
      `Exported ${filteredStudents.length} student(s) to Excel (.xlsx).`,
    );
  };

  const handleSelectExcelFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const table = await parseSpreadsheetFile(file);
      if (table.length < 2) {
        onNotify("err", "The uploaded file has no data rows.");
        return;
      }
      const header = table[0].map(normalizeHeaderKey);
      const col = (aliases: string[]) =>
        header.findIndex((h) => aliases.includes(h));
      const nameIdx = col(["studentname", "name", "fullname", "student"]);
      const clsIdx = col(["classlevel", "class", "form", "level"]);
      const matIdx = col(["matricule", "studentid", "id", "regno"]);
      const emailIdx = col(["email", "emailaddress"]);
      const cntIdx = col([
        "parentcontact",
        "phone",
        "contact",
        "guardiancontact",
      ]);
      const genIdx = col(["gender", "sex"]);

      if (nameIdx < 0 || clsIdx < 0) {
        onNotify(
          "err",
          'Missing required columns "studentName" and "classLevel". Download the Excel format first.',
        );
        return;
      }

      const validRows: StudentInputRow[] = [];
      const errors: string[] = [];
      for (let i = 1; i < table.length; i++) {
        const r = table[i];
        const student_name = (r[nameIdx] ?? "").trim();
        const class_level = (r[clsIdx] ?? "").trim();
        const email = emailIdx >= 0 ? (r[emailIdx] ?? "").trim() : "";
        const err = validateStudentDraft({ student_name, class_level, email });
        if (err) {
          errors.push(`Row ${i + 1}: ${err}`);
          continue;
        }
        validRows.push({
          student_name,
          class_level,
          email,
          matricule: matIdx >= 0 ? (r[matIdx] ?? "").trim() : "",
          parent_contact: cntIdx >= 0 ? (r[cntIdx] ?? "").trim() : "",
          gender: genIdx >= 0 ? (r[genIdx] ?? "").trim() : "",
        });
      }

      setImportPreview({ filename: file.name, validRows, errors });
    } catch (err) {
      onNotify(
        "err",
        err instanceof Error
          ? err.message
          : "Failed to parse the uploaded spreadsheet.",
      );
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    setImporting(true);
    const res = await upsertSchoolStudents(
      schoolId,
      importPreview.validRows,
      actorUserId,
    );
    setImporting(false);
    if (res.error || res.count === 0) {
      onNotify(
        "err",
        res.error ?? "Import failed: no records were saved to database.",
      );
      return;
    }
    setImportPreview(null);
    await onRefresh();
    onNotify(
      "ok",
      `Imported and permanently saved ${res.count} student${res.count === 1 ? "" : "s"} from Excel.`,
    );
  };

  return (
    <section className="space-y-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-[var(--shadow-md)]">
      {/* Header: Manual Entry + Excel Bulk Operations */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
            {canManageStudents
              ? "Student Records & Class Management"
              : "Assigned Class Roster"}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-txt-2)]">
            {canManageStudents
              ? "Register, edit, or remove individual students directly — or use Excel for bulk imports. All records persist permanently in Supabase."
              : "Read-only roster of students in your assigned classes. Contact a School Administrator to register or modify student records."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageStudents && (
            <>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[12px] font-bold shadow-xs"
                style={{
                  backgroundColor: "var(--color-shell-accent)",
                  color: "var(--color-shell-accent-ink)",
                }}
              >
                <AppIcon name="plus" size={15} />
                <span>Register Student</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadFormat}
                className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-txt)]"
              >
                Excel Format
              </button>
              <input
                ref={rosterFileRef}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={(e) => {
                  void handleSelectExcelFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => rosterFileRef.current?.click()}
                className="rounded-[10px] px-3 py-2 text-[11.5px] font-bold"
                style={{
                  backgroundColor: "var(--color-btn-primary)",
                  color: "var(--color-btn-primary-ink)",
                }}
              >
                Upload Excel / CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportCurrentRoster}
            className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[11.5px] font-bold text-[var(--color-txt)]"
          >
            Export (.xlsx)
          </button>
        </div>
      </div>

      {/* Classes Management Strip */}
      <div className="space-y-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-num text-[12px] font-medium text-[var(--color-txt-2)]">
            Classes ({classes.length})
          </span>
          {canManageClasses && (
            <form
              onSubmit={(e) => void handleAddClass(e)}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                required
                placeholder="Class name (e.g. Form 5)"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                className="w-44 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
              />
              <input
                placeholder="Trade / Programme (opt.)"
                value={newClassProg}
                onChange={(e) => setNewClassProg(e.target.value)}
                className="w-44 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1.5 text-[12px] text-[var(--color-txt)] outline-none"
              />
              <button
                type="submit"
                disabled={classBusy}
                className="rounded-[8px] bg-[var(--color-primary-bg)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--color-primary)] disabled:opacity-50"
              >
                {classBusy ? "Saving…" : "+ Add Class"}
              </button>
            </form>
          )}
        </div>

        {classes.length === 0 ? (
          <p className="text-[11.5px] text-[var(--color-txt-2)]">
            No classes added yet. Create a class above or type any class name
            when registering a student.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {classes.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-1 text-[11.5px] font-semibold text-[var(--color-txt)]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setClassFilter((prev) => (prev === c.name ? "All" : c.name))
                  }
                  className="hover:text-[var(--color-primary)]"
                >
                  {c.name}
                  {c.programme ? ` (${c.programme})` : ""}
                </button>
                {canManageClasses && c.storage !== "derived" && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteClass(c)}
                    className="ml-0.5 text-[var(--color-red)] hover:opacity-75"
                    title={`Delete ${c.name}`}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Class-First Selector */}
      <div className="space-y-3 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[12px] font-bold text-[var(--color-txt)]">
              Select a Class
            </div>
            <div className="text-[11px] text-[var(--color-txt-2)]">
              Choose a class or division to view and manage its students.
            </div>
          </div>
          {canManageStudents && (
            <button
              type="button"
              onClick={() =>
                setClassFilter((prev) => (prev === "All" ? "" : "All"))
              }
              className={`rounded-[9px] border px-3 py-1.5 text-[11.5px] font-bold transition ${
                classFilter === "All"
                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                  : "border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt-2)] hover:border-[var(--color-primary)]/40"
              }`}
            >
              All Classes ({students.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {availableClassNames.map((name) => {
            const count = students.filter((s) => s.class_level === name).length;
            const active = classFilter === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setClassFilter(name)}
                className={`rounded-[9px] border px-3 py-1.5 text-[12px] font-bold transition ${
                  active
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-xs"
                    : "border-[var(--color-border)] bg-[var(--color-surf)] text-[var(--color-txt)] hover:border-[var(--color-primary)]/50"
                }`}
              >
                {name}{" "}
                <span
                  className={
                    active ? "text-white/80" : "text-[var(--color-muted)]"
                  }
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {classFilter && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 focus-within:border-[var(--color-primary)]">
              <AppIcon
                name="search"
                size={15}
                className="text-[var(--color-muted)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search within ${classFilter === "All" ? "all classes" : classFilter} by name, matricule, email, or contact…`}
                className="w-full bg-transparent text-[12.5px] text-[var(--color-txt)] outline-none placeholder:text-[var(--color-muted)]"
              />
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf)] px-3 py-2 text-[12px] font-bold text-[var(--color-txt)] outline-none"
            >
              <option value="">Select Class…</option>
              {canManageStudents && (
                <option value="All">All Classes ({students.length})</option>
              )}
              {availableClassNames.map((name) => (
                <option key={name} value={name}>
                  {name} ({students.filter((s) => s.class_level === name).length})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Students Table */}
      {loading ? (
        <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-6 text-center text-[12.5px] text-[var(--color-txt-2)]">
          Loading student records from database…
        </div>
      ) : !classFilter ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf-2)] p-8 text-center">
          <div className="text-[13.5px] font-bold text-[var(--color-txt)]">
            Select a class above to view its students
          </div>
          <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
            Choose a class or division (for example Form 1A, Form 1B) to inspect
            its class roster, or add a new class division above.
          </p>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf-2)] p-8 text-center">
          <div className="text-[13.5px] font-bold text-[var(--color-txt)]">
            {students.length === 0
              ? "No students registered yet"
              : "No students match your search or class filter"}
          </div>
          <p className="mt-1 text-[12px] text-[var(--color-txt-2)]">
            Click &ldquo;Register Student&rdquo; to enter a single student
            manually, or upload an Excel file for a full class list.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[12px] border border-[var(--color-border)]">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead className="bg-[var(--color-surf-2)] text-[11px] font-bold text-[var(--color-txt-2)]">
              <tr>
                <th className="px-3.5 py-2.5">Student Name</th>
                <th className="px-3.5 py-2.5">Class</th>
                <th className="px-3.5 py-2.5">Matricule</th>
                <th className="px-3.5 py-2.5">Parent / Contact</th>
                <th className="px-3.5 py-2.5">Gender</th>
                {canManageStudents && (
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {filteredStudents.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--color-surf-2)]/60">
                  <td className="px-3.5 py-2.5">
                    <div className="font-bold text-[var(--color-txt)]">
                      {s.student_name}
                    </div>
                    {s.email && (
                      <div className="text-[11px] text-[var(--color-txt-2)]">
                        {s.email}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="rounded-md bg-[var(--color-primary-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                      {s.class_level || "Unassigned"}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-[var(--color-txt-2)]">
                    {s.matricule || "—"}
                  </td>
                  <td className="px-3.5 py-2.5 text-[12px] text-[var(--color-txt-2)]">
                    {s.parent_contact || "—"}
                  </td>
                  <td className="px-3.5 py-2.5 text-[12px] text-[var(--color-txt-2)]">
                    {s.gender || "—"}
                  </td>
                  {canManageStudents && (
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surf)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-txt)] hover:border-[var(--color-primary)]"
                        >
                          Edit
                        </button>
                        {s.source !== "user" &&
                          (confirmDeleteId === s.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === s.id}
                                onClick={() => void handleDeleteStudent(s)}
                                className="rounded-md bg-[var(--color-red)] px-2 py-1 text-[11px] font-bold text-white"
                              >
                                {deletingId === s.id ? "…" : "Confirm"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-[var(--color-border)] px-2 py-1 text-[11px] font-bold text-[var(--color-txt-2)]"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              className="rounded-md bg-[var(--color-red-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-red)]"
                            >
                              Delete
                            </button>
                          ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Register / Edit Student Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            editingStudent ? "Edit Student Record" : "Register Student"
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => !formBusy && setFormOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveStudent(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[500px] space-y-3.5 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-semibold text-[var(--color-txt)]">
                {editingStudent
                  ? "Edit Student Record"
                  : "Register New Student"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surf-2)]"
              >
                <AppIcon name="x" size={18} />
              </button>
            </div>

            {formError && (
              <div className="rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--color-red)]">
                {formError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Student Full Name *
              </label>
              <input
                required
                autoFocus
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Brice Ngono"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Class Level *
                </label>
                <input
                  required
                  list="student-modal-classes"
                  value={formClass}
                  onChange={(e) => setFormClass(e.target.value)}
                  placeholder="e.g. Form 5, Level 1"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                />
                <datalist id="student-modal-classes">
                  {availableClassNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Matricule / ID
                </label>
                <input
                  value={formMatricule}
                  onChange={(e) => setFormMatricule(e.target.value)}
                  placeholder="e.g. CF-2026-001"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Parent / Guardian Contact
                </label>
                <input
                  value={formParentContact}
                  onChange={(e) => setFormParentContact(e.target.value)}
                  placeholder="e.g. +237 670 000 000"
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                  Gender
                </label>
                <select
                  value={formGender}
                  onChange={(e) => setFormGender(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
                >
                  <option value="">Not specified</option>
                  <option value="M">Male (M)</option>
                  <option value="F">Female (F)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[var(--color-txt-2)]">
                Student Email (optional)
              </label>
              <input
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-3 py-2 text-[13px] text-[var(--color-txt)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={formBusy}
                onClick={() => setFormOpen(false)}
                className="rounded-[10px] border border-[var(--color-border)] px-4 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formBusy}
                className="rounded-[10px] px-4 py-2 text-[12px] font-bold disabled:opacity-50"
                style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
              >
                {formBusy
                  ? "Saving…"
                  : editingStudent
                    ? "Save Changes"
                    : "Register Student"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Excel Bulk Import Validation Preview Modal */}
      {importPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => !importing && setImportPreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] space-y-3 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] p-5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--color-txt)]">
              Confirm Excel Import — {importPreview.filename}
            </h3>
            <div className="flex flex-wrap gap-2 text-[12px] font-bold">
              <span className="rounded-full bg-[var(--color-green-bg)] px-3 py-1 text-[var(--color-green)]">
                {importPreview.validRows.length} valid row(s) ready to save
              </span>
              {importPreview.errors.length > 0 && (
                <span className="rounded-full bg-[var(--color-red-bg)] px-3 py-1 text-[var(--color-red)]">
                  {importPreview.errors.length} skipped row(s)
                </span>
              )}
            </div>

            {importPreview.errors.length > 0 && (
              <div className="max-h-[120px] space-y-1 overflow-y-auto rounded-[10px] border border-[var(--color-red)]/30 bg-[var(--color-red-bg)] p-3 text-[11.5px] text-[var(--color-red)]">
                {importPreview.errors.slice(0, 10).map((err, idx) => (
                  <div key={idx}>{err}</div>
                ))}
              </div>
            )}

            <div className="max-h-[180px] overflow-y-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-2.5 text-[12px]">
              {importPreview.validRows.slice(0, 20).map((r, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between border-b border-[var(--color-border)]/60 py-1.5 last:border-b-0"
                >
                  <span className="font-semibold text-[var(--color-txt)]">
                    {r.student_name}
                  </span>
                  <span className="text-[11px] text-[var(--color-txt-2)]">
                    {r.class_level}
                    {r.matricule ? ` • ${r.matricule}` : ""}
                  </span>
                </div>
              ))}
              {importPreview.validRows.length > 20 && (
                <div className="pt-1.5 text-[11px] font-bold text-[var(--color-muted)]">
                  + {importPreview.validRows.length - 20} more row(s)
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="rounded-[9px] border border-[var(--color-border)] px-3.5 py-2 text-[12px] font-bold text-[var(--color-txt-2)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || importPreview.validRows.length === 0}
                onClick={() => void handleConfirmExcelImport()}
                className="rounded-[9px] px-4 py-2 text-[12px] font-bold disabled:opacity-45"
                style={{
              backgroundColor: "var(--color-shell-accent)",
              color: "var(--color-shell-accent-ink)",
            }}
              >
                {importing
                  ? "Saving to Database…"
                  : `Import ${importPreview.validRows.length} Student(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
