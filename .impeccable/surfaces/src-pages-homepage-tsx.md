---
version: 1
slug: "src-pages-homepage-tsx"
primary_target: "src/pages/HomePage.tsx"
related_targets: ["src/components/shell/ApplicationShell.tsx","src/theme/tokens.css"]
---

# Surface Brief — Ladybird Web Portal (Full Redesign)

- **Scope:** Full 3-split application shell (`ApplicationShell`, `GlobalTopBar`, `GlobalSidebar`, `RightContextualPanels`) + all 16 page modules + design tokens (`tokens.css`, `typography.css`, `index.css`, `microInteractions.css`).
- **Mode:** Operate (with Read depth on ArticleReaderPage & CourseReaderPage).
- **Audience & Job:** Ladybird Group of Schools students, teachers, parents, and admins performing daily academic operations (marks, weighted report cards, library/past-questions search, exams, messaging, attendance, fees, admin).
- **Binding Constraints:** Preserve the 3-split screen arrangement (Left Rail | Central Workspace | Right Apparatus Margin); remove every logo image across the entire application; preserve all routes, RBAC, Supabase APIs, and bilingual EN/FR + Light/Dark support.

## Direction contract

- **THESIS:** Replace generic dark-slate rounded-card SaaS chrome with **Scholar's Press** — an authoritative, logo-free academic reference bench ruled in 1px iron-black hairlines on unbleached bone paper with a single rubric vermilion active detent.
- **OWN-WORLD:** Unbleached bone ground (`#F4F0E6`), crisp ivory-bone work surface (`#FAF8F2`), warm-tinted index rail (`#EFEAE0`), iron-black ink (`#141311`), and rubric vermilion (`#C4321D`) strictly for active square detents, focus brackets, and live states; sharp 0–2px geometry, zero drop shadows on resting surfaces, `Source Serif 4` display/wordmark + `Source Sans 3` UI + `JetBrains Mono` tabular figures; matte lamp-lit obsidian dark mode (`#11110F` / `#181715`).
- **STORY:** Users immediately recognize an institution built on academic rigor rather than a generic SaaS template; students/parents scan marks and schedules at a glance, teachers author exams and record grades cleanly, admins run the school from sharp ruled tables.
- **FIRST VIEWPORT:** Persistent 3-split layout: bone-ruled top bar with pure typographic `LADYBIRD` wordmark + vermilion square detent, left margin index rail with vermilion active detents, central Home bench opening with a double-ruled typographic masthead, 4-column tabular status ledger, and ruled split sections (Marks & Library) directly above the fold, framed by the right annotation margin (almanac calendar + live progress apparatus).
- **FORM:** Winning challenger `rw-centre-rail-reference-setting` ("Scholar's Press"), adapted to Operate mode (type, palette, density, hairline detents & margin apparatus; standard web navigation & controls), seed:7aa07bf1316c0f40.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
