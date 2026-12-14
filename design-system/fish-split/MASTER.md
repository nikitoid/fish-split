# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Fish&Split
**Generated:** 2026-12-14 16:20:10
**Category:** Expense Splitter / Bill Split

---

## Global Rules

### Color Palette (Adapted for Fish&Split: Lake Teal + Warm Amber, Light & Dark)

#### Light Theme (`:root`)
| Role | Hex / Tailwind | CSS Variable |
|------|----------------|--------------|
| Primary | `#0F766E` (`teal-700`, hover `#0D9488` `teal-600`) | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary Accent | `#F59E0B` (`amber-500`, active `#D97706` `amber-600`) | `--color-secondary` |
| On Secondary | `#0F172A` | `--color-on-secondary` |
| Background | `#F8FAFC` (`slate-50`) | `--color-background` |
| Foreground | `#0F172A` (`slate-900`) | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#0F172A` (`slate-900`) | `--color-card-foreground` |
| Muted | `#F1F5F9` (`slate-100`) | `--color-muted` |
| Muted Foreground | `#475569` (`slate-600`) | `--color-muted-foreground` |
| Border | `#E2E8F0` (`slate-200`) | `--color-border` |
| Destructive | `#DC2626` (`red-600`) | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#0F766E` (`teal-700`) | `--color-ring` |

#### Dark Theme (`.dark`)
| Role | Hex / Tailwind | CSS Variable |
|------|----------------|--------------|
| Primary | `#14B8A6` (`teal-500`, text accent `#2DD4BF` `teal-400`) | `--color-primary` |
| On Primary | `#042F2E` (`teal-950`) | `--color-on-primary` |
| Secondary Accent | `#FBBF24` (`amber-400`) | `--color-secondary` |
| On Secondary | `#0F172A` | `--color-on-secondary` |
| Background | `#020617` (`slate-950`) | `--color-background` |
| Foreground | `#F8FAFC` (`slate-50`) | `--color-foreground` |
| Card | `#0F172A` (`slate-900`) | `--color-card` |
| Card Foreground | `#F8FAFC` (`slate-50`) | `--color-card-foreground` |
| Muted | `#1E293B` (`slate-800`) | `--color-muted` |
| Muted Foreground | `#94A3B8` (`slate-400`) | `--color-muted-foreground` |
| Border | `#1E293B` (`slate-800`) | `--color-border` |
| Ring | `#2DD4BF` (`teal-400`) | `--color-ring` |

**Color Notes:** Озёрно-бирюзовый (`teal`) для первичных действий, балансов и активных поездок; тёплый янтарный (`amber`) для акцентов, предупреждений и статуса ожидания сети; красный (`red`) для ошибок и долгов.

### Typography & Icons

- **Font Stack:** System UI / Inter (`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) — offline-safe (no network font blocking under Lie-Fi).
- **Tabular Numbers:** `tabular-nums` for all monetary totals, dates, and join codes.
- **UI Primitives:** `shadcn/ui` (`src/components/ui/*`, Radix UI + Tailwind v4 `@theme inline` tokens in `src/index.css`, `cn()` in `src/lib/utils.ts`, toasts via `sonner`).
- **Icons:** `lucide-react` exclusively (`aria-hidden="true"` when decorative; `aria-label` on icon-only buttons). No emojis as structural icons.
- **Touch Targets:** Minimum `44px` height (`min-h-[44px]`) on all buttons, chips, and interactive rows.

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #DC2626;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #059669;
  border: 2px solid #059669;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #F8FAFC;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #059669;
  outline: none;
  box-shadow: 0 0 0 3px #05966920;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Flat Design

**Keywords:** 2D, minimalist, bold colors, no shadows, clean lines, simple shapes, typography-focused, modern, icon-heavy

**Best For:** Web apps, mobile apps, cross-platform, startup MVPs, user-friendly, SaaS, dashboards, corporate

**Key Effects:** No gradients/shadows, simple hover (color/opacity shift), fast loading, clean transitions (150-200ms ease), minimal icons

### Page Pattern

**Pattern Name:** Product Demo + Features

- **Conversion Strategy:** Use an interactive demo only when it explains value better than static media. Provide captions, transcript, visible play/pause controls, and a non-video fallback; do not autoplay under reduced motion. Pause media when offscreen or hidden and keep the final product state available as static content.
- **CTA Placement:** Video center + CTA right/bottom
- **Section Order:** Hero > Product video/mockup (center) > Feature breakdown per section > Comparison (optional) > CTA

---

## Anti-Patterns (Do NOT Use)

- ❌ Complex shadows
- ❌ 3D effects
- ❌ Muted colors
- ❌ Low energy

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile
