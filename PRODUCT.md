# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Students, teachers/lecturers, parents, department heads, school administrators, and platform super-admins of **Ladybird Group of Schools** (Cameroon bilingual secondary & primary academic institution, GCE / Anglophone & Cameroonian curriculum).
- **Situation & job:** Daily academic operations on desktop browsers, standalone desktop PWA, and mobile phones — checking marks and official weighted report cards, reviewing student analytics and school-wide power rankings, searching & browsing library folders and GCE past examination papers with paired solutions, taking practice quizzes, reading school/Academia magazine articles, messaging staff and classmates, managing class rosters, setting exam papers with school letterhead, recording attendance/homework/fees/timetables, and administering users and access vouchers.

## Product Purpose

Provide a single, role-segmented web portal uniting everyday learning (courses, library, past questions, tests, magazine, clubs, messages, dictionary, bookmarks, study planner) with school operations (parent portal, school connect, class lists, marks & grades, weighted report cards & 7 student analytics, exam papers, homework, timetable, attendance, fees & ledger, daily announcements, and school administration).

## Positioning

Combines an institutional Cameroonian /20 weighted report-card, class-difficulty power-ranking, and exam-paper studio with a shared live Supabase library (full-text PDF/.docx past-question search, paired solutions, and in-app EPUB/PDF viewer) and zero-latency campus messaging under strict role-based access control.

## Operating Context

- Used in school computer labs, administrative offices, classrooms, and homes across desktop laptops/monitors and mobile screens, in both bright daylight and evening study environments (Light, Dark, and System theme modes).
- Supports English and French UI switching (`EN`/`FR`), printable A4 official report cards and exam papers, offline app-shell caching via Service Worker, and direct Cloudflare Pages deployment.

## Capabilities and Constraints

- **3-Split Screen Arrangement (binding user constraint):** Preserve the 3-column workspace architecture — persistent Left Navigation Rail | Central Main Workspace | Contextual Right Sidebar (collapsing cleanly on tablet/mobile).
- **No Logo Anywhere (binding user constraint):** Remove all logo/crest images from every page, top bar, hero banner, modal, and portal chrome — rely purely on crisp typography and institutional wordmark.
- **No Classroom Module:** Live Classroom is CFPMI-only and remains excluded from Ladybird Web.
- **Strict Role-Based Access Control:** Guests see public learning only; Parents see My Children & read-only child records; Students see learning + personal school records; Teachers/Department Admins see assigned classes, marks, class lists, exam papers, and teaching tools; School Admins / Super Admins see full campus management and `/admin` + `/admin/library`.
- **Backend & Stack:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Supabase PostgreSQL/Auth/Realtime/Storage. All routes, Supabase APIs, RBAC rules, and existing Vitest assertions must continue to work cleanly.

## Brand Commitments

- **Name:** Ladybird Group of Schools (`Ladybird`), motto *"High Moral Standards, Academic Excellence"*, voucher prefix `LB`, academic session `2026/2027`, school institution ID `e57702a0-91b1-4dd3-8d31-29bb928d3114`.
- **Visual Direction:** Open to full redesign at will (user explicitly authorized tearing down the old look and transforming the UI completely while preserving the 3-split layout and removing all logos).

## Evidence on Hand

- Live Supabase-wired React application in `/root/ladybird-web` with 16 page modules, 21 Vitest test suites, 10,009-entry dictionary (`public/data/academia_dictionary.json`), PDF.js worker (`public/vendor/pdfjs`), and GitHub Actions `Web CI`.
- Real user data loads from Supabase at runtime; never fabricate fake student counts, testimonials, or marketing claims.

## Product Principles

1. **Task clarity before ornament:** Every screen opens straight into its operational job (marks, library, exam composer, messages, timetable) with unambiguous primary action and role-appropriate density.
2. **Respect the 3-split workspace:** Left navigation, central work surface, and contextual right panel cooperate without crowding, double scrollbars, or competing chrome.
3. **Typography carries institutional authority:** With all logos removed, typographic scale, proportion, tabular figures, and spatial rhythm carry Ladybird's identity.
4. **Honest states everywhere:** Loading, empty, guest-gated, offline, error, and permission-restricted states communicate clearly and offer direct recovery.

## Accessibility & Inclusion

- WCAG AA contrast (≥4.5:1 body text, ≥3:1 large text & UI controls) across both Light and Dark themes.
- Keyboard navigation, skip-to-content link, visible focus rings, `prefers-reduced-motion` support, and bilingual `EN`/`FR` support.
