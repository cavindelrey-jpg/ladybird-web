import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { SignInModal } from "../auth/SignInModal";
import { AppRoutes } from "../../router";
import type { AppUserProfile } from "../../types/models";
import { DEFAULT_INSTITUTION_ID } from "../../lib/schoolId";

const SCHOOL_ADMIN_PROFILE: AppUserProfile = {
  id: "lb-admin-1",
  email: "admin@ladybird.cm",
  name: "Ladybird Admin",
  role: "school_admin",
  school_role: "school_admin",
  institution_id: DEFAULT_INSTITUTION_ID,
  school_name: "Ladybird Group of Schools",
  class_level: "",
  status: "active",
  is_premium: true,
  entitlement_tier: "gold",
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
};

function renderAt(path: string, profile: AppUserProfile | null = null) {
  return render(
    <AuthProvider initialProfileOverride={profile}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <SignInModal />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("Ladybird Web ApplicationShell (RBAC 3-level architecture + Ladybird Blue & Grey identity)", () => {
  it("renders Ladybird distinctive homepage for guests without private school or admin navigation", () => {
    renderAt("/");

    expect(screen.queryByText("School & campus")).not.toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(screen.getByText("Ladybird Group of Schools")).toBeInTheDocument();
    expect(screen.getByText("My Marks & Term Grades")).toBeInTheDocument();
    expect(screen.getByText("Academic Library")).toBeInTheDocument();
    expect(screen.getByText("Campus Communication")).toBeInTheDocument();
    expect(screen.getByText("Your progress")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Classroom$/i })).not.toBeInTheDocument();
  });

  it("renders the School Connect hub with official Ladybird modules for School Admin", () => {
    renderAt("/school-connect", SCHOOL_ADMIN_PROFILE);

    expect(screen.getByText("School & campus")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Class Lists$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Exam Papers$/i })).toBeInTheDocument();
    expect(screen.getByText("Administration")).toBeInTheDocument();
    expect(screen.getByText("School Announcements")).toBeInTheDocument();
    expect(screen.getByText("Academic Calendar & Events")).toBeInTheDocument();
    expect(screen.getByText("Ladybird Campus Pulse")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Classroom$/i })).not.toBeInTheDocument();
  });

  it("renders public hierarchical Library Browse view for guests without Admin Library Manager link", () => {
    renderAt("/library");

    expect(
      screen.getByText(/Browsing public library resources/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("Admin Library Manager")).not.toBeInTheDocument();
    expect(screen.queryByText("Folder Tree")).not.toBeInTheDocument();
  });

  it("renders the 3-pane Administrative Library Manager at /admin/library for School Admin", () => {
    renderAt("/admin/library", SCHOOL_ADMIN_PROFILE);

    expect(screen.getByText("Folder Tree")).toBeInTheDocument();
    expect(screen.getAllByText("All Resources").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Resource Inspector")).toBeInTheDocument();
    expect(screen.queryByText("Your progress")).not.toBeInTheDocument();
  });

  it("renders Website Administration console and switches tabs for School Admin", () => {
    renderAt("/admin", SCHOOL_ADMIN_PROFILE);

    expect(screen.getByText("Ladybird Website Administration")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Voucher Desk/i }));
    expect(screen.getByText("Mint Access Vouchers")).toBeInTheDocument();
  });

  it("opens guided Create Account onboarding modal for guests and moves from Step 1 to Step 2", () => {
    renderAt("/");

    const createButtons = screen.getAllByRole("button", {
      name: /Create Account/i,
    });
    fireEvent.click(createButtons[0]);

    expect(screen.getByText(/Join Ladybird/i)).toBeInTheDocument();
    expect(
      screen.getByText(/I have a Ladybird Access Code/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Join Free \(No Code Yet\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Join Free \(No Code Yet\)/i));
    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Create Password/i)).toBeInTheDocument();
  });
});
