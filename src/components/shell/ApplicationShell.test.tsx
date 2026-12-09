import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { AppRoutes } from "../../router";

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("Ladybird Web ApplicationShell (CFPMI 3-level architecture + Ladybird Blue & Grey identity)", () => {
  it("renders the 3-level sidebar architecture and Ladybird distinctive homepage", () => {
    renderAt("/");

    expect(screen.getByText("School & campus")).toBeInTheDocument();
    expect(screen.getByText("Administration")).toBeInTheDocument();
    expect(screen.getByText("Ladybird Group of Schools")).toBeInTheDocument();
    expect(screen.getByText("My Marks & Term Grades")).toBeInTheDocument();
    expect(screen.getByText("Academic Library")).toBeInTheDocument();
    expect(screen.getByText("Campus Communication")).toBeInTheDocument();
    expect(screen.getByText("Your progress")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Classroom$/i })).not.toBeInTheDocument();
  });

  it("renders the School Connect hub with official Ladybird modules", () => {
    renderAt("/school-connect");

    expect(screen.getByText("School Announcements")).toBeInTheDocument();
    expect(screen.getByText("Academic Calendar & Events")).toBeInTheDocument();
    expect(screen.getByText("Ladybird Campus Pulse")).toBeInTheDocument();
  });

  it("renders the 3-pane Library Management workspace", () => {
    renderAt("/library");

    expect(screen.getByText("Folder Tree")).toBeInTheDocument();
    expect(screen.getByText("All Resources")).toBeInTheDocument();
    expect(screen.getByText("Resource Inspector")).toBeInTheDocument();
    expect(screen.queryByText("Your progress")).not.toBeInTheDocument();
  });

  it("renders Website Administration console and switches tabs", () => {
    renderAt("/admin");

    expect(screen.getByText("Ladybird Website Administration")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Voucher Desk/i }));
    expect(screen.getByText("Mint Access Vouchers")).toBeInTheDocument();
  });
});
