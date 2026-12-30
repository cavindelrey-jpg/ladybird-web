# Ladybird Group of Schools Design System

Ladybird Web is the dedicated web portal for Ladybird Group of Schools. Preserve its approved Blue & Grey visual identity, typography, and layout grammar. This document is the canonical design contract derived directly from `src/theme/tokens.css`, `src/theme/typography.css`, and `src/config/brand.ts`.

Refine within this established system. Do not replace the colour palette, typography, shell chrome, or navigation structure.

---

## 1. Experience & Principles

- **D-P1-1 — Quiet academic authority:** Content leads; chrome stays quiet using hairline borders (`--color-border`) and restrained elevation (`--shadow-sm`) instead of decorative gradients or neon glows. *Sacrifices:* Generic SaaS marketing cards.
- **D-P2-1 — Brand accent is a functional signal:** Primary and shell-accent tokens mark primary actions, active routes, and focus rings—never full-page washes. *Sacrifices:* Heavy bordered inputs and competing CTAs.
- **D-P3-1 — Guaranteed Light & Dark contrast:** Every surface, text, border, and button reads from CSS custom properties (`var(--color-*)`), supporting Light, Dark, and System (`prefers-color-scheme`) modes cleanly. *Sacrifices:* Hardcoded hex/white utility classes on themed surfaces.
- **D-P4-1 — Instantaneous messaging & navigation:** Direct messages, club posts, and media uploads use 0ms optimistic UI with live Supabase Realtime sync and retry affordances. *Sacrifices:* Blocking loaders after sending.

---

## 2. Foundations & Semantic Tokens

Verified from `src/theme/tokens.css` and `src/config/brand.ts`:

| Token | Value | Role & Decision |
|---|---|---|
| `--color-shell` | `#1E293B (Cool Slate-Grey)` | Top bar & left navigation rail (`D-P1-1`) |
| `--color-primary` | `#1E6FEB (Royal Blue) / Dark `#4F8CFF`` | Primary CTA, active links, focus ring (`D-P2-1`) |
| `--color-gold` / accent | `#F4B400 / Gold `#D99B00` (Dark `#FBBF24`)` | XP, achievements, active indicators (`D-P2-1`) |
| `--color-bg` | `#F1F5F9 (Cool Slate Paper) / Dark `#0F172A`` | Page workspace canvas (`D-P3-1`) |
| `--color-surf` | `#FFFFFF / Dark `#161F30`` | Cards, panels, modals, inputs (`D-P3-1`) |
| `--color-txt` / `--color-txt-2` / `--color-muted` | 3-tier ink scale | Primary / secondary / metadata copy (`D-P3-1`) |
| `--color-btn-primary` / `--color-btn-primary-ink` | Guaranteed contrast pair | Safe primary button in Light & Dark (`D-P3-1`) |

- **Radii:** `--radius-xs: 6px`, `--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 16px`, `--radius-xl: 20px`.
- **Motion:** `--motion-fast: 150ms`, `--motion-med: 200ms`, `--motion-ease: cubic-bezier(0.22, 1, 0.36, 1)`.

---

## 3. Typography & Assets

- **Display:** `"Newsreader", Georgia, "Times New Roman", serif`
- **Body / UI:** `"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- **Tabular / Code:** `"JetBrains Mono", ui-monospace, SFMono-Regular, monospace` (`.font-mono-num` for scores, dates, counts, XP).

---

## 4. Components & States

- **Cards & Panels:** `rounded-[12px]`–`rounded-[16px]`, `border border-[var(--color-border)]`, `bg-[var(--color-surf)]`, `shadow-[var(--shadow-sm)]`.
- **Messages & Group Chat:** Optimistic 0ms bubbles (`sending` clock/spinner -> `sent` `✓✓` -> `failed` retry), grouped consecutive corners, image/file upload with local preview + lightbox, quoted reply preview, quick reactions (`❤️`), and live Realtime updates.
- **FilePreviewModal:** Direct reader for Past Papers with Question Paper / Paired Solution toggle and paired Download action.
- **Magazine Trending Carousel:** Auto-sliding top-5 most-read (`read_count`) articles banner at the top of Magazine.

---

## 5. Layout & Platforms

- **Shell:** Fixed 56px `GlobalTopBar` + collapsible `GlobalSidebar` (252px expanded / 64px collapsed / drawer on `< lg`) + optional `RightContextualPanel` + WCAG Skip-to-content link.
- **Responsive Breakpoints:** Mobile-first (`360px`–`1440px+`), never overflowing horizontally on narrow viewports.

---

## 6. Content & Locales

- **Bilingual English & French:** Driven by `src/lib/i18n.ts` (`System | English | Français`), persisted per portal in `localStorage`, and surfaced in `SettingsPage`, `GlobalSidebar`, `GlobalTopBar`, and core community workspaces.
- **Error Copy:** Calm, actionable error banners using `--color-red` / `--color-red-bg`—never silent drops or raw stack traces.

---

## 7. Governance & Slop Gates

1. **G1 — Token Authority (`QUALITY`):** Never introduce hardcoded `bg-white` or `text-slate-900` on themed surfaces; use `var(--color-*)`.
2. **G2 — Anti-Slop Restraint (`SLOP`):** No decorative glows, no fake placeholders, no dead buttons, no blocking progress bars over chat composers.
3. **G3 — Bilingual & Dark Mode Parity (`QUALITY`):** New primary chrome and settings controls must support `usePortalLocale()` and both Light & Dark themes.
4. **G4 — Preserve Brand Identity:** Never replace this portal's approved palette or shell chrome.
