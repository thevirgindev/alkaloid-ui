<p align="center">
  <img src="assets/brand/alkaloid-banner.svg" alt="Alkaloid Banner" width="100%" />
</p>

# Alkaloid UI Export

Exported GPUI interface layer (`alkaloid-ui`), design tokens (`tokens.json`), custom brand assets (`assets/brand/`), and 16x16 SVG icon set (`assets/icons/`) for **Alkaloid** — a native coding-agent desktop shell combining OpenCode, T3 Code, Antigravity, Claude Code, and Goose workflows.

## Contents

- `src/` — Complete Rust GPUI view and widget layer (`theme.rs`, `model.rs`, `views/*.rs`, `widgets/*.rs`).
- `tokens.json` — Exact color, radius, spacing, typography, and layout dimension tokens.
- `assets/brand/` — `alkaloid-logo.svg`, `alkaloid-icon.svg`, `alkaloid-banner.svg`.
- `assets/icons/` — 18 cohesive `16x16` stroke-based SVG icons (`new-session`, `search`, `sidebar-left`, `panel-right`, `settings`, `attach`, `send`, `stop`, `chevron-down`, `chevron-right`, `copy`, `check`, `close`, `terminal`, `diff`, `workspace`, `plan`, `build`).

## Google AI Studio Prompt

Use `tokens.json`, `assets/brand/`, and `assets/icons/` from this repository (`https://github.com/thevirgindev/alkaloid-ui`) alongside this prompt in Google AI Studio:

> Build and refine the UI for **Alkaloid**, a native **Rust + GPUI** (`gpui-kit 0.12` / `gpui-pre 0.3.15`) local-first coding-agent desktop app combining OpenCode, T3 Code, Antigravity, Claude Code, and Goose.
>
> **Architecture & Constraints**:
> - Target framework: **GPUI** (Zed-style Rust flexbox `div()` primitives, `RenderOnce` widgets, `Entity` state — no HTML/CSS/JS, no Electron, no WebView). The existing GPUI components are in `src/` (`theme.rs`, `model.rs`, `views/*.rs`, `widgets/*.rs`).
> - If generating a visual preview or iterating on layout/components, keep every layout primitive 1:1 with GPUI flexbox (`flex`, `flex_col`, `flex_1`, `min_h_0`, `border_1`, `rounded`, `px`, `gap`), so changes translate directly back into `crates/alkaloid-ui/src/`.
>
> **Design Tokens & Assets (already provided in repo)**:
> - Use the exact tokens in `tokens.json` (`#0B0B0D` sidebar/panel/titlebar, `#111113` canvas, `#161619` composer/cards, `#1C1C20` user bubbles, `#1F1F24` hairline borders, `#2C2C34` strong borders, `#E4E4E7` primary accent, `#5FD08A` success, `#E8B34B` warning, `#F0736F` danger).
> - Use the existing SVG brand marks in `assets/brand/` (`alkaloid-logo.svg`, `alkaloid-icon.svg`, `alkaloid-banner.svg`) and the existing 16x16 stroke-based SVG UI icons in `assets/icons/` (`new-session.svg`, `search.svg`, `sidebar-left.svg`, `panel-right.svg`, `settings.svg`, `attach.svg`, `send.svg`, `stop.svg`, `chevron-down.svg`, `chevron-right.svg`, `copy.svg`, `check.svg`, `close.svg`, `terminal.svg`, `diff.svg`, `workspace.svg`, `plan.svg`, `build.svg`) — do not invent or replace them with emoji or other icon packs.
>
> **Layout & Interactive States**:
> 1. **Titlebar (34px)**: `#0B0B0D`, `alkaloid-logo.svg` + `sidebar-left.svg` collapse toggle + `Alkaloid` label on left; window controls on right.
> 2. **Left Sidebar (260px, `#0B0B0D`)**: `+ New session` (`new-session.svg`), `Search sessions Ctrl+K` (`search.svg`), `6px` rounded session rows (`#1C1C20` active) with status dot, truncated title, hover settle (`check.svg`) & delete (`close.svg`), relative time, collapsible `Settled` group, and bottom `Settings` (`settings.svg`) row.
> 3. **Center Conversation (`#111113`)**:
>    - Header (44px): `repo / session title` on left; token counter + `panel-right.svg` toggle on right.
>    - Centered `740px` stream: empty state (repo, branch, 3 quick-action chips), right-aligned `#1C1C20` user bubbles (`max-w 540px`), left-aligned Markdown agent responses with syntax-highlighted code blocks + `copy.svg` + hover timestamp, collapsible `ToolCallBlock` (`chevron-right.svg`/`chevron-down.svg`), inline `PermissionCard` (`Allow once`, `Always allow`, `Deny`).
>    - Floating `740px` Composer (`#161619`, `12px` radius): `@file` & `/` command autocomplete popover, removable file chips, auto-growing textarea, bottom toolbar with `attach.svg`, `plan.svg`/`build.svg` mode dropdown, model dropdown, approval mode dropdown, and `28x28` `send.svg` / `stop.svg` button.
> 4. **Right Inspector Panel (380px, `#0B0B0D`)**:
>    - Tabs with `workspace.svg`, `diff.svg`, `terminal.svg`:
>    - `WORKSPACE`: Repo/cwd/branch card + provider switcher (`Goose` / `OpenCode`), toggleable Goose extensions (`5/5 · 33/50`), active subagents.
>    - `DIFF`: `+N -N` summary, `Refresh` / `Stage` / `Send to prompt`, horizontal-scroll unified diff with clickable `36px` line-number gutter for inline review notes.
>    - `TERMINAL`: Interactive shell output on `#111113`, mono `>` prompt with `^C` interrupt button.
> 5. **Overlays**: `Ctrl+K` Command Palette (`560px`) and `Settings` modal (`480px`: workspace folder picker, ACP provider, approval mode selector).

## OpenCode Continuation Prompt

> Continue developing **Alkaloid** at `c:\Users\user\Documents\smth-new\alkaloid` (Rust 1.96, `gpui-kit 0.12` / `gpui-pre 0.3.15` patched in `vendor/` — do not touch `vendor/`).
> Verify builds with `cargo check -p alkaloid-app` and `cargo test -p alkaloid-rt`.
> Wire `SessionUpdate::ToolCall` / `ToolCallUpdate` and `session/request_permission` in `crates/alkaloid-app/src/acp_driver.rs` to `ToolCallBlock` and `PermissionCard`, pass `McpRegistry::acp_servers_json()` into ACP session setup, and add git commit/worktree actions in `DiffPanel`.
