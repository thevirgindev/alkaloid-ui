use alkaloid_rt::permission::{ApprovalMode, PermissionDecision, ToolRequest};
use alkaloid_rt::session::{SessionId, SessionMeta, ThreadState};
use std::collections::BTreeMap;

pub const DEFAULT_MODEL_NAME: &str = "claude-sonnet-4";

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AgentMode {
    Plan,
    Build,
}

impl AgentMode {
    pub fn label(self) -> &'static str {
        match self {
            Self::Plan => "Plan",
            Self::Build => "Build",
        }
    }

    pub fn toggle(self) -> Self {
        match self {
            Self::Plan => Self::Build,
            Self::Build => Self::Plan,
        }
    }
}

#[derive(Clone, Debug)]
pub struct GooseExtItem {
    pub name: String,
    pub description: String,
    pub enabled: bool,
    pub tool_count: usize,
}

#[derive(Clone, Debug)]
pub struct SubagentItem {
    pub id: String,
    pub role: String,
    pub model: String,
    pub status: String,
    pub running: bool,
}

#[derive(Clone, Debug)]
pub struct ThreadRow {
    pub id: SessionId,
    pub title: String,
    pub provider: String,
    pub state: ThreadState,
    pub updated_label: String,
    pub repo: String,
    pub branch: String,
    pub model: String,
    pub token_count: u64,
    pub is_thinking: bool,
    pub has_running_tool: bool,
}

impl ThreadRow {
    pub fn from_session(session: &SessionMeta) -> Self {
        let repo = session
            .cwd
            .rsplit(['/', '\\'])
            .find(|segment| !segment.is_empty())
            .unwrap_or("workspace")
            .to_owned();

        Self {
            id: session.id.clone(),
            title: format!("{} · {}", session.provider_id, repo),
            provider: session.provider_id.clone(),
            state: session.state.clone(),
            updated_label: "now".into(),
            repo,
            branch: "local".into(),
            model: DEFAULT_MODEL_NAME.into(),
            token_count: 0,
            is_thinking: false,
            has_running_tool: false,
        }
    }

    pub fn short_id(&self) -> String {
        let raw = self.id.to_string();
        raw.chars().take(7).collect()
    }
}

#[derive(Debug, Default)]
pub struct ThreadStore {
    rows: BTreeMap<SessionId, ThreadRow>,
    order: Vec<SessionId>,
}

impl ThreadStore {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn upsert(&mut self, session: &SessionMeta) {
        let id = session.id.clone();
        if !self.order.contains(&id) {
            self.order.push(id.clone());
        }
        self.rows.insert(id, ThreadRow::from_session(session));
    }

    pub fn insert_row(&mut self, row: ThreadRow) {
        let id = row.id.clone();
        if !self.order.contains(&id) {
            self.order.push(id.clone());
        }
        self.rows.insert(id, row);
    }

    pub fn remove(&mut self, id: &SessionId) {
        self.rows.remove(id);
        self.order.retain(|existing| existing != id);
    }

    pub fn get(&self, id: &SessionId) -> Option<&ThreadRow> {
        self.rows.get(id)
    }

    pub fn get_mut(&mut self, id: &SessionId) -> Option<&mut ThreadRow> {
        self.rows.get_mut(id)
    }

    pub fn rename(&mut self, id: &SessionId, title: impl Into<String>) -> bool {
        let title = title.into();
        let trimmed = title.trim();
        if trimmed.is_empty() {
            return false;
        }
        if let Some(row) = self.rows.get_mut(id) {
            row.title = trimmed.to_owned();
            return true;
        }
        false
    }

    pub fn rows_for(&self, state: &ThreadState) -> Vec<ThreadRow> {
        self.order
            .iter()
            .filter_map(|id| self.rows.get(id))
            .filter(|row| row.state == *state)
            .cloned()
            .collect()
    }

    pub fn all(&self) -> Vec<ThreadRow> {
        self.order
            .iter()
            .filter_map(|id| self.rows.get(id))
            .cloned()
            .collect()
    }

    pub fn visual_order(&self) -> Vec<ThreadRow> {
        let groups = [
            ThreadState::Pinned,
            ThreadState::Active,
            ThreadState::Working,
            ThreadState::Settled,
            ThreadState::Snoozed,
        ];
        let mut out = Vec::new();
        for state in groups {
            out.extend(self.rows_for(&state));
        }
        out
    }
}

#[derive(Clone, Debug, Default)]
pub struct ComposerState {
    pub text: String,
    pub chips: Vec<String>,
    pub approval_mode: String,
    pub queued: Vec<String>,
}

impl ComposerState {
    pub fn new() -> Self {
        Self {
            text: String::new(),
            chips: Vec::new(),
            approval_mode: "supervised".into(),
            queued: Vec::new(),
        }
    }

    pub fn set_text(&mut self, text: impl Into<String>) {
        self.text = text.into();
    }

    pub fn attach_chip(&mut self, chip: impl Into<String>) {
        let chip = chip.into();
        if !self.chips.contains(&chip) {
            self.chips.push(chip);
        }
    }

    pub fn remove_chip(&mut self, chip: &str) {
        self.chips.retain(|existing| existing != chip);
    }

    pub fn queue(&mut self, text: impl Into<String>) {
        self.queued.push(text.into());
    }

    pub fn take(&mut self) -> String {
        let mut out = std::mem::take(&mut self.text);
        for chip in self.chips.drain(..) {
            out.push('\n');
            out.push_str(&chip);
        }
        out
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MessageRole {
    You,
    Agent,
}

#[derive(Clone, Debug)]
pub struct ChatMessage {
    pub id: String,
    pub role: MessageRole,
    pub body: String,
    pub timestamp: String,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ToolStatus {
    Running,
    Done,
    Error,
}

#[derive(Clone, Debug)]
pub struct ToolCallItem {
    pub id: String,
    pub tool_name: String,
    pub target_path: String,
    pub status: ToolStatus,
    pub duration_label: String,
    pub args: String,
    pub output: String,
    pub expanded: bool,
}

#[derive(Clone, Debug)]
pub struct PendingPermission {
    pub id: String,
    pub request: ToolRequest,
    pub decision: Option<PermissionDecision>,
}

#[derive(Clone, Debug)]
pub enum StreamEntry {
    Message(ChatMessage),
    ToolCall(ToolCallItem),
    Permission(PendingPermission),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DiffLineKind {
    Context,
    Add,
    Delete,
}

#[derive(Clone, Debug)]
pub struct DiffLine {
    pub old_line: Option<usize>,
    pub new_line: Option<usize>,
    pub kind: DiffLineKind,
    pub text: String,
}

#[derive(Clone, Debug)]
pub struct DiffComment {
    pub id: String,
    pub line_index: usize,
    pub line_number: usize,
    pub author: String,
    pub body: String,
}

#[derive(Clone, Debug)]
pub struct DiffHunk {
    pub id: String,
    pub file_path: String,
    pub header: String,
    pub lines: Vec<DiffLine>,
    pub comments: Vec<DiffComment>,
}

#[derive(Clone, Debug)]
pub struct TerminalLine {
    pub id: usize,
    pub is_input: bool,
    pub text: String,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RightTab {
    Tools,
    Diff,
    Terminal,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum FocusPane {
    Sidebar,
    Main,
    RightPanel,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum BackendStatus {
    Connected,
    Disconnected { reason: String },
}

#[derive(Clone, Debug)]
pub enum PaletteAction {
    SwitchThread {
        id: SessionId,
        label: String,
        detail: String,
    },
    TogglePanel,
    ToggleSidebar,
    FocusComposer,
    NewThread,
}

impl PaletteAction {
    pub fn title(&self) -> String {
        match self {
            Self::SwitchThread { label, .. } => format!("Switch session: {label}"),
            Self::TogglePanel => "Toggle right panel".into(),
            Self::ToggleSidebar => "Toggle sidebar".into(),
            Self::FocusComposer => "Focus composer".into(),
            Self::NewThread => "New session".into(),
        }
    }

    pub fn subtitle(&self) -> String {
        match self {
            Self::SwitchThread { detail, .. } => detail.clone(),
            Self::TogglePanel => "Ctrl+J".into(),
            Self::ToggleSidebar => "Ctrl+B".into(),
            Self::FocusComposer => "Tab".into(),
            Self::NewThread => "Create a new session".into(),
        }
    }
}

pub fn approval_mode_label(mode: ApprovalMode) -> &'static str {
    match mode {
        ApprovalMode::Supervised => "Supervised",
        ApprovalMode::AutoAcceptEdits => "Auto-accept edits",
        ApprovalMode::Auto => "Auto",
        ApprovalMode::FullAccess => "Full access",
    }
}

pub fn next_approval_mode(mode: ApprovalMode) -> ApprovalMode {
    match mode {
        ApprovalMode::Supervised => ApprovalMode::AutoAcceptEdits,
        ApprovalMode::AutoAcceptEdits => ApprovalMode::Auto,
        ApprovalMode::Auto => ApprovalMode::FullAccess,
        ApprovalMode::FullAccess => ApprovalMode::Supervised,
    }
}

pub fn format_tokens(tokens: u64) -> String {
    if tokens >= 1_000_000 {
        format!("{:.1}M tok", tokens as f64 / 1_000_000.0)
    } else if tokens >= 1_000 {
        format!("{:.1}k tok", tokens as f64 / 1_000.0)
    } else {
        format!("{tokens} tok")
    }
}

pub fn parse_unified_diff(raw: &str) -> Vec<DiffHunk> {
    let mut hunks = Vec::new();
    let mut current_file = String::new();
    let mut current_hunk: Option<DiffHunk> = None;
    let mut old_ln = 0usize;
    let mut new_ln = 0usize;
    let mut seq = 0usize;

    for line in raw.lines() {
        if let Some(rest) = line.strip_prefix("+++ b/") {
            current_file = rest.to_owned();
        } else if line.starts_with("@@ ") {
            if let Some(h) = current_hunk.take() {
                hunks.push(h);
            }
            seq += 1;
            let (o, n) = parse_hunk_offsets(line);
            old_ln = o;
            new_ln = n;
            current_hunk = Some(DiffHunk {
                id: format!("hunk-{seq}"),
                file_path: if current_file.is_empty() {
                    "workspace".into()
                } else {
                    current_file.clone()
                },
                header: line.to_owned(),
                lines: Vec::new(),
                comments: Vec::new(),
            });
        } else if let Some(hunk) = current_hunk.as_mut() {
            if let Some(added) = line.strip_prefix('+') {
                if !line.starts_with("+++") {
                    hunk.lines.push(DiffLine {
                        old_line: None,
                        new_line: Some(new_ln),
                        kind: DiffLineKind::Add,
                        text: added.to_owned(),
                    });
                    new_ln += 1;
                }
            } else if let Some(deleted) = line.strip_prefix('-') {
                if !line.starts_with("---") {
                    hunk.lines.push(DiffLine {
                        old_line: Some(old_ln),
                        new_line: None,
                        kind: DiffLineKind::Delete,
                        text: deleted.to_owned(),
                    });
                    old_ln += 1;
                }
            } else if let Some(ctx) = line.strip_prefix(' ') {
                hunk.lines.push(DiffLine {
                    old_line: Some(old_ln),
                    new_line: Some(new_ln),
                    kind: DiffLineKind::Context,
                    text: ctx.to_owned(),
                });
                old_ln += 1;
                new_ln += 1;
            }
        }
    }

    if let Some(h) = current_hunk {
        hunks.push(h);
    }
    hunks
}

fn parse_hunk_offsets(header: &str) -> (usize, usize) {
    let mut old_start = 1usize;
    let mut new_start = 1usize;
    for part in header.split_whitespace() {
        if let Some(rest) = part.strip_prefix('-') {
            if let Some(num) = rest.split(',').next().and_then(|s| s.parse().ok()) {
                old_start = num;
            }
        } else if let Some(rest) = part.strip_prefix('+') {
            if let Some(num) = rest.split(',').next().and_then(|s| s.parse().ok()) {
                new_start = num;
            }
        }
    }
    (old_start, new_start)
}

#[derive(Clone, Debug)]
pub struct ThreadData {
    pub entries: Vec<StreamEntry>,
    pub diff_hunks: Vec<DiffHunk>,
    pub terminal_lines: Vec<TerminalLine>,
    pub is_thinking: bool,
    pub backend_status: BackendStatus,
}

pub struct SampleSession {
    pub threads: Vec<ThreadRow>,
    pub thread_data: BTreeMap<SessionId, ThreadData>,
    pub goose_extensions: Vec<GooseExtItem>,
    pub subagents: Vec<SubagentItem>,
}

pub fn initial_session(repo: &str, branch: &str, diff_hunks: Vec<DiffHunk>) -> SampleSession {
    let id: SessionId = "local-0001".parse().expect("valid session id");

    let threads = vec![ThreadRow {
        id: id.clone(),
        title: "Workspace session".into(),
        provider: "Goose".into(),
        state: ThreadState::Active,
        updated_label: "now".into(),
        repo: repo.to_owned(),
        branch: branch.to_owned(),
        model: DEFAULT_MODEL_NAME.into(),
        token_count: 0,
        is_thinking: false,
        has_running_tool: false,
    }];

    let mut thread_data = BTreeMap::new();
    thread_data.insert(
        id,
        ThreadData {
            is_thinking: false,
            backend_status: BackendStatus::Connected,
            entries: Vec::new(),
            diff_hunks,
            terminal_lines: Vec::new(),
        },
    );

    let goose_extensions = vec![
        GooseExtItem {
            name: "summon".into(),
            description: "Spawn isolated subagent".into(),
            enabled: true,
            tool_count: 4,
        },
        GooseExtItem {
            name: "todo".into(),
            description: "Task list across turns".into(),
            enabled: true,
            tool_count: 3,
        },
        GooseExtItem {
            name: "analyze".into(),
            description: "Symbol & call-graph lookup".into(),
            enabled: true,
            tool_count: 6,
        },
        GooseExtItem {
            name: "memory".into(),
            description: "MCP knowledge graph".into(),
            enabled: true,
            tool_count: 9,
        },
        GooseExtItem {
            name: "filesystem".into(),
            description: "Workspace read/write".into(),
            enabled: true,
            tool_count: 11,
        },
    ];

    SampleSession {
        threads,
        thread_data,
        goose_extensions,
        subagents: Vec::new(),
    }
}
