import {
  AllowRule,
  DEFAULT_MODEL_NAME,
  DiffHunk,
  RepoConfig,
  ThreadData,
  ThreadRow,
  parseUnifiedDiff,
} from './types';

export const REPO_WORKSPACE_FILES: Record<string, string[]> = {
  alkaloid: [
    'crates/alkaloid-app/src/acp_driver.rs',
    'crates/alkaloid-app/src/main.rs',
    'crates/alkaloid-rt/src/mcp.rs',
    'crates/alkaloid-rt/src/permission.rs',
    'crates/alkaloid-rt/src/session.rs',
    'src/views/conversation_stream.rs',
    'src/views/diff_panel.rs',
    'src/widgets/composer.rs',
    'Cargo.toml',
    'tokens.json',
  ],
  'alkaloid-rt': [
    'src/lib.rs',
    'src/mcp.rs',
    'src/permission.rs',
    'src/policy_cache.rs',
    'src/session.rs',
    'src/worktree.rs',
    'tests/worktree_isolation.rs',
    'Cargo.toml',
    'README.md',
  ],
};

export const WORKSPACE_FILES = REPO_WORKSPACE_FILES.alkaloid;

export function getWorkspaceFiles(
  repo: string,
  customFiles?: Record<string, Record<string, string>>,
): string[] {
  const base = REPO_WORKSPACE_FILES[repo] ?? [
    'src/main.ts',
    'src/config.ts',
    'src/lib/index.ts',
    'tests/smoke.test.ts',
    'package.json',
    'README.md',
  ];
  const extra = Object.keys(customFiles?.[repo] ?? {});
  if (extra.length === 0) return base;
  return Array.from(new Set([...base, ...extra]));
}

export const WORKSPACE_FILE_CONTENTS: Record<string, string> = {
  'crates/alkaloid-app/src/acp_driver.rs': `use alkaloid_rt::{PermissionRequest, SessionUpdate};

pub struct AcpDriver {
    active_session: String,
}

impl AcpDriver {
    pub fn handle_session_update(&mut self, update: SessionUpdate) {
        match update {
            SessionUpdate::MessageChunk(chunk) => self.append_markdown(chunk.text),
            SessionUpdate::ToolCall(call) => {
                self.emit_tool_block(call.id, call.name, call.args);
            }
            SessionUpdate::ToolCallUpdate(delta) => {
                self.update_tool_block(delta.id, delta.status, delta.output);
            }
            SessionUpdate::PermissionRequest(req) => {
                self.push_permission_card(req.id, req.tool, req.target);
            }
            _ => {}
        }
    }
}`,
  'crates/alkaloid-app/src/main.rs': `use alkaloid_rt::{McpRegistry, SessionState};

fn main() {
    let session = SessionState::new("alkaloid", "main");
    let registry = McpRegistry::discover();
    println!("Booting Alkaloid on {} ({} MCP extensions)", session.active_branch, registry.len());
}`,
  'crates/alkaloid-rt/src/permission.rs': `#[derive(Clone, Copy, PartialEq, Eq)]
pub enum ApprovalMode {
    Supervised,
    AutoAcceptEdits,
    Auto,
    FullAccess,
}

pub struct AllowRule {
    pub tool_name: String,
    pub pattern: String,
}

pub fn check_policy(mode: ApprovalMode, rules: &[AllowRule], tool: &str, target: &str) -> bool {
    match mode {
        ApprovalMode::Auto | ApprovalMode::FullAccess => true,
        ApprovalMode::AutoAcceptEdits if tool != "bash" => true,
        _ => rules.iter().any(|r| r.tool_name == tool && target.starts_with(&r.pattern)),
    }
}`,
  'crates/alkaloid-rt/src/session.rs': `pub struct SessionState {
    pub id: String,
    pub repo: String,
    pub active_branch: String,
    pub branches: Vec<String>,
}

impl SessionState {
    pub fn checkout_branch(&mut self, branch: &str) {
        if !self.branches.iter().any(|b| b == branch) {
            self.branches.push(branch.to_string());
        }
        self.active_branch = branch.to_string();
    }
}`,
  'crates/alkaloid-rt/src/mcp.rs': `use serde_json::json;

pub struct McpRegistry {
    extensions: Vec<McpExtension>,
}

impl McpRegistry {
    pub fn acp_servers_json(&self) -> serde_json::Value {
        let active: Vec<_> = self
            .enabled_extensions()
            .map(|ext| json!({ "name": ext.name, "tools": ext.tool_count }))
            .collect();
        json!(active)
    }
}`,
  'src/views/conversation_stream.rs': `pub struct ConversationStream {
    pub thread_id: Option<String>,
    pub scroll_locked: bool,
}

impl ConversationStream {
    pub fn max_stream_width() -> f32 {
        740.0
    }
}`,
  'src/views/diff_panel.rs': `pub struct DiffPanel {
    pub show_line_numbers: bool,
    pub compare_base: Option<String>,
}

impl DiffPanel {
    pub fn gutter_width_px() -> f32 {
        36.0
    }
}`,
  'src/widgets/composer.rs': `pub struct Composer {
    pub mode: AgentMode,
    pub draft: String,
    pub attached_chips: Vec<String>,
}

impl Composer {
    pub fn attach_chip(&mut self, path: String) {
        if !self.attached_chips.contains(&path) {
            self.attached_chips.push(path);
        }
    }
}`,
  'Cargo.toml': `[workspace]
members = [
    "crates/alkaloid-app",
    "crates/alkaloid-rt",
]
resolver = "2"

[workspace.package]
version = "0.4.2"
edition = "2024"`,
  'tokens.json': `{
  "name": "alkaloid-ui",
  "colors": {
    "shell": "#09090B",
    "pane": "#0D0D10",
    "surface": "#131317",
    "hairline": "#1A1A20",
    "border_strong": "#272730"
  },
  "layout": {
    "sidebar_width": 260,
    "right_panel_width": 380,
    "titlebar_height": 32
  }
}`,
  'src/lib.rs': `pub mod mcp;
pub mod permission;
pub mod policy_cache;
pub mod session;
pub mod worktree;

pub use permission::{AllowRule, ApprovalMode, check_policy};
pub use session::SessionState;`,
  'src/policy_cache.rs': `use std::collections::HashMap;

pub struct PolicyCache {
    decisions: HashMap<String, bool>,
}

impl PolicyCache {
    pub fn lookup(&self, key: &str) -> Option<bool> {
        self.decisions.get(key).copied()
    }
}`,
  'src/worktree.rs': `pub struct WorktreeMount {
    pub repo: String,
    pub branch: String,
    pub read_only: bool,
}

impl WorktreeMount {
    pub fn supervised(repo: &str, branch: &str) -> Self {
        Self { repo: repo.into(), branch: branch.into(), read_only: true }
    }
}`,
  'tests/worktree_isolation.rs': `#[test]
fn supervised_worktree_is_read_only() {
    let mount = alkaloid_rt::worktree::WorktreeMount::supervised("alkaloid-rt", "feat/worktree");
    assert!(mount.read_only);
    assert_eq!(mount.branch, "feat/worktree");
}`,
  'README.md': `# alkaloid-rt

Core runtime crate providing permission guards, MCP extension registry, and isolated git worktree mounts.`,
};

export function getWorkspaceFilePreview(
  filePath: string,
  repo: string,
  customFiles?: Record<string, Record<string, string>>,
): string {
  const customContent = customFiles?.[repo]?.[filePath];
  if (typeof customContent === 'string') {
    return customContent;
  }
  const repoSpecific: Record<string, Record<string, string>> = {
    'alkaloid-rt': {
      'src/permission.rs': WORKSPACE_FILE_CONTENTS['crates/alkaloid-rt/src/permission.rs'],
      'src/session.rs': WORKSPACE_FILE_CONTENTS['crates/alkaloid-rt/src/session.rs'],
      'src/mcp.rs': WORKSPACE_FILE_CONTENTS['crates/alkaloid-rt/src/mcp.rs'],
      'Cargo.toml': `[package]\nname = "alkaloid-rt"\nversion = "0.4.2"\nedition = "2024"\n\n[dependencies]\nserde_json = "1.0"`,
    },
  };
  if (repoSpecific[repo]?.[filePath]) {
    return repoSpecific[repo][filePath];
  }
  if (WORKSPACE_FILE_CONTENTS[filePath]) {
    return WORKSPACE_FILE_CONTENTS[filePath];
  }
  if (filePath === 'package.json') {
    return `{\n  "name": "${repo}",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build"\n  }\n}`;
  }
  if (filePath === 'README.md') {
    return `# ${repo}\n\nWorkspace repository managed inside Alkaloid.`;
  }
  return `// ${repo}/${filePath}\nexport function initializeWorkspace(): string {\n  return '${repo}';\n}`;
}

export function buildSimulatedEditHunk(filePath: string, prompt: string): DiffHunk {
  const snippet = prompt.trim().slice(0, 44).replace(/"/g, "'") || 'update handler';
  const raw = `--- a/${filePath}
+++ b/${filePath}
@@ -18,6 +18,9 @@
     // Target: ${filePath}
-    let legacy_state = false;
+    // Applied: ${snippet}
+    let updated_state = true;
+    self.notify_workbench();
 }`;
  const parsed = parseUnifiedDiff(raw);
  const first = parsed[0];
  return {
    id: `hunk-edit-${Date.now()}`,
    filePath,
    header: first?.header ?? '@@ -18,6 +18,9 @@',
    lines: first?.lines ?? [],
    comments: [],
    staged: false,
  };
}

export const SLASH_COMMANDS = [
  { label: '/plan', detail: 'Switch agent to Plan mode', insertText: '/plan ' },
  { label: '/build', detail: 'Switch agent to Build mode', insertText: '/build ' },
  { label: '/run', detail: 'Execute a shell command in workspace', insertText: '/run ' },
  { label: '/diff', detail: 'Open unstaged workspace diff', insertText: '/diff' },
  { label: '/clear', detail: 'Clear current conversation stream', insertText: '/clear' },
];

export const INITIAL_REPOS: RepoConfig[] = [
  { name: 'alkaloid', cwd: '/workspace/alkaloid', defaultBranch: 'main' },
  { name: 'alkaloid-rt', cwd: '/workspace/alkaloid-rt', defaultBranch: 'main' },
];

export const INITIAL_REPO_BRANCHES: Record<string, string[]> = {
  alkaloid: ['main', 'feat/tokens', 'feat/diff-comments', 'fix/acp-stream'],
  'alkaloid-rt': ['main', 'feat/worktree', 'feat/policy-cache'],
};

export const SAMPLE_DIFF_RAW = `--- a/crates/alkaloid-app/src/acp_driver.rs
+++ b/crates/alkaloid-app/src/acp_driver.rs
@@ -112,8 +112,15 @@ impl AcpDriver {
     pub fn handle_session_update(&mut self, update: SessionUpdate) {
         match update {
             SessionUpdate::MessageChunk(chunk) => self.append_markdown(chunk.text),
-            SessionUpdate::ToolCall(_) => {
-                tracing::debug!("tool call update ignored");
+            SessionUpdate::ToolCall(call) => {
+                self.emit_tool_block(call.id, call.name, call.args);
+            }
+            SessionUpdate::ToolCallUpdate(delta) => {
+                self.update_tool_block(delta.id, delta.status, delta.output);
+            }
+            SessionUpdate::PermissionRequest(req) => {
+                self.push_permission_card(req.id, req.tool, req.target);
             }
             _ => {}
         }
--- a/crates/alkaloid-rt/src/mcp.rs
+++ b/crates/alkaloid-rt/src/mcp.rs
@@ -44,4 +44,7 @@ impl McpRegistry {
     pub fn acp_servers_json(&self) -> serde_json::Value {
-        serde_json::json!([])
+        let active: Vec<_> = self.enabled_extensions()
+            .map(|ext| serde_json::json!({ "name": ext.name, "tools": ext.tool_count }))
+            .collect();
+        serde_json::json!(active)
     }
 }`;

export function buildBranchComparisonDiff(
  repo: string,
  baseBranch: string,
  targetBranch: string,
): DiffHunk[] {
  if (baseBranch === targetBranch) return [];
  if (targetBranch.includes('token') || baseBranch.includes('token')) {
    return parseUnifiedDiff(`--- a/tokens.json
+++ b/tokens.json
@@ -12,6 +12,8 @@
   "layout": {
     "sidebar_width": 260,
-    "right_panel_width": 348,
+    "right_panel_width": 380,
+    "titlebar_height": 34,
+    "panel_transition_ms": 200
   }
 }`);
  }
  if (targetBranch.includes('worktree') || repo === 'alkaloid-rt') {
    return parseUnifiedDiff(`--- a/crates/alkaloid-rt/src/permission.rs
+++ b/crates/alkaloid-rt/src/permission.rs
@@ -28,6 +28,9 @@ impl PermissionGuard {
     pub fn check_worktree(&self, branch: &str) -> PolicyDecision {
-        PolicyDecision::Ask
+        match self.rules.get(branch) {
+            Some(rule) if rule.always_allow => PolicyDecision::Allow,
+            _ => PolicyDecision::Ask,
+        }
     }
 }`);
  }
  return parseUnifiedDiff(`--- a/crates/alkaloid-rt/src/session.rs
+++ b/crates/alkaloid-rt/src/session.rs
@@ -64,5 +64,9 @@ impl SessionState {
     pub fn checkout_branch(&mut self, branch: &str) {
-        self.active_branch = branch.to_string();
+        if !self.branches.iter().any(|b| b == branch) {
+            self.branches.push(branch.to_string());
+        }
+        self.active_branch = branch.to_string();
+        self.touch();
     }
 }`);
}

export const INITIAL_ALLOW_RULES: AllowRule[] = [
  {
    id: 'rule-read-crates',
    toolName: 'read_file',
    pattern: 'crates/**',
    createdAt: '08:50',
  },
  {
    id: 'rule-git-status',
    toolName: 'bash',
    pattern: 'git status',
    createdAt: '08:52',
  },
];

export function createInitialSessions(): {
  threads: ThreadRow[];
  threadData: Record<string, ThreadData>;
} {
  const threads: ThreadRow[] = [
    {
      id: 'local-0001',
      title: 'ACP tool call wiring',
      state: 'active',
      updatedLabel: 'now',
      repo: 'alkaloid',
      branch: 'main',
      branches: [...INITIAL_REPO_BRANCHES.alkaloid],
      model: DEFAULT_MODEL_NAME,
      tokenCount: 14300,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: 'local-0002',
      title: 'Workspace session',
      state: 'active',
      updatedLabel: '12m',
      repo: 'alkaloid',
      branch: 'fix/acp-stream',
      branches: [...INITIAL_REPO_BRANCHES.alkaloid],
      model: DEFAULT_MODEL_NAME,
      tokenCount: 0,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: 'local-0005',
      title: 'Worktree permission policy',
      state: 'active',
      updatedLabel: '1h',
      repo: 'alkaloid-rt',
      branch: 'feat/worktree',
      branches: [...INITIAL_REPO_BRANCHES['alkaloid-rt']],
      model: 'opus-4',
      tokenCount: 6100,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: 'local-0003',
      title: 'GPUI theme token audit',
      state: 'settled',
      updatedLabel: '2h',
      repo: 'alkaloid',
      branch: 'feat/tokens',
      branches: [...INITIAL_REPO_BRANCHES.alkaloid],
      model: 'opus-4',
      tokenCount: 8420,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: 'local-0004',
      title: 'Diff gutter inline review notes',
      state: 'settled',
      updatedLabel: '1d',
      repo: 'alkaloid',
      branch: 'feat/diff-comments',
      branches: [...INITIAL_REPO_BRANCHES.alkaloid],
      model: DEFAULT_MODEL_NAME,
      tokenCount: 22100,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
  ];

  const threadData: Record<string, ThreadData> = {
    'local-0001': {
      isThinking: false,
      backendStatus: { status: 'connected' },
      diffHunks: parseUnifiedDiff(SAMPLE_DIFF_RAW),
      terminalLines: [
        { id: 1, isInput: true, text: 'cargo clean -p alkaloid-app; cargo check -p alkaloid-app' },
        { id: 2, isInput: false, text: '    Removed 246 files, 1.6GiB total' },
        {
          id: 3,
          isInput: false,
          text: '    Compiling alkaloid-app v0.1.0 (/workspace/alkaloid/crates/alkaloid-app)',
        },
        {
          id: 4,
          isInput: false,
          text: '    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.42s',
        },
      ],
      entries: [
        {
          kind: 'message',
          message: {
            id: 'msg-101',
            role: 'you',
            body: 'Wire SessionUpdate::ToolCall and permission requests in acp_driver.rs.',
            timestamp: '08:54',
          },
        },
        {
          kind: 'thought',
          thought: {
            id: 'th-101',
            durationLabel: '2s',
            summary:
              'Inspected AcpDriver::handle_session_update in acp_driver.rs and McpRegistry::acp_servers_json in mcp.rs. Mapped ToolCall, ToolCallUpdate, and PermissionRequest variants to stream blocks.',
            expanded: false,
          },
        },
        {
          kind: 'tool-call',
          item: {
            id: 'tc-201',
            toolName: 'read_file',
            targetPath: 'crates/alkaloid-app/src/acp_driver.rs',
            status: 'done',
            durationLabel: '38ms',
            args: '{"path":"crates/alkaloid-app/src/acp_driver.rs","line_range":[108,132]}',
            output:
              '112: impl AcpDriver {\n113:   pub fn handle_session_update(&mut self, update: SessionUpdate) {\n114:     match update {\n115:       SessionUpdate::MessageChunk(chunk) => self.append_markdown(chunk.text),\n116:       SessionUpdate::ToolCall(_) => tracing::debug!("tool call update ignored"),',
            expanded: false,
          },
        },
        {
          kind: 'tool-call',
          item: {
            id: 'tc-202',
            toolName: 'edit_file',
            targetPath: 'crates/alkaloid-app/src/acp_driver.rs',
            status: 'done',
            durationLabel: '64ms',
            args: '{"path":"crates/alkaloid-app/src/acp_driver.rs","hunks":1}',
            output:
              'Applied 1 hunk (+9 -3 lines). Updated ToolCall, ToolCallUpdate, and PermissionRequest arms.',
            expanded: false,
          },
        },
        {
          kind: 'message',
          message: {
            id: 'msg-102',
            role: 'agent',
            body: `Wired \`SessionUpdate::ToolCall\`, \`ToolCallUpdate\`, and \`PermissionRequest\` in \`acp_driver.rs\`, and serialized active MCP tools in \`McpRegistry::acp_servers_json()\`.

\`\`\`rust
SessionUpdate::ToolCall(call) => {
    self.emit_tool_block(call.id, call.name, call.args);
}
SessionUpdate::PermissionRequest(req) => {
    self.push_permission_card(req.id, req.tool, req.target);
}
\`\`\`

Ready to run \`cargo check -p alkaloid-app\` to verify compilation before staging.`,
            timestamp: '11m ago',
          },
        },
        {
          kind: 'permission',
          permission: {
            id: 'perm-301',
            request: {
              toolName: 'bash',
              rawCommand: 'cargo check -p alkaloid-app',
            },
            decision: null,
          },
        },
      ],
    },
    'local-0002': {
      isThinking: false,
      backendStatus: { status: 'connected' },
      diffHunks: [],
      terminalLines: [
        { id: 1, isInput: true, text: 'pwd' },
        { id: 2, isInput: false, text: '/workspace/alkaloid' },
      ],
      entries: [],
    },
    'local-0005': {
      isThinking: false,
      backendStatus: { status: 'connected' },
      diffHunks: [],
      terminalLines: [],
      entries: [
        {
          kind: 'message',
          message: {
            id: 'msg-501',
            role: 'you',
            body: 'Review worktree isolation flags for ACP subagents.',
            timestamp: '1h ago',
          },
        },
        {
          kind: 'message',
          message: {
            id: 'msg-502',
            role: 'agent',
            body: 'Subagents spawned under `ApprovalMode::Supervised` inherit read-only worktree mounts unless explicitly granted write scope.',
            timestamp: '1h ago',
          },
        },
      ],
    },
    'local-0003': {
      isThinking: false,
      backendStatus: { status: 'connected' },
      diffHunks: [],
      terminalLines: [],
      entries: [
        {
          kind: 'message',
          message: {
            id: 'msg-301',
            role: 'you',
            body: 'Verify all colors in theme.rs match tokens.json.',
            timestamp: '2h ago',
          },
        },
        {
          kind: 'message',
          message: {
            id: 'msg-302',
            role: 'agent',
            body: 'All 19 tokens in `tokens.json` (`#0B0B0D` sidebar through `#F09A9E` diff_del_fg) are synced with `theme.rs`.',
            timestamp: '2h ago',
          },
        },
      ],
    },
    'local-0004': {
      isThinking: false,
      backendStatus: { status: 'connected' },
      diffHunks: [],
      terminalLines: [],
      entries: [
        {
          kind: 'message',
          message: {
            id: 'msg-401',
            role: 'you',
            body: 'Add 36px clickable line gutter comments to DiffPanel.',
            timestamp: '1d ago',
          },
        },
        {
          kind: 'message',
          message: {
            id: 'msg-402',
            role: 'agent',
            body: 'Added inline comment composer on gutter click and `Send to prompt` batching in `diff_panel.rs`.',
            timestamp: '1d ago',
          },
        },
      ],
    },
  };

  return { threads, threadData };
}
