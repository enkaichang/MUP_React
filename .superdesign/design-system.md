# Design System: 數學無法黨 (Mathematic Unstoppable Party)

## Overview
The design aesthetic is a highly polished, minimalistic, high-contrast, modern UI. It uses a dark mode-ready approach with deep blacks/whites, highlighted with subtle gradient glows and primary color accents.

## Typography
- **Fonts**: 
  - Primary text: `Geist Sans`
  - Monospace text: `Geist Mono`
- **Headings**: Use `font-display` with extremely tight tracking (`tracking-tighter`, `tracking-tight`) and tight leading (`leading-[1.1]`).
- **Styling**: Make headers very prominent (e.g. `text-5xl`, `text-7xl`) while body text should be `text-muted-foreground` and easy to read.

## Colors
- **Background**: `var(--background)` - pure white in light mode, `#0a0a0a` or `#111111` in dark mode.
- **Foreground (Text)**: `var(--foreground)` - very dark in light mode, `#ededed` in dark mode.
- **Primary Accent**: Use the `primary` color for buttons, glowing dots, and subtle borders.
- **Muted Elements**: `text-muted-foreground` for subtext and descriptions.

## Layout & Components
- **Spacing**: Generous paddings (e.g. `p-8`, `p-10`, `py-24`). Sections should have plenty of whitespace.
- **Corners**: Very rounded corners for major containers (`rounded-[2.5rem]`, `rounded-3xl`).
- **Borders**: Subtle 1px borders (`border-gray-200` in light mode, `border-gray-800` in dark mode).
- **Cards**: Cards should have subtle shadows `shadow-md`, and dark mode backgrounds like `#111111`.
- **Labels**: Small uppercase decorative labels (e.g. `text-[10px] font-bold tracking-[0.3em] uppercase`) as section prefixes or card numbers.

## Interactions & Animation
- **Hover States**: Cards and interactive elements should slightly scale up (`hover:scale-105`) or translate up (`hover:-translate-y-2`) with `transition-all duration-500`. Shadows should increase on hover (`hover:shadow-2xl`).
- **Subtle Motion**: Use `animate-pulse` for small decorative indicators (like a glowing dot next to a section title).
- **Gradients**: Use fixed, subtle radial gradients behind main content blocks to add depth (e.g., `bg-[radial-gradient(ellipse_at_top,_var(--color-primary)_0%,_transparent_70%)]`).
