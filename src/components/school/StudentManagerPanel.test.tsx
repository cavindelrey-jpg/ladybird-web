import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { StudentManagerPanel } from "./StudentManagerPanel";
import type {
  SchoolClassRecord,
  StudentRosterRecord,
} from "../../api/schoolApi";

const mockUpsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockCreateClass = vi.fn();
const mockDeleteClass = vi.fn();

vi.mock("../../api/schoolApi", async () => {
  const actual = await vi.importActual<typeof import("../../api/schoolApi")>(
    "../../api/schoolApi",
  );
  return {
    ...actual,
    createSchoolClass: (...args: unknown[]) => mockCreateClass(...args),
    deleteSchoolClass: (...args: unknown[]) => mockDeleteClass(...args),
    upsertSchoolStudents: (...args: unknown[]) => mockUpsert(...args),
    updateSchoolStudent: (...args: unknown[]) => mockUpdate(...args),
    deleteSchoolStudent: (...args: unknown[]) => mockDelete(...args),
  };
});

const sampleStudents: StudentRosterRecord[] = [
  {
    id: "stu-1",
    school_id: "school-1",
    student_name: "Claire Mballa",
    class_level: "Form 5 Science",
    matricule: "CF-2026-014",
    parent_contact: "+237 677 00 11 22",
    gender: "F",
    email: "claire@cfpmi.edu",
    status: "unassigned",
    source: "account",
  },
];

const sampleClasses: SchoolClassRecord[] = [
  {
    id: "cls-1",
    school_id: "school-1",
    name: "Form 5 Science",
    code: "",
    programme: "Science",
    academic_year: "2026",
    display_order: 0,
    storage: "school_subjects",
  },
];

describe("StudentManagerPanel (Manual Entry + Inline Edit + Excel Bulk)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpsert.mockResolvedValue({ data: [], count: 1, error: null });
    mockUpdate.mockResolvedValue({
      data: { ...sampleStudents[0], student_name: "Claire Mballa-Ngo" },
      error: null,
    });
    mockDelete.mockResolvedValue({ error: null });
    mockCreateClass.mockResolvedValue({
      data: {
        id: "cls-2",
        school_id: "school-1",
        name: "Upper Sixth",
        code: "",
        programme: "",
        academic_year: "2026",
        display_order: 0,
        storage: "school_subjects",
      },
      error: null,
    });
    mockDeleteClass.mockResolvedValue({ error: null });
  });

  it("allows manually registering a single student with validation and shows saved confirmation", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onNotify = vi.fn();
    render(
      <StudentManagerPanel
        schoolId="school-1"
        actorUserId="admin-1"
        canManageClasses
        classes={sampleClasses}
        students={sampleStudents}
        loading={false}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />,
    );

    // Open manual registration modal
    fireEvent.click(screen.getByRole("button", { name: /Register Student/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    // Try submitting with a 1-char name -> validation error
    fireEvent.change(
      within(dialog).getByPlaceholderText(/e\.g\. Brice Ngono/i),
      {
        target: { value: "A" },
      },
    );
    fireEvent.change(
      within(dialog).getByPlaceholderText(/e\.g\. Form 5, Level 1/i),
      {
        target: { value: "Form 5 Science" },
      },
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Register Student/i }),
    );
    expect(
      await screen.findByText(/at least 2 characters/i),
    ).toBeInTheDocument();
    expect(mockUpsert).not.toHaveBeenCalled();

    // Fill valid student form
    fireEvent.change(
      within(dialog).getByPlaceholderText(/e\.g\. Brice Ngono/i),
      {
        target: { value: "Samuel Eto" },
      },
    );
    fireEvent.change(
      within(dialog).getByPlaceholderText(/e\.g\. CF-2026-001/i),
      {
        target: { value: "CF-2026-099" },
      },
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Register Student/i }),
    );

    await waitFor(() => {
      expect(mockUpsert).toHaveBeenCalledWith(
        "school-1",
        [
          expect.objectContaining({
            student_name: "Samuel Eto",
            class_level: "Form 5 Science",
            matricule: "CF-2026-099",
          }),
        ],
        "admin-1",
      );
    });
    expect(onRefresh).toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith(
      "ok",
      expect.stringMatching(/saved/i),
    );
  });

  it("supports inline editing of an existing student without re-uploading Excel", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onNotify = vi.fn();
    render(
      <StudentManagerPanel
        schoolId="school-1"
        actorUserId="admin-1"
        canManageClasses
        classes={sampleClasses}
        students={sampleStudents}
        loading={false}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Form 5 Science \(1\)$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Edit$/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    const nameInput = within(dialog).getByDisplayValue("Claire Mballa");
    fireEvent.change(nameInput, { target: { value: "Claire Mballa-Ngo" } });

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Save Changes/i }),
    );

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        sampleStudents[0],
        expect.objectContaining({
          student_name: "Claire Mballa-Ngo",
          class_level: "Form 5 Science",
        }),
      );
    });
    expect(onRefresh).toHaveBeenCalled();
  });

  it("keeps Excel bulk import & template download controls available alongside manual entry", () => {
    render(
      <StudentManagerPanel
        schoolId="school-1"
        actorUserId="admin-1"
        canManageClasses
        classes={sampleClasses}
        students={sampleStudents}
        loading={false}
        onRefresh={async () => {}}
        onNotify={() => {}}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Register Student/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Excel Format/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Upload Excel \/ CSV/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Export \(\.xlsx\)/i }),
    ).toBeInTheDocument();
  });
});
