# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Fish&Split
**Updated:** 2026-12-14
**Category:** Offline-first Expense Splitter / Travel & Fishing PWA
**Visual Direction:** Hybrid of native Android (**Material 3 tonal elevation**) and **shadcn/ui** clarity

---

## Global Rules

### Color Palette (`oklch`: Lake Teal + Warm Amber, Soft Light & Graphite Dark)

All semantic colors are defined in `src/index.css` using `oklch` and exposed to Tailwind v4 via `@theme inline`. Components MUST use semantic tokens (`bg-background`, `bg-surface-1`, `bg-surface-2`, `bg-primary`, `text-muted-foreground`, etc.) rather than hardcoded hex colors or manual `dark:` overrides.

#### Light Theme (`:root`) — Warm-Neutral Surfaces
| Role | `oklch` Value | CSS Variable | Tailwind Token |
|------|---------------|--------------|----------------|
| Background (Level 0) | `oklch(0.972 0.004 95)` | `--background` | `bg-background` |
| Foreground | `oklch(0.18 0.012 240)` | `--foreground` | `text-foreground` |
| Surface 1 (Cards / Sheets) | `oklch(0.995 0.002 95)` | `--surface-1` | `bg-surface-1`, `bg-card` |
| Surface 2 (Hero / Muted) | `oklch(0.948 0.006 95)` | `--surface-2` | `bg-surface-2`, `bg-muted` |
| Surface 3 (Elevated / Active) | `oklch(0.915 0.008 95)` | `--surface-3` | `bg-surface-3` |
| Primary (Lake Teal) | `oklch(0.51 0.105 182)` | `--primary` | `bg-primary`, `text-primary` |
| Primary Foreground | `oklch(0.99 0.002 182)` | `--primary-foreground` | `text-primary-foreground` |
| Brand Hover | `oklch(0.57 0.115 182)` | `--color-brand-hover` | — |
| Secondary (Warm Amber) | `oklch(0.76 0.165 75)` | `--secondary` | `bg-secondary` |
| Secondary Foreground | `oklch(0.2 0.02 75)` | `--secondary-foreground` | `text-secondary-foreground` |
| Muted Foreground | `oklch(0.46 0.014 240)` | `--muted-foreground` | `text-muted-foreground` |
| Accent (Amber Tint) | `oklch(0.95 0.045 85)` | `--accent` | `bg-accent` |
| Accent Foreground | `oklch(0.38 0.095 65)` | `--accent-foreground` | `text-accent-foreground` |
| Destructive | `oklch(0.57 0.215 27)` | `--destructive` | `bg-destructive` |
| Destructive Foreground | `oklch(0.99 0.002 27)` | `--destructive-foreground` | `text-destructive-foreground` |
| Border | `oklch(0.89 0.007 95)` | `--border` | `border-border` |
| Input | `oklch(0.84 0.008 95)` | `--input` | `border-input` |
| Ring | `oklch(0.51 0.105 182)` | `--ring` | `ring-ring` |

#### Dark Theme (`.dark`) — Neutral Graphite Surfaces
| Role | `oklch` Value | CSS Variable | Tailwind Token |
|------|---------------|--------------|----------------|
| Background (Level 0) | `oklch(0.145 0.006 250)` | `--background` | `bg-background` |
| Foreground | `oklch(0.955 0.004 95)` | `--foreground` | `text-foreground` |
| Surface 1 (Cards) | `oklch(0.195 0.007 250)` | `--surface-1` | `bg-surface-1`, `bg-card` |
| Surface 2 (Popovers / Hero / Muted) | `oklch(0.24 0.008 250)` | `--surface-2` | `bg-surface-2`, `bg-popover`, `bg-muted` |
| Surface 3 (Elevated / Active) | `oklch(0.29 0.009 250)` | `--surface-3` | `bg-surface-3` |
| Primary (Lake Teal) | `oklch(0.7 0.13 180)` | `--primary` | `bg-primary`, `text-primary` |
| Primary Foreground | `oklch(0.14 0.025 182)` | `--primary-foreground` | `text-primary-foreground` |
| Brand Hover | `oklch(0.76 0.135 180)` | `--color-brand-hover` | — |
| Secondary (Warm Amber) | `oklch(0.8 0.155 80)` | `--secondary` | `bg-secondary` |
| Secondary Foreground | `oklch(0.18 0.025 75)` | `--secondary-foreground` | `text-secondary-foreground` |
| Muted Foreground | `oklch(0.7 0.008 250)` | `--muted-foreground` | `text-muted-foreground` |
| Accent (Amber Tint) | `oklch(0.29 0.055 75)` | `--accent` | `bg-accent` |
| Accent Foreground | `oklch(0.86 0.12 82)` | `--accent-foreground` | `text-accent-foreground` |
| Destructive | `oklch(0.64 0.21 25)` | `--destructive` | `bg-destructive` |
| Destructive Foreground | `oklch(0.99 0.002 25)` | `--destructive-foreground` | `text-destructive-foreground` |
| Border | `oklch(1 0 0 / 0.09)` | `--border` | `border-border` |
| Input | `oklch(1 0 0 / 0.14)` | `--input` | `border-input` |
| Ring | `oklch(0.72 0.13 180)` | `--ring` | `ring-ring` |

**Color Notes:** Озёрно-бирюзовый (`teal`) — первичные действия, положительные балансы, активные поездки и фокус; тёплый янтарный (`amber`) — акценты, ожидание синхронизации и бейджи; красный (`destructive`) — удаление и долги.

---

### Tonal Elevation, Highlights & Border Radius

Material 3 tonal elevation combines distinct surface luminance steps (`surface-1`..`surface-3`) with crisp top specular highlights (`--surface-highlight`) and soft shadows (`--elevation-1`..`3`).

| Level | CSS Variable | Tailwind Class | Usage |
|-------|--------------|----------------|-------|
| Surface 0 | `--background` | `bg-background` | Page canvas |
| Surface 1 + Elevation 1 | `--surface-1`, `--elevation-1` | `bg-surface-1 shadow-elevation-1` | Standard cards, list rows |
| Surface 2 + Elevation 2 | `--surface-2`, `--elevation-2` | `bg-surface-2 shadow-elevation-2` | Hero summary cards, sticky headers, popovers |
| Surface 3 + Elevation 3 | `--surface-3`, `--elevation-3` | `bg-surface-3 shadow-elevation-3` | Floating Action Button (FAB), active drawers/modals |
| Specular Highlight | `--surface-highlight` | — | Subtle top inner rim (`1px`) on elevated surfaces |

#### Radius Scale (`--radius: 0.875rem` / `14px`)
| Token | Formula | Value | Usage |
|-------|---------|-------|-------|
| `--radius-sm` | `calc(var(--radius) - 6px)` | `8px` | Badges, small checkboxes, inline chips |
| `--radius-md` | `calc(var(--radius) - 2px)` | `12px` | Inputs, buttons, nested controls |
| `--radius-lg` | `var(--radius)` | `14px` | Default `shadcn/ui` containers |
| `--radius-xl` | `calc(var(--radius) + 4px)` | `18px` | Standard cards |
| `--radius-2xl` | `calc(var(--radius) + 10px)` | `24px` | Hero cards, FAB, bottom sheets |
| `--radius-3xl` | `calc(var(--radius) + 16px)` | `30px` | Large modal containers, pill surfaces |

---

### Typography & Icons

- **Font Stack:** `'Manrope Variable', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` via `@fontsource-variable/manrope` imported locally in `src/main.tsx`.
- **100% Offline Compatibility:** Font `.woff2` files are bundled into `dist/assets/` and precached by Workbox (`vite.config.ts`) — zero runtime network font requests under Lie-Fi.
- **Tabular Numbers:** `font-variant-numeric: tabular-nums` is enforced globally on `.tabular-nums`, `.font-numeric`, and `input[type='number']`. Always apply `tabular-nums` to monetary amounts, participant counts, join codes, and dates.
- **UI Primitives:** `shadcn/ui` (`new-york` style in `src/components/ui/*`, Radix UI + Tailwind v4 `@theme inline`, `cn()` in `src/lib/utils.ts`, toasts via `sonner`).
- **Icons:** `lucide-react` exclusively (`aria-hidden="true"` when decorative; `aria-label` on icon-only buttons). Use `data-icon="inline-start" | "inline-end"` inside `Button` and `size-*` helpers.
- **Touch Targets:** Minimum `44px` height (`min-h-[44px]`) on all buttons, chips, and interactive rows; `min-h-[56px]` on primary FABs.

---

### Motion & Interaction (`motion/react` + `vaul`)

- **Engine:** `motion` (`motion/react`) paired with `vaul` for native mobile drawers.
- **Root Accessibility:** Wrap the app in `<MotionConfig reducedMotion="user">` and preserve `@media (prefers-reduced-motion: reduce)` in `src/index.css`.
- **Spring Physics:** Use snappy, natural springs (e.g., `type: 'spring', stiffness: 380, damping: 30`) for screen transitions (`AnimatePresence`), tab indicator pills (`layoutId`), list appearance, and collapsible sections.
- **Tactile Feedback:** Interactive buttons, FABs, and cards use subtle press feedback (`active:scale-[0.98]` or `whileTap={{ scale: 0.97 }}`) without causing layout shifts.
- **Mobile Drawers:** Root layout includes `vaul-drawer-wrapper=""` so `Drawer` background scaling and smooth overlay fade work cleanly on mobile viewports.

---

### Spacing & Layout Rules

- Use Flexbox/Grid `gap-*` utilities (`flex flex-col gap-4`) instead of `space-y-*` margin hacks.
- Preserve `scroll-padding-top` and `scroll-padding-bottom` with `env(safe-area-inset-*)` for sticky headers and bottom FABs.
- Mobile-first (`360px`+ without horizontal overflow) scaling to two-column `lg:grid-cols-12` layout on desktop trip detail views.

---

## Anti-Patterns (Do NOT Use)

- ❌ **Hardcoded `dark:` color overrides** (e.g., `dark:bg-slate-800`, `dark:text-teal-300`) — always rely on semantic tokens (`bg-surface-1`, `bg-muted`, `text-primary`, `text-muted-foreground`).
- ❌ **Flat cards without tonal separation** — use `surface-1`/`surface-2`/`surface-3` and `elevation-*` tokens to establish clear visual hierarchy.
- ❌ **`space-y-*` vertical spacing utilities** — use `flex flex-col gap-*` or `grid gap-*`.
- ❌ **External CDN fonts** — all typography must remain bundled locally for offline-first PWA reliability.
- ❌ **Emojis as structural UI icons** — use `lucide-react` SVGs exclusively.
- ❌ **Layout-shifting hovers** — never animate width/height/margin on hover; use color, shadow, or GPU-composited transforms.
- ❌ **Low contrast text or missing focus rings** — maintain WCAG AA (4.5:1+) contrast in both light and graphite dark themes and keep `focus-visible` rings clearly visible.

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] Uses semantic `oklch` and `--surface-*` / `--elevation-*` tokens (no hardcoded hex or stray `dark:` overrides)
- [ ] Typography uses `'Manrope Variable'` and `tabular-nums` on all amounts, codes, and dates
- [ ] No `space-y-*` utilities (uses `gap-*` instead)
- [ ] All icons from `lucide-react` with `aria-hidden="true"` or `aria-label`
- [ ] Minimum `44px` touch targets (`min-h-[44px]`) on interactive elements
- [ ] `motion` transitions respect `MotionConfig reducedMotion="user"` and `prefers-reduced-motion`
- [ ] `focus-visible` states visible for keyboard navigation; modals/sheets close on `Escape`
- [ ] Responsive at `360px`, `375px`, `768px`, `1024px`, and `1440px` with zero horizontal scroll
- [ ] `npm test`, `npx tsc --noEmit`, and `npm run build` pass cleanly
