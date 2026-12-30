---
world: rw-centre-rail-reference-setting
---

# Ladybird Group of Schools — Scholar's Press Design System

Ladybird Web uses the **Scholar's Press** visual world: unbleached bone paper, iron-black ink, a single rubric vermilion active detent, 1px architectural hairline rules, sharp 2px geometry, zero logos anywhere, and a persistent 3-split workspace (Left Paper Index Rail | Central Editorial Bench | Right Annotation Margin).

This document is the canonical design contract derived from `src/theme/tokens.css`, `src/theme/typography.css`, `src/index.css`, and `src/config/brand.ts`.

---

## 1. Experience & Principles

- **Zero-Logo Typographic Authority:** No logo or crest image appears anywhere in the portal or print headers. Ladybird's identity is carried solely by tracked `Source Serif 4` wordmarks, double editorial rules, and the 6×6px rubric vermilion square detent (`.press-detent`).
- **3-Split Tonal Depth:** The 3-column screen arrangement separates work zones by subtle bone-paper tonal steps and 1px iron-black hairlines — Left Index Rail (`#EFEAE0`), Central Sheet (`#FAF8F2`), and Right Annotation Margin (`#F4F0E6`) in Light mode (`#151412` | `#181715` | `#11110F` in Dark mode) — with zero floating drop-shadowed SaaS cards.
- **Single Rubric Accent Discipline:** Rubric vermilion (`#C4321D` light / `#E5533C` dark) is reserved strictly for active detents, live state indicators, primary link/hover highlights, and keyboard focus rings. Solid iron-black ink (`#141311` / `#F2EFE9` dark) carries primary action buttons, transitioning cleanly to vermilion on hover.
- **Flat, Sharp Press Geometry:** 0–2px corner radius across surfaces, controls, and inputs (`--radius-sm: 2px`), crisp 1px borders (`--color-border`), zero resting drop shadows (`--shadow-sm: none`), and damped exponential ease-out motion (`cubic-bezier(0.16, 1, 0.3, 1)`).

---

## 2. Foundations & Semantic Tokens

Verified from `src/theme/tokens.css`:

| Token | Light Value | Dark Value | Role |
|---|---|---|---|
| `--color-bg` | `#F4F0E6` | `#11110F` | Unbleached bone ground & right annotation margin |
| `--color-surf` | `#FAF8F2` | `#181715` | Primary central workspace sheet & top bar |
| `--color-shell` | `#EFEAE0` | `#151412` | Left navigation index rail |
| `--color-surf-2` | `#ECE6D9` | `#211F1C` | Inset surfaces, inputs, alternate rows |
| `--color-txt` | `#141311` | `#F2EFE9` | Primary iron-black / bone ink |
| `--color-txt-2` | `#4A463E` | `#BCB6AA` | Secondary copy |
| `--color-muted` | `#6B665C` | `#8F897D` | Apparatus labels & metadata (WCAG AA ≥4.5:1) |
| `--color-primary` / `--color-accent` | `#C4321D` | `#E5533C` | Rubric vermilion active detent, focus ring & links |
| `--color-btn-primary` / `--color-btn-primary-ink` | `#141311` / `#FAF8F2` | `#F2EFE9` / `#141311` | Primary CTA (transitions to vermilion on hover) |
| `--color-border` | `rgba(20, 19, 17, 0.16)` | `rgba(242, 239, 233, 0.14)` | 1px architectural ruling lines |

- **Radii:** `--radius-xs: 1px`, `--radius-sm: 2px`, `--radius-md: 2px`, `--radius-lg: 3px`, `--radius-xl: 4px`.
- **Elevation:** `--shadow-sm: none`, `--shadow-md: none`, `--shadow-lg: 0 12px 32px rgba(20, 19, 17, 0.18)` (floating popovers/modals only).

---

## 3. Typography

- **Display / Wordmark / Headings:** `"Source Serif 4", Georgia, "Times New Roman", serif` (`.font-display`, `.font-editorial`)
- **Body / UI Controls:** `"Source Sans 3", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- **Tabular Figures / Apparatus Keys:** `"JetBrains Mono", ui-monospace, SFMono-Regular, monospace` (`.font-mono-num`, `.press-index-label`)

---

## 4. Signature Primitives & Shell Components

- **`.press-detent` / `.press-detent-solid`:** 6×6px square detent mark (hairline at rest, solid vermilion when active).
- **`.press-double-rule`:** `3px double var(--color-txt)` institutional masthead underline.
- **`.press-index-label`:** 11px tracked uppercase monospace section apparatus label.
- **3-Split Shell:** `GlobalTopBar` (52px ruled masthead with typographic `LADYBIRD` wordmark) + `GlobalSidebar` (244px tinted bone index rail with square detents) + `main#main-workspace` (ivory-bone editorial bench) + `RightContextualPanels` (308px hairline-divided annotation margin with Almanac Calendar).
