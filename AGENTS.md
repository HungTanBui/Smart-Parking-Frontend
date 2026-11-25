# Frontend Rules

Applies to everything under `smart-parking-frontend/`. For the 3D scene, also read `src/three-engine/AGENTS.md`.

The source of truth for design tokens is `src/index.css`. Do not copy token values into code or docs.

## Typography
- Main font: `'Be Vietnam Pro', sans-serif` (via `--font-sans`). Use it for all headings, text, buttons, labels, cards.
- **TUYỆT ĐỐI KHÔNG DÙNG FONT-MONO**: Không sử dụng `font-mono` hoặc font monospace trên toàn bộ website. Tất cả slot IDs, license plates, booking codes, số tiền, tọa độ 3D... đều dùng font `'Be Vietnam Pro'` (có thể dùng `tabular-nums` khi cần căn đều cột số).
- Never fall back to the browser default font. Never add another Google Font.

## Header
- Every business page, dashboard, and feature tab must use the shared `src/components/lot-detail/LotDetailHeader.tsx` with the correct `activeTab` prop (`home`, `find`, `booking`, `vehicles`, `profile`).
- Never write a custom header per page or tab.
- Change the header's layout or behavior only when the user asks.

## Icons
- All icons come from `lucide-react`. No inline `<svg>`, no emoji as UI icons, no raw SVG strings or base64 icons.
- Size and color through classes/tokens, e.g. `size-4`, `size-5`, `text-[var(--text-muted)]`, `text-[var(--primary)]`.

## Colors and theme
- No hex or `rgb()` values in components, including Tailwind arbitrary classes like `bg-[#00E575]`. Use CSS variables from `index.css`.
- Core tokens: `--primary`, `--primary-hover`, `--bg-page`, `--bg-surface`, `--text-main`, `--text-muted`, `--border-main`.
- Parking slot status tokens: `--status-avail`, `--status-occ`, `--status-res`, `--status-maint`.
- Need a new color? Add a token to `index.css` for both dark and light themes. Do not use a one-off value.

## UI checklist
Before finishing any UI change:
- [ ] Icons are all `lucide-react`
- [ ] No raw color values
- [ ] Readable in both Dark and Light
- [ ] Header is still `LotDetailHeader` and the theme toggle works
