import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { ArticleReaderPage } from "./ArticleReaderPage";
import type { MagazineArticle } from "../api/communityApi";

const { sampleArticle } = vi.hoisted(() => ({
  sampleArticle: {
    id: "art-42",
    author_id: "author-1",
    author_name: "Dr. Emmanuel Ndi",
    author_photo_url: null,
    title: "Mastering Technical Drawing for GCE Advanced Level",
    description:
      "A practical, step-by-step publication guide for orthographic projection and isometric sketching.",
    body_text: "Introduction paragraph about technical drawing.",
    body_delta: [
      { insert: "Why Orthographic Projection Matters" },
      { insert: "\n", attributes: { header: 2 } },
      { insert: "Every engineering blueprint starts with clear " },
      { insert: "first-angle projections", attributes: { bold: true } },
      { insert: " and disciplined line weights.\n" },
      { insert: "Precision on paper builds precision in the workshop." },
      { insert: "\n", attributes: { blockquote: true } },
      { insert: "Keep pencils sharpened to a fine chisel edge" },
      { insert: "\n", attributes: { list: "bullet" } },
      { insert: "Verify hidden detail dashes before inking" },
      { insert: "\n", attributes: { list: "bullet" } },
      {
        insert: { image: "https://example.com/projection-diagram.png" },
        attributes: { alt: "Orthographic view example" },
      },
      { insert: "\n" },
    ],
    category: "Engineering",
    tags: ["GCE", "Technical Drawing"],
    thumbnail_url: "https://example.com/cover-hero.jpg",
    featured: true,
    read_count: 14,
    comment_count: 0,
    like_count: 7,
    created_at: "2026-11-15T10:00:00.000Z",
    updated_at: "2026-11-15T10:00:00.000Z",
  } satisfies MagazineArticle,
}));

vi.mock("../api/communityApi", async () => {
  const actual = await vi.importActual<typeof import("../api/communityApi")>(
    "../api/communityApi",
  );
  return {
    ...actual,
    fetchMagazineArticleById: vi.fn().mockResolvedValue({
      article: sampleArticle,
      liked: false,
      bookmarked: false,
      error: null,
    }),
    fetchArticleComments: vi.fn().mockResolvedValue([]),
    fetchMagazineArticles: vi.fn().mockResolvedValue({
      data: [sampleArticle],
      error: null,
    }),
    recordArticleRead: vi.fn().mockResolvedValue(undefined),
  };
});

describe("ArticleReaderPage (Dedicated Full-Page Reading Experience)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a dedicated full-page web article (NOT a modal) with rich typography, images, and back navigation", async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/magazine/art-42"]}>
          <Routes>
            <Route
              path="/magazine/:articleId"
              element={<ArticleReaderPage />}
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    // Article headline and subtitle rendered inside semantic <article>
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Mastering Technical Drawing for GCE Advanced Level/i,
      }),
    ).toBeInTheDocument();

    // Must NOT be trapped inside a modal dialog
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Subtitle, author, headings, blockquote, bullet list, and cover/inline images
    expect(
      screen.getByText(
        /step-by-step publication guide for orthographic projection/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Emmanuel Ndi/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Why Orthographic Projection Matters/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Precision on paper builds precision in the workshop/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Keep pencils sharpened/i)).toBeInTheDocument();

    // Images (cover + inline figure caption)
    const imgs = screen.getAllByRole("img");
    expect(
      imgs.some(
        (img) =>
          img.getAttribute("src") === "https://example.com/cover-hero.jpg",
      ),
    ).toBe(true);
    expect(
      imgs.some(
        (img) =>
          img.getAttribute("src") ===
          "https://example.com/projection-diagram.png",
      ),
    ).toBe(true);
    expect(screen.getByText(/Orthographic view example/i)).toBeInTheDocument();

    // Intuitive back navigation to /magazine
    await waitFor(() => {
      const backLinks = screen.getAllByRole("link", {
        name: /Back to Magazine|All Magazine Articles/i,
      });
      expect(backLinks.length).toBeGreaterThanOrEqual(2);
      for (const link of backLinks) {
        expect(link).toHaveAttribute("href", "/magazine");
      }
    });
  });
});
