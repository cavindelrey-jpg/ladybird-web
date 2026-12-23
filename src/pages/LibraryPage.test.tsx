import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { LibraryPage } from "./LibraryPage";
import { PermanentDeleteModal } from "../components/library/PermanentDeleteModal";
import { FilePreviewModal } from "../components/library/FilePreviewModal";
import { runWithConcurrency } from "../api/libraryApi";
import type { AcademicContent } from "../types/models";

const dummyItem = (id: string): AcademicContent => ({
  id,
  title: `Paper ${id}`,
  description: "",
  thumbnail_url: null,
  file_url: "https://example.com/a.pdf",
  content_type: "pastPaper",
  subject: "Physics",
  level: "A-Level",
  exam_board: "GCE",
  year: 2025,
  folder_id: null,
  institution_id: null,
  uploaded_by: null,
  uploader_name: "Admin",
  file_size_bytes: 1024,
  upload_date: new Date().toISOString(),
  tags: [],
  views: 0,
  downloads: 0,
  solution_file_url: null,
  solution_title: null,
  solution_file_size_bytes: null,
});

function renderLibrary() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/library"]}>
        <LibraryPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("CFPMI Library & Protected Viewer", () => {
  it("shows zero placeholder static files when signed out", () => {
    renderLibrary();
    expect(screen.queryByText(/Industrial Mechanics/i)).not.toBeInTheDocument();
  });

  it("does NOT hijack keyboard shortcuts while typing inside the search input", () => {
    renderLibrary();
    const searchInput = screen.getByPlaceholderText(
      /Search title, subject, year/i,
    );
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "a", ctrlKey: true });
    expect(screen.queryByText(/Clear \(Esc\)/i)).not.toBeInTheDocument();
  });

  it("renders Protected Reader dialog with Download and without Open Tab buttons", () => {
    render(
      <AuthProvider>
        <FilePreviewModal item={dummyItem("1")} onClose={() => {}} />
      </AuthProvider>,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Protected Reader/i)).toBeInTheDocument();
    expect(screen.getByText(/^Download$/i)).toBeInTheDocument();
    expect(screen.queryByText(/Open Tab/i)).not.toBeInTheDocument();
  });

  it("allows clean 1-click confirmation for single item and DELETE safeguard for bulk deletion", () => {
    const onSingleConfirm = vi.fn();
    const { unmount } = render(
      <PermanentDeleteModal
        items={[dummyItem("1")]}
        busy={false}
        onCancel={() => {}}
        onConfirm={onSingleConfirm}
      />,
    );
    const singleBtn = screen.getByRole("button", {
      name: /Delete Permanently/i,
    });
    expect(singleBtn).toBeEnabled();
    fireEvent.click(singleBtn);
    expect(onSingleConfirm).toHaveBeenCalledTimes(1);
    unmount();

    const onBulkConfirm = vi.fn();
    render(
      <PermanentDeleteModal
        items={[dummyItem("1"), dummyItem("2")]}
        busy={false}
        onCancel={() => {}}
        onConfirm={onBulkConfirm}
      />,
    );

    const deleteBtn = screen.getByRole("button", {
      name: /Delete Permanently/i,
    });
    expect(deleteBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(deleteBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("DELETE"), {
      target: { value: "DELETE" },
    });
    expect(deleteBtn).toBeEnabled();

    fireEvent.click(deleteBtn);
    expect(onBulkConfirm).toHaveBeenCalledTimes(1);
  });

  it("runs concurrent upload worker pool with bounded concurrency and preserves order", async () => {
    let active = 0;
    let peak = 0;
    const input = [1, 2, 3, 4, 5, 6, 7, 8];

    const out = await runWithConcurrency(input, 3, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return n * 10;
    });

    expect(out).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThanOrEqual(2);
  });
});
