# Product design reboot — application shell and Ayrton Senna page

Branch `design/reboot-shell-senna`, stacked on #427. Scope: the shared shell and the driver profile for Ayrton Senna (`/{en,uk}/drivers/72` in the pinned import). Other routes inherit the new tokens and typography but have not been redesigned individually.

**Visual references.** The task referred to attached references. None reached the agent: the two screenshots found on the Desktop belong to an unrelated app and were not used. The direction below follows the written brief only (sidebar, search, light and dark, sans type, restrained lime, tabular statistics). Replace the tokens in `apps/web/src/app/tokens.css` to retune against the real references; nothing else hard-codes colour.

## What changed
- **Tokens** (`tokens.css`): one neutral ramp, one lime accent (`--accent` as a fill, `--accent-ink` as text, dark-olive on light for contrast). Light and dark follow the system until the reader chooses (`data-theme` on `<html>`, stored locally, applied before first paint). Legacy token names remain as aliases.
- **Type** (`fonts.css`, `tokens.css`): Manrope only; serif removed. Data labels use the sans family with tabular numerals. Metric-matched fallbacks and `font-display: optional` keep layout shift at 0.
- **Shell** (`components/shell`): persistent 264px sidebar on desktop; compact top bar plus bottom tab bar on phones. One `nav` landmark serves both. Global search (Ctrl/⌘+K, `/`) is a keyboard-operable combobox backed by a bounded read-only route, `/{locale}/search`.
- **Senna page**: pill actions, key-figure tiles, pill section navigation, refined chart and tables, breadcrumbs. Photography: no licensed portrait is published, so the hero keeps the honest "archive composition" card; it renders a licensed image as soon as the media registry publishes one.

## Evidence
Screenshots in this folder (dark and light, desktop and 390px Ukrainian). `tests/real-archive/design-shell.spec.ts` (18 tests): theme follows the system, AA contrast on the Senna page, sidebar and nav, search, tab bar and no overflow at 320–430px, theme persistence.

## Not done
- Other page types are not individually redesigned; the home page still uses its earlier composition.
- No photography (no licensed assets exist in the registry).
- Charts keep their existing structure; only colour, type and spacing changed.
