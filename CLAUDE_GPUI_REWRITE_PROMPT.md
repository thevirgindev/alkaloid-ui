# Alkaloid — Full Rust / GPUI Native Desktop Rewrite Prompt

You are tasked with rewriting **Alkaloid** in **Rust** using **Zed's GPUI framework** (`gpui`), reproducing the exact visual design, layout proportions, keyboard shortcuts, and interactive workflows of this TypeScript/React reference application with zero feature loss.

---

## 1. Visual Design System & Design Tokens (Exact Parity)

Preserve the dark obsidian aesthetic verbatim. Map `tokens.json` directly into a central `Theme` struct (`Rgba` / `Hsla` helpers):

```json
{
  "name": "alkaloid-ui",
  "colors": {
    "sidebar": "#0B0B0D",
    "canvas": "#111113",
    "surface": "#161619",
    "surface_raised": "#1C1C20",
    "surface_hover": "#222227",
    "border": "#1F1F24",
    "border_strong": "#2C2C34",
    "text_primary": "#F4F4F5",
    "text_secondary": "#A1A1AA",
    "text_tertiary": "#6E6E77",
    "accent": "#E4E4E7",
    "accent_ink": "#09090B",
    "success": "#5FD08A",
    "warning": "#E8B34B",
    "danger": "#F0736F",
    "diff_add_bg": "#10251A",
    "diff_add_fg": "#7FE0A3",
    "diff_del_bg": "#2A1416",
    "diff_del_fg": "#F09A9E"
  },
  "radii": {
    "control": 6,
    "panel": 10,
    "bubble": 12,
    "row": 6
  },
  "spacing": [
    4,
    8,
    12,
    16,
    24,
    32
  ],
  "typography": {
    "font_ui": "Segoe UI Variable Text",
    "font_mono": "Cascadia Mono",
    "sizes": {
      "section": 11,
      "caption": 11.5,
      "mono": 12.5,
      "body": 13.5,
      "title": 14,
      "hero": 20
    }
  },
  "layout": {
    "window_default": [
      1280,
      800
    ],
    "window_min": [
      960,
      640
    ],
    "titlebar_height": 34,
    "sidebar_width": 260,
    "right_panel_width": 460,
    "header_height": 44,
    "tab_strip_height": 38,
    "stream_max_width": 740
  }
}
```

### Additional Surface & Provider Tokens
- **Shell / Sidebar background**: `#09090B`
- **Pane background**: `#0D0D10`
- **Elevated row / header surface**: `#131317`
- **Hover surface**: `#1A1A20`
- **Hairline borders**: `#1A1A20` (primary), `#272730` (strong/popover)
- **Provider color accents** (for model badge text & provider glyph):
  - `anthropic`: `#E09F67`
  - `openai`: `#5FD08A`
  - `google`: `#8AB4F8`
  - `deepseek`: `#60A5FA`
  - `ollama`: `#94A3B8`
  - `openrouter`: `#A78BFA`

### Typography & Anti-Slop Rules
- **UI Font**: `Plus Jakarta Sans` (weights 400 / 500 / 600), body 13.5px, compact controls 11.5px–12.5px.
- **Monospace Font**: `JetBrains Mono` with `tabular-nums` strictly applied to all timestamps, diff line counts, token meters, byte sizes, HTTP statuses, and table numeric columns.
- **Flat Surface Discipline**: Never nest bordered cards inside bordered cards; separate sections with 1px hairline borders (`border_1`) and whitespace. Never wrap static metadata in decorative pill capsules; use quiet inline text with `·` or `/` separators.
- **Hidden Scrollbars**: Enable wheel/trackpad scrolling with zero visible scrollbar chrome across panes.

---

## 2. Recommended Rust Workspace & Crate Architecture

```text
alkaloid-workspace/
├── Cargo.toml
└── crates/
    ├── alkaloid-theme/      # Theme struct, Hex -> Rgba tokens, SVG asset registry
    ├── alkaloid-core/       # Persistent state models, diff parser, filter/sort logic, ACP protocol types
    ├── alkaloid-runtime/    # Proxy recorder (:8788), bash/MCP runner, approval policy evaluator, LLM recorder
    └── alkaloid-ui/         # GPUI App, Window, Titlebar, Sidebar, Stream, Composer, RightPanel, Blackbox
```

### Key GPUI Patterns
- Store application state in `Entity<WorkbenchStore>` and observe mutations via `cx.observe` / `cx.subscribe`.
- Give every scrollable list/stream its own `ScrollHandle` / `UniformListScrollHandle`.
- Use `FocusHandle` per modal, command palette, search filter, terminal input, and composer so `Escape`, `Enter`, `Ctrl+K`, `Ctrl+B`, `Ctrl+J`, `Ctrl+Shift+E`, and `Ctrl+/` behave identically.
- Persist full workspace state cleanly via `serde_json` to `$XDG_CONFIG_HOME/alkaloid/workspace.json`.

---

## 3. Complete Layout & Component Inventory

### A. Custom Window Titlebar (`34px`) & Three-Pane Resizable Shell
1. **Titlebar**: Alkaloid wordmark + geometric SVG mark on left; minimize side panes, maximize stream, and restore/close layout controls on right.
2. **Left Sidebar** (`200px–380px`, default `260px`, `Ctrl+B`):
   - `Search` button (`Ctrl+K`) + sidebar collapse toggle.
   - **`Blackbox` button** directly below Search (`Ctrl+Shift+E`): switches center viewport to the Blackbox environment workspace and shows a live badge when approval records are pending.
   - `New session` button + live `Filter sessions` input.
   - Repo-grouped sessions list (`alkaloid`, `alkaloid-rt`) with per-repo `+ New` button, active branch switcher popover (create/switch/delete branches), pin/rename/duplicate/settle actions, and `Add repository` modal trigger.
   - Collapsible `Settled` drawer with archive tag filtering, highlight color customization, sort order, and per-row notes.
   - Bottom `Settings` button.
3. **Center Viewport (`Chat` Mode)**:
   - `44px` Header: `repo / session title`, Export menu (`.md` / `.txt`), circular `ContextRing` token usage meter (`14.3k`), Right inspector toggle (`Ctrl+J`).
   - Scrollable Stream (`max-w-[740px]`):
     - User prompt bubble with sticky top-right hover-revealed Copy button ("cape") + bottom timestamp, Edit, and Undo actions.
     - Borderless collapsible `Thought` block (ordered above tool calls).
     - Compact `Read` / `Edited` / `Ran` tool rows with clickable `folder/file.rs` paths jumping directly to that file in the Diff tab, plus inline `+N -N` diff summary.
     - Assistant markdown response with syntax-highlighted fenced code blocks + copy button, bottom Copy / Fork / Regenerate SVG actions + timestamp.
   - Composer: Pending permission approval card (`Allow once`, `Always allow`, `Deny`), attached `@file` chips, `@` file & `/` slash command autocomplete popover, `Build / Plan` selector, `Approval mode` icon selector (`Supervised`, `Auto-accept edits`, `Full access`), provider-colored model selector with provider SVG glyph + `Reasoning effort` (`Low`, `Medium`, `High`), and Send / Stop button.
4. **Right Inspector Panel** (`320px–760px`, default `460px`, `Ctrl+J`):
   - Flat underline tabs: `Workspace`, `Diff`, `Terminal`, plus `Wide diff` toggle when `Diff` is active.
   - **Workspace Tab**: Compact `repo / branch` + `+N -N` Diff shortcut header, `Workspace files` collapsible directory tree with `M`/`S` git badges, file search filter, `+ New file`, inline file preview/syntax-highlighted editor with `Save -> Diff`, and `Session activity`.
   - **Diff Tab**: Flat `Working` / `Compare` underline tabs, multi-file total `+N -N`, conditional `All / Unstaged / Staged` strip + inline `Commit` bar when staged, `Stage all`, proportional file hunk heights (100% for 1 file, 50/50 for 2), short `folder/file` headers with hover-revealed `Stage` and `Discard`, and click-line-number inline review comments (`Send to prompt`).
   - **Terminal Tab**: Interactive shell with command history (`↑/↓`), `Ctrl+C` interrupt, `cargo check`, `git status`, and clear controls.

### B. Center Viewport (`Blackbox` Environment Mode — 7 Consolidated Tabs)
When `Blackbox` is active, render a `44px` header (`<- Chat`, `Blackbox`, live proxy status `:8788`, `Alerts` live notifications popover with unread count, `Mark all read`, `Clear read`, and direct click-to-jump navigation) above 7 flat underline tabs:
1. **`Dashboard`**:
   - 4-column flat KPI strip (`Active tasks`, `Findings ledger C/H/M/L`, `Proxy capture`, `Approval queue`) with click-to-navigate handlers.
   - 2-column operational split: clickable autonomous tasks list (opens Task detail view directly), verified findings list with `Send to Chat`, inline pending approvals (`Allow once` / `Deny`), and recent system activity logs.
2. **`Tasks`**:
   - `Current tasks` / `Archived` toggle, search (ID/name/description/goal), status & category filters, `Concurrency` popover, `Category management`, `+ New task`, pagination, and task table (ID, Name + star, Description, Goal, Status, Goal progress bar, Findings `C/H/M/L`, View/Pause/Pin/Archive/Delete).
   - **Task Detail View (All 11 Sub-Tabs)**: Drill-in header (`<- Tasks`, ID, provider-colored model badge, status, Pause/Delete) + `Sessions`, `Overview`, `Exploration graph`, `Broadcast`, `Findings`, `Retests`, `Test assets`, `Credentials`, `Asset coverage`, `Interception approval`, and `Report`. Render the interactive DAG canvas in GPUI `canvas()` with Bezier curves (`spawns`, `intent-chain`, `yields`, `proves`), typed nodes (`Start`, `Goal`, `Intent`, `Fact`, `Vulnerability`, `Hint`, `Digest`), pan/zoom (`+ / - / Fit`), bottom-right live minimap, and node detail inspector.
3. **`Traffic`**:
   - Global recording proxy toggle (`:8788 · N records`), `+ Compose request` inline HTTP Request Composer (Method selector, URL, Credential Quick-Inject selector, Headers, Body, `Send request`), `+ Simulate request`, target host filter, `Delete target`, `Purge all`, search, HTTP method filter, pagination, and `Advanced filters` strip (body keyword, path prefix, status class, min/max bytes).
   - Multi-select rows + `Link to finding`, HTTP flow table, and split Request/Response headers & body inspector with **`Replay`**, **`Edit & Replay`**, **`Copy cURL`**, and **`Send to Chat`**. Replay and composed requests evaluate enabled `assetInterceptionRules` (including blocking wildcard patterns) and emit captured flows, logs, and notifications on HTTP 5xx or policy blocks.
4. **`Findings & Assets`**:
   - Sub-views: `Findings`, `Assets`, `Credentials`, `Retests`. Expandable findings with severity/remediation/linked flows/retest trigger, host inventory with `In scope` toggles + `Sync Assets`, and masked credential vault.
5. **`Approvals`**:
   - Sub-views: `Approval Records` (with live pending count), `Interception Rules`, `Asset Interception`.
   - Status/source/actor filters, expandable `Pending` queue (`Allow once`, `Always allow`, `Deny`), historical `All records` table, and pattern/host interception rule editors synced with tool execution policy.
6. **`Automation`**:
   - Sub-views: `Workflows`, `MCP Servers`, `Skills`, `Tool Execution`. Event/cron workflow toggles & `Run now`, MCP stdio/http connection controls, reusable skills registry, and direct tool runner.
7. **`Logs`**:
   - Sub-views: `LLM Recording` (expandable provider/model prompt & completion traces with tokens/latency), `System Logs` (level-filtered stream with pause/clear/export), and `Notifications` feed.

### C. Registered Models & Provider Catalog
  - `sonnet-4` (anthropic, 200K): Balanced reasoning and fast multi-file edits
  - `opus-4` (anthropic, 200K): Deep architectural analysis and complex refactors
  - `codex-5` (openai, 256K): High-throughput patch synthesis and shell checks
  - `gemini-2.5-pro` (google, 1M): Long-context repository synthesis and planning
  - `deepseek-r1` (deepseek, 128K): DeepSeek reasoning model for multi-step debugging
  - `deepseek-v3` (deepseek, 128K): Fast DeepSeek coding and refactoring model
  - `qwen-2.5-coder:32b` (ollama, 128K): Offline local coding model via Ollama endpoint

### D. Global Modals & Keyboard Shortcuts
- `Ctrl+K`: Command Palette (switch sessions, toggle Blackbox, toggle panes, focus composer, stage diffs, toggle token meter, export session `.md`, open settings, shortcuts)
- `Ctrl+Shift+E`: Toggle Blackbox environment workspace
- `Ctrl+B`: Toggle left sidebar
- `Ctrl+J`: Toggle right inspector
- `Ctrl+/` or `?`: Keyboard shortcuts reference modal
- `Settings Modal`: `Workspace`, `Connections`, `Appearance`, `Permissions`, `Advanced` (JSON settings export, full workspace backup, reset defaults, erase local workspace)
