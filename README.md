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

Use `tokens.json` and `assets/` alongside this prompt in Google AI Studio:

> Build an interactive React + Tailwind UI prototype for **Alkaloid**, a local-first coding-agent desktop app combining OpenCode, T3 Code, Antigravity, Claude Code, and Goose.
> Use the exact color tokens from `tokens.json` (`#0B0B0D` sidebar/panel/titlebar, `#111113` canvas, `#161619` composer/cards, `#1C1C20` user bubbles, `#1F1F24` hairlines, `#E4E4E7` primary button).
> Layout: 34px custom titlebar with sidebar toggle; 260px left sidebar (`+ New session`, `Search sessions Ctrl+K`, session rows with hover settle/delete, `Settled` group, bottom `Settings`); centered `740px` conversation stream (empty state with repo/branch/quick chips, right-aligned user bubbles, left-aligned Markdown agent prose with copy/timestamp, collapsible `ToolCallBlock`, inline `PermissionCard`); floating `740px` composer (`@file`/`/` autocomplete, file chips, `+` attach, `Plan/Build`, model, approval mode, Send/Stop); 380px right panel (`WORKSPACE`, `DIFF`, `TERMINAL`); `Ctrl+K` Command Palette and `Settings` modal.

## OpenCode Continuation Prompt

> Continue developing **Alkaloid** at `c:\Users\user\Documents\smth-new\alkaloid` (Rust 1.96, `gpui-kit 0.12` / `gpui-pre 0.3.15` patched in `vendor/` — do not touch `vendor/`).
> Verify builds with `cargo check -p alkaloid-app` and `cargo test -p alkaloid-rt`.
> Wire `SessionUpdate::ToolCall` / `ToolCallUpdate` and `session/request_permission` in `crates/alkaloid-app/src/acp_driver.rs` to `ToolCallBlock` and `PermissionCard`, pass `McpRegistry::acp_servers_json()` into ACP session setup, and add git commit/worktree actions in `DiffPanel`.
