import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider, normalizeRole } from "../context/AuthContext";
import { AppRoutes } from "../router";
import {
  canAccessNavDestination,
  canRecordMarksForClassAndSubject,
  getAuthorizedClasses,
  hasPermission,
} from "./permissions";
import type { AppUserProfile, LinkedChild, UserRole } from "../types/models";
import { DEFAULT_INSTITUTION_ID } from "./schoolId";

// Stub school/admin API calls so UI security assertions run deterministically offline
vi.mock("../api/schoolApi", async () => {
  const actual = await vi.importActual<typeof import("../api/schoolApi")>(
    "../api/schoolApi",
  );
  return {
    ...actual,
    fetchSchoolInfo: vi.fn().mockResolvedValue(null),
    fetchSchoolClasses: vi.fn().mockResolvedValue([
      {
        id: "cls-5",
        school_id: "school-test-1",
        name: "Form 5",
        code: "F5",
        programme: "Science",
        academic_year: "2026",
        display_order: 1,
        storage: "school_classes",
      },
      {
        id: "cls-4",
        school_id: "school-test-1",
        name: "Form 4",
        code: "F4",
        programme: "Arts",
        academic_year: "2026",
        display_order: 2,
        storage: "school_classes",
      },
    ]),
    fetchSchoolStudents: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchSchoolMarks: vi.fn().mockResolvedValue({
      data: [
        {
          id: "mark-1",
          school_id: "school-test-1",
          student_id: "child-1",
          class_level: "Form 5",
          subject: "Mathematics",
          teacher_name: "Mr. Tabi",
          sequence: "t1s1",
          academic_year: "2026",
          score: 17,
          max_score: 20,
          graded_at: "2026-10-12T10:00:00Z",
        },
      ],
      error: null,
    }),
    fetchAttendanceRecords: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchHomeworkList: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchSchoolTimetable: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchFeeLedger: vi.fn().mockResolvedValue({ data: [], error: null }),
    fetchCalendarEvents: vi.fn().mockResolvedValue([]),
  };
});

function makeProfile(
  role: UserRole,
  overrides: Partial<AppUserProfile> = {},
): AppUserProfile {
  return {
    id: `user-${role}`,
    email: `${role}@school.cm`,
    name: `Test ${role}`,
    role,
    school_role: role,
    institution_id: DEFAULT_INSTITUTION_ID,
    school_name: "Test School",
    class_level: role === "student" ? "Form 5" : "",
    status: "active",
    is_premium: false,
    entitlement_tier: "free",
    photo_url: null,
    bio: "",
    xp_total: 0,
    xp_balance: 0,
    lifetime_xp: 0,
    streak_days: 0,
    week_activity_dates: [],
    teaching_assignments: [],
    class_master_of_class: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const LINKED_CHILDREN: LinkedChild[] = [
  {
    student_id: "child-1",
    student_name: "Amina Bello",
    class_level: "Form 5",
    institution_id: DEFAULT_INSTITUTION_ID,
    photo_url: null,
  },
  {
    student_id: "child-2",
    student_name: "Junior Bello",
    class_level: "Form 3",
    institution_id: DEFAULT_INSTITUTION_ID,
    photo_url: null,
  },
];

function renderAs(
  path: string,
  profile: AppUserProfile | null,
  linkedChildren: LinkedChild[] = [],
) {
  return render(
    <AuthProvider
      initialProfileOverride={profile}
      initialLinkedChildrenOverride={linkedChildren}
    >
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("RBAC Permission Matrix & Role Normalization", () => {
  it("normalizes guardian/parent explicitly without misclassifying as student", () => {
    expect(normalizeRole("parent")).toBe("parent");
    expect(normalizeRole("guardian")).toBe("parent");
    expect(normalizeRole("teacher")).toBe("lecturer");
    expect(normalizeRole("principal")).toBe("school_admin");
    expect(normalizeRole("super_admin")).toBe("super_admin");
  });

  it("enforces module and action permissions across every role", () => {
    expect(hasPermission("parent", "school_admin")).toBe(false);
    expect(hasPermission("parent", "record_marks")).toBe(false);
    expect(hasPermission("parent", "record_attendance")).toBe(false);
    expect(hasPermission("parent", "manage_fees")).toBe(false);
    expect(hasPermission("parent", "view_marks")).toBe(true);
    expect(hasPermission("parent", "access_parent_portal")).toBe(true);

    expect(hasPermission("student", "school_admin")).toBe(false);
    expect(hasPermission("student", "record_marks")).toBe(false);
    expect(hasPermission("student", "view_marks")).toBe(true);

    expect(hasPermission("lecturer", "record_marks")).toBe(true);
    expect(hasPermission("lecturer", "record_attendance")).toBe(true);
    expect(hasPermission("lecturer", "manage_fees")).toBe(false);
    expect(hasPermission("lecturer", "school_admin")).toBe(false);
    expect(hasPermission("lecturer", "manage_school_config")).toBe(false);

    expect(hasPermission("school_admin", "school_admin")).toBe(true);
    expect(hasPermission("school_admin", "manage_fees")).toBe(true);
    expect(hasPermission("school_admin", "platform_admin")).toBe(false);

    expect(hasPermission("super_admin", "platform_admin")).toBe(true);
    expect(hasPermission("super_admin", "school_admin")).toBe(true);
  });

  it("restricts teachers strictly to their assigned classes and subjects", () => {
    const teacher = makeProfile("lecturer", {
      teaching_assignments: [{ classLevel: "Form 5", subject: "Mathematics" }],
    });
    expect(getAuthorizedClasses(teacher)).toEqual(["Form 5"]);
    expect(
      canRecordMarksForClassAndSubject(teacher, "Form 5", "Mathematics"),
    ).toBe(true);
    expect(
      canRecordMarksForClassAndSubject(teacher, "Form 5", "Physics"),
    ).toBe(false);
    expect(
      canRecordMarksForClassAndSubject(teacher, "Form 4", "Mathematics"),
    ).toBe(false);
  });

  it("ensures Academia platform-only mode never exposes school management routes", () => {
    for (const r of [
      "guest",
      "student",
      "parent",
      "lecturer",
      "school_admin",
      "super_admin",
    ] as UserRole[]) {
      expect(canAccessNavDestination(r, "marks", true)).toBe(false);
      expect(canAccessNavDestination(r, "schoolConnect", true)).toBe(false);
      expect(canAccessNavDestination(r, "attendance", true)).toBe(false);
      expect(canAccessNavDestination(r, "fees", true)).toBe(false);
      expect(canAccessNavDestination(r, "myChild", true)).toBe(false);
    }
    expect(canAccessNavDestination("school_admin", "admin", true)).toBe(false);
    expect(canAccessNavDestination("super_admin", "admin", true)).toBe(true);
  });
});

describe("Role-by-Role UI Navigation & Route Guard Enforcement", () => {
  it("Scenario 1 & 2 (Parent): hides Administration completely, shows My Child portal, switches children read-only", async () => {
    renderAs("/my-child", makeProfile("parent"), LINKED_CHILDREN);

    // Parent must NEVER see School Administration or Admin Console anywhere
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Admin Console/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /School Management/i }),
    ).not.toBeInTheDocument();

    // Parent sees dedicated My Child / School Portal navigation
    expect(screen.getByText("My Child / School Portal")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^My Children$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^My Child's Marks$/i }),
    ).toBeInTheDocument();

    // Multi-child switcher works and stays strictly read-only
    expect(screen.getByText("Report Card — Amina Bello")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Junior Bello/i }));
    expect(screen.getByText("Report Card — Junior Bello")).toBeInTheDocument();
    expect(screen.queryByText(/Save All Marks/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upload Excel/i)).not.toBeInTheDocument();
  });

  it("Scenario 3 (Parent URL manipulation): blocks direct access to /admin and /school-connect", () => {
    const { unmount } = renderAs("/admin", makeProfile("parent"), LINKED_CHILDREN);
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    expect(screen.queryByText(/Mint Access Vouchers/i)).not.toBeInTheDocument();
    unmount();

    renderAs("/school-connect", makeProfile("parent"), LINKED_CHILDREN);
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    expect(
      screen.queryByText(/Register Student/i),
    ).not.toBeInTheDocument();
  });

  it("Scenario 4 (Student): shows read-only My Marks and blocks /admin and /school-connect", async () => {
    const { unmount } = renderAs("/marks", makeProfile("student"));
    expect(screen.getByText("My School")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /My Marks & Grades/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /My Report Card/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(screen.queryByText(/Save All Marks/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upload Excel/i)).not.toBeInTheDocument();
    unmount();

    renderAs("/admin", makeProfile("student"));
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
  });

  it("Scenario 5 & 6 (Teacher): sees Teaching & Classes & Marks Recording, blocked from /admin and /fees", () => {
    const teacher = makeProfile("lecturer", {
      teaching_assignments: [{ classLevel: "Form 5", subject: "Mathematics" }],
    });

    const { unmount } = renderAs("/marks", teacher);
    expect(screen.getByText("Teaching & Classes")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^Marks Recording$/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Fees & Ledger/i }),
    ).not.toBeInTheDocument();
    unmount();

    const { unmount: unmount2 } = renderAs("/admin", teacher);
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    unmount2();

    renderAs("/fees", teacher);
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
  });

  it("Scenario 7 & 8 (School Admin): accesses own School Admin console without platform Institutions tab", () => {
    renderAs("/admin", makeProfile("school_admin"));

    expect(screen.getByText("Administration")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Voucher Desk/i }),
    ).toBeInTheDocument();
    // School Admin must NOT see platform-wide Institutions tab
    expect(
      screen.queryByRole("button", { name: /^Institutions$/i }),
    ).not.toBeInTheDocument();
  });

  it("Scenario 9 (Super Admin): accesses Platform Admin including Institutions tab", () => {
    renderAs("/admin", makeProfile("super_admin"));

    expect(
      screen.getByRole("button", { name: /Institutions/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Voucher Desk/i }));
    expect(
      screen.getByRole("button", { name: /Academia Gold/i }),
    ).toBeInTheDocument();
  });

  it("Guest: sees zero School & campus or Administration sections and gets Sign In gate on /admin", () => {
    renderAs("/admin", null);

    expect(screen.queryByText("School & campus")).not.toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(screen.getByText("Sign In Required")).toBeInTheDocument();
  });
});
