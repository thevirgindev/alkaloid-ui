import {
  AgentMode,
  AllowRule,
  ApprovalMode,
  CommitRecord,
  ConnectionStatus,
  DiffHunk,
  DiffLine,
  ModelConnection,
  ModelDescriptor,
  PROVIDER_COLORS,
  ProviderId,
  ReasoningEffort,
  RepoConfig,
  RightTab,
  SettledPreferences,
  StreamEntry,
  ThreadData,
  ThreadRow,
} from './types';
import {
  AppNotification,
  AssetInterceptionRule,
  BlackboxState,
  EnvironmentTask,
  HttpMethod,
  SecurityFinding,
  SystemLogEntry,
  TrackedAsset,
  TrafficFlow,
} from './blackboxTypes';

export type GitFileBadge = 'M' | 'S';

export type WorkspaceTreeNode =
  | {
      kind: 'dir';
      name: string;
      path: string;
      children: WorkspaceTreeNode[];
      fileCount: number;
      gitState: GitFileBadge | null;
    }
  | {
      kind: 'file';
      name: string;
      path: string;
      gitState: GitFileBadge | null;
    };

interface MutableDirNode {
  name: string;
  path: string;
  dirs: Map<string, MutableDirNode>;
  files: Array<{ name: string; path: string; gitState: GitFileBadge | null }>;
}

function finalizeTree(node: MutableDirNode): {
  nodes: WorkspaceTreeNode[];
  fileCount: number;
  gitState: GitFileBadge | null;
} {
  const dirChildren: WorkspaceTreeNode[] = [];
  let totalFiles = node.files.length;
  let hasModified = false;
  let hasStaged = false;

  const sortedDirs = Array.from(node.dirs.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const childDir of sortedDirs) {
    const built = finalizeTree(childDir);
    totalFiles += built.fileCount;
    if (built.gitState === 'M') hasModified = true;
    if (built.gitState === 'S') hasStaged = true;
    dirChildren.push({
      kind: 'dir',
      name: childDir.name,
      path: childDir.path,
      children: built.nodes,
      fileCount: built.fileCount,
      gitState: built.gitState,
    });
  }

  const sortedFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name));
  const fileChildren: WorkspaceTreeNode[] = sortedFiles.map((f) => {
    if (f.gitState === 'M') hasModified = true;
    if (f.gitState === 'S') hasStaged = true;
    return {
      kind: 'file',
      name: f.name,
      path: f.path,
      gitState: f.gitState,
    };
  });

  const gitState: GitFileBadge | null = hasModified ? 'M' : hasStaged ? 'S' : null;
  return {
    nodes: [...dirChildren, ...fileChildren],
    fileCount: totalFiles,
    gitState,
  };
}

export function buildWorkspaceTree(
  files: string[],
  gitStateByPath: Map<string, GitFileBadge>,
): WorkspaceTreeNode[] {
  const root: MutableDirNode = {
    name: '',
    path: '',
    dirs: new Map(),
    files: [],
  };

  for (const filePath of files) {
    const parts = filePath.split('/').filter(Boolean);
    if (parts.length === 0) continue;
    let cursor = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i] ?? '';
      const dirPath = cursor.path ? `${cursor.path}/${seg}` : seg;
      let next = cursor.dirs.get(seg);
      if (!next) {
        next = { name: seg, path: dirPath, dirs: new Map(), files: [] };
        cursor.dirs.set(seg, next);
      }
      cursor = next;
    }
    const fileName = parts[parts.length - 1] ?? filePath;
    cursor.files.push({
      name: fileName,
      path: filePath,
      gitState: gitStateByPath.get(filePath) ?? null,
    });
  }

  return finalizeTree(root).nodes;
}

export function filterTreeNodes(
  nodes: WorkspaceTreeNode[],
  query: string,
): WorkspaceTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  const result: WorkspaceTreeNode[] = [];
  for (const node of nodes) {
    if (node.kind === 'file') {
      if (node.path.toLowerCase().includes(q)) {
        result.push(node);
      }
    } else {
      const filteredChildren = filterTreeNodes(node.children, q);
      if (filteredChildren.length > 0 || node.path.toLowerCase().includes(q)) {
        const childrenToUse =
          filteredChildren.length > 0 ? filteredChildren : node.children;
        result.push({
          ...node,
          children: childrenToUse,
        });
      }
    }
  }
  return result;
}

export function collectDirectoryPaths(nodes: WorkspaceTreeNode[]): string[] {
  const paths: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'dir') {
      paths.push(node.path);
      paths.push(...collectDirectoryPaths(node.children));
    }
  }
  return paths;
}

export function countTreeFiles(nodes: WorkspaceTreeNode[]): number {
  let count = 0;
  for (const node of nodes) {
    if (node.kind === 'file') {
      count += 1;
    } else {
      count += countTreeFiles(node.children);
    }
  }
  return count;
}

export function detectFileLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.rs')) return 'Rust';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'TypeScript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx')) return 'JavaScript';
  if (lower.endsWith('.json')) return 'JSON';
  if (lower.endsWith('.toml')) return 'TOML';
  if (lower.endsWith('.md')) return 'Markdown';
  if (lower.endsWith('.css')) return 'CSS';
  return 'Text';
}

export function sanitizeBranchName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._/-]/g, '')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '');
}

export function sanitizeRepoFilePath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .replace(/\.\.\//g, '')
    .replace(/[^a-zA-Z0-9._/-]/g, '');
}

export function filterThreads(threads: ThreadRow[], query: string): ThreadRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.repo.toLowerCase().includes(q) ||
      t.branch.toLowerCase().includes(q) ||
      (t.tags ?? []).some((tag) => tag.toLowerCase().includes(q)),
  );
}

export function normalizeSessionTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 24);
}

export function sortSettledThreads(
  rows: ThreadRow[],
  sortBy: SettledPreferences['sortBy'],
): ThreadRow[] {
  if (sortBy === 'title') {
    return [...rows].sort((a, b) => a.title.localeCompare(b.title));
  }
  return rows;
}

export function filterSettledThreads(
  rows: ThreadRow[],
  prefs: Pick<SettledPreferences, 'activeTagFilter' | 'sortBy'>,
): ThreadRow[] {
  const tag = prefs.activeTagFilter;
  const filtered = tag ? rows.filter((r) => (r.tags ?? []).includes(tag)) : rows;
  return sortSettledThreads(filtered, prefs.sortBy);
}

export function resolveSettledRowStyle(
  row: Pick<ThreadRow, 'settledHighlight' | 'settledDimTitle'>,
  prefs: Pick<SettledPreferences, 'highlightColor' | 'dimTitles'>,
): {
  highlightColor: SettledPreferences['highlightColor'];
  dimTitle: boolean;
  hasCustomHighlight: boolean;
  hasCustomDim: boolean;
} {
  const hasCustomHighlight = row.settledHighlight !== undefined;
  const hasCustomDim = row.settledDimTitle !== undefined;
  return {
    highlightColor: row.settledHighlight ?? prefs.highlightColor,
    dimTitle: row.settledDimTitle ?? prefs.dimTitles,
    hasCustomHighlight,
    hasCustomDim,
  };
}

export function buildEditedFileHunk(
  filePath: string,
  beforeText: string,
  afterText: string,
): DiffHunk | null {
  if (beforeText === afterText) return null;
  const oldLines = beforeText.split('\n');
  const newLines = afterText.split('\n');

  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1;
  }

  let oldEnd = oldLines.length - 1;
  let newEnd = newLines.length - 1;
  while (oldEnd >= prefix && newEnd >= prefix && oldLines[oldEnd] === newLines[newEnd]) {
    oldEnd -= 1;
    newEnd -= 1;
  }

  const contextStart = Math.max(0, prefix - 2);
  const contextAfter = Math.min(oldLines.length - 1, oldEnd + 2);
  const diffLines: DiffLine[] = [];

  for (let i = contextStart; i < prefix; i += 1) {
    diffLines.push({
      oldLine: i + 1,
      newLine: i + 1,
      kind: 'context',
      text: oldLines[i] ?? '',
    });
  }
  for (let i = prefix; i <= oldEnd; i += 1) {
    diffLines.push({
      oldLine: i + 1,
      newLine: null,
      kind: 'delete',
      text: oldLines[i] ?? '',
    });
  }
  for (let i = prefix; i <= newEnd; i += 1) {
    diffLines.push({
      oldLine: null,
      newLine: i + 1,
      kind: 'add',
      text: newLines[i] ?? '',
    });
  }
  const shift = newEnd - oldEnd;
  for (let i = oldEnd + 1; i <= contextAfter; i += 1) {
    diffLines.push({
      oldLine: i + 1,
      newLine: i + 1 + shift,
      kind: 'context',
      text: oldLines[i] ?? '',
    });
  }

  const oldStart = contextStart + 1;
  const oldSpan = contextAfter - contextStart + 1;
  const newSpan = Math.max(1, oldSpan + shift);

  return {
    id: `hunk-file-${Date.now()}-${Math.abs(filePath.length * 31)}`,
    filePath,
    header: `@@ -${oldStart},${Math.max(1, oldSpan)} +${oldStart},${newSpan} @@`,
    lines: diffLines,
    comments: [],
    staged: false,
  };
}

export function formatSessionMarkdown(
  thread: ThreadRow,
  data: ThreadData,
  commits: CommitRecord[],
): string {
  const parts: string[] = [
    `# ${thread.title}`,
    '',
    `- Repository: \`${thread.repo}\``,
    `- Branch: \`${thread.branch}\``,
    `- Model: \`${thread.model}\``,
    `- Tokens: ${thread.tokenCount.toLocaleString()}`,
    '',
    '## Conversation',
    '',
  ];

  if (data.entries.length === 0) {
    parts.push('_No messages recorded in this session yet._', '');
  } else {
    for (const entry of data.entries) {
      if (entry.kind === 'message') {
        const speaker = entry.message.role === 'you' ? 'User' : 'Alkaloid';
        parts.push(`### ${speaker} (${entry.message.timestamp})`, '', entry.message.body, '');
      } else if (entry.kind === 'tool-call') {
        parts.push(
          `- **${entry.item.toolName}** \`${entry.item.targetPath}\` (${entry.item.status}, ${entry.item.durationLabel})`,
        );
      }
    }
  }

  if (data.diffHunks.length > 0) {
    parts.push('', '## Modified Files', '');
    for (const hunk of data.diffHunks) {
      const adds = hunk.lines.filter((l) => l.kind === 'add').length;
      const dels = hunk.lines.filter((l) => l.kind === 'delete').length;
      parts.push(
        `- \`${hunk.filePath}\` (${hunk.staged ? 'staged' : 'unstaged'}, +${adds} -${dels})`,
      );
    }
  }

  const branchCommits = commits.filter(
    (c) => c.repo === thread.repo && c.branch === thread.branch,
  );
  if (branchCommits.length > 0) {
    parts.push('', '## Commits', '');
    for (const commit of branchCommits) {
      parts.push(`- \`${commit.timestamp}\` ${commit.message}`);
    }
  }

  return parts.join('\n').trimEnd() + '\n';
}

export interface ExportedUserSettings {
  version: 1;
  exportedAt: string;
  configuration: {
    defaultModel: string;
    agentMode: AgentMode;
    approvalMode: ApprovalMode;
    cwd: string;
    activeRepo: string;
    repos: RepoConfig[];
    allowRules: AllowRule[];
    sidebarOpen: boolean;
    rightPanelOpen: boolean;
    sidebarWidth: number;
    rightPanelWidth: number;
    activeRightTab: RightTab;
    showTokenUsage: boolean;
    autoOpenDiffOnEdit: boolean;
    autoFocusTerminalOnRun: boolean;
    showTimestamps: boolean;
    autoExpandTools: boolean;
    autoStageAgentEdits: boolean;
    streamDensity: 'comfortable' | 'compact';
    reasoningEffort?: ReasoningEffort;
    settledPreferences?: SettledPreferences;
    connections?: ModelConnection[];
    customModels?: ModelDescriptor[];
  };
}

export function buildSettingsExportPayload(
  config: ExportedUserSettings['configuration'],
  exportedAt = new Date().toISOString(),
): ExportedUserSettings {
  return {
    version: 1,
    exportedAt,
    configuration: {
      ...config,
      repos: config.repos.map((r) => ({ ...r })),
      allowRules: config.allowRules.map((rule) => ({ ...rule })),
      ...(config.connections
        ? { connections: config.connections.map((c) => ({ ...c })) }
        : {}),
      ...(config.customModels
        ? { customModels: config.customModels.map((m) => ({ ...m })) }
        : {}),
      ...(config.settledPreferences
        ? { settledPreferences: { ...config.settledPreferences } }
        : {}),
    },
  };
}

export const MIN_MAIN_PANE_WIDTH = 360;
export const PANE_CHROME_OVERHEAD = 20;

export interface PaneBounds {
  sidebarMin: number;
  sidebarMax: number;
  inspectorMin: number;
  inspectorMax: number;
}

export function clampSidebarDragWidth(
  clientX: number,
  viewportWidth: number,
  rightPanelOpen: boolean,
  rightPanelWidth: number,
  bounds: PaneBounds,
): number {
  const occupiedRight = rightPanelOpen ? rightPanelWidth : 0;
  const maxForMain = Math.max(
    bounds.sidebarMin,
    viewportWidth - occupiedRight - MIN_MAIN_PANE_WIDTH - PANE_CHROME_OVERHEAD,
  );
  const effectiveMax = Math.min(bounds.sidebarMax, maxForMain);
  return Math.round(Math.min(effectiveMax, Math.max(bounds.sidebarMin, clientX)));
}

export function clampInspectorDragWidth(
  clientX: number,
  viewportWidth: number,
  sidebarOpen: boolean,
  sidebarWidth: number,
  bounds: PaneBounds,
): number {
  const occupiedLeft = sidebarOpen ? sidebarWidth : 0;
  const maxForMain = Math.max(
    bounds.inspectorMin,
    viewportWidth - occupiedLeft - MIN_MAIN_PANE_WIDTH - PANE_CHROME_OVERHEAD,
  );
  const effectiveMax = Math.min(bounds.inspectorMax, maxForMain);
  const rawWidth = viewportWidth - clientX;
  return Math.round(Math.min(effectiveMax, Math.max(bounds.inspectorMin, rawWidth)));
}

export function resolvePaneWidths(params: {
  viewportWidth: number;
  sidebarOpen: boolean;
  rightPanelOpen: boolean;
  sidebarWidth: number;
  rightPanelWidth: number;
  bounds: PaneBounds;
}): { sidebarWidth: number; rightPanelWidth: number } {
  const {
    viewportWidth,
    sidebarOpen,
    rightPanelOpen,
    sidebarWidth,
    rightPanelWidth,
    bounds,
  } = params;

  let nextSidebar = Math.min(bounds.sidebarMax, Math.max(bounds.sidebarMin, sidebarWidth));
  let nextInspector = Math.min(bounds.inspectorMax, Math.max(bounds.inspectorMin, rightPanelWidth));

  if (!sidebarOpen && !rightPanelOpen) {
    return { sidebarWidth: nextSidebar, rightPanelWidth: nextInspector };
  }

  const maxSideBudget = Math.max(240, viewportWidth - MIN_MAIN_PANE_WIDTH - PANE_CHROME_OVERHEAD);

  if (sidebarOpen && !rightPanelOpen) {
    nextSidebar = Math.max(160, Math.min(nextSidebar, maxSideBudget));
    return { sidebarWidth: Math.round(nextSidebar), rightPanelWidth: Math.round(nextInspector) };
  }

  if (!sidebarOpen && rightPanelOpen) {
    nextInspector = Math.max(240, Math.min(nextInspector, maxSideBudget));
    return { sidebarWidth: Math.round(nextSidebar), rightPanelWidth: Math.round(nextInspector) };
  }

  let excess = nextSidebar + nextInspector - maxSideBudget;
  if (excess > 0) {
    const inspectorSlack = Math.max(0, nextInspector - bounds.inspectorMin);
    const trimInspector = Math.min(excess, inspectorSlack);
    nextInspector -= trimInspector;
    excess -= trimInspector;
  }
  if (excess > 0) {
    const sidebarSlack = Math.max(0, nextSidebar - bounds.sidebarMin);
    const trimSidebar = Math.min(excess, sidebarSlack);
    nextSidebar -= trimSidebar;
    excess -= trimSidebar;
  }
  if (excess > 0) {
    const minTotal = nextSidebar + nextInspector;
    if (minTotal > 0) {
      const ratio = Math.max(0.55, maxSideBudget / minTotal);
      nextSidebar = Math.max(150, Math.floor(nextSidebar * ratio));
      nextInspector = Math.max(220, Math.floor(nextInspector * ratio));
    }
  }

  return {
    sidebarWidth: Math.round(nextSidebar),
    rightPanelWidth: Math.round(nextInspector),
  };
}

export function getConnectionStatusMeta(
  status: ConnectionStatus,
  enabled: boolean,
  latencyMs?: number | null,
): {
  effective: ConnectionStatus | 'disabled';
  color: string;
  pulseClass: string;
  label: string;
} {
  if (!enabled) {
    return {
      effective: 'disabled',
      color: '#52525B',
      pulseClass: '',
      label: 'Disabled',
    };
  }
  switch (status) {
    case 'connected':
      return {
        effective: 'connected',
        color: '#5FD08A',
        pulseClass: 'animate-ping opacity-35',
        label: latencyMs !== null && latencyMs !== undefined ? `${latencyMs}ms` : 'Connected',
      };
    case 'checking':
      return {
        effective: 'checking',
        color: '#E8B34B',
        pulseClass: 'animate-ping opacity-55',
        label: 'Checking',
      };
    case 'error':
      return {
        effective: 'error',
        color: '#F0736F',
        pulseClass: 'animate-pulse opacity-45',
        label: 'Error',
      };
    case 'disconnected':
      return {
        effective: 'disconnected',
        color: '#6E6E77',
        pulseClass: '',
        label: 'Offline',
      };
  }
}

const STOP_TITLE_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'into',
  'onto',
  'when',
  'then',
  'also',
  'like',
  'make',
  'fix',
  'add',
  'new',
  'app',
  'workspace',
  'session',
  'sessions',
  'policy',
  'notes',
  'review',
  'check',
  'update',
  'remove',
  'change',
]);

const DOMAIN_TAG_KEYWORDS: Array<{ tag: string; patterns: RegExp[] }> = [
  { tag: 'auth', patterns: [/\bauth\b/i, /\boauth\b/i, /\btoken\b/i, /\bpermission/i, /\bsign[- ]?in/i] },
  { tag: 'ui', patterns: [/\bui\b/i, /\btheme\b/i, /\bmodal\b/i, /\bpanel\b/i, /\bsidebar\b/i, /\bbubble\b/i] },
  { tag: 'diff', patterns: [/\bdiff\b/i, /\bhunk/i, /\bpatch\b/i, /\bcomment/i] },
  { tag: 'worktree', patterns: [/\bworktree/i, /\bbranch/i, /\bisolation\b/i] },
  { tag: 'acp', patterns: [/\bacp\b/i, /\bsubagent/i, /\bdriver\b/i, /\bagent\b/i] },
  { tag: 'mcp', patterns: [/\bmcp\b/i, /\btool\b/i, /\bserver\b/i] },
  { tag: 'tests', patterns: [/\btest/i, /\bqa\b/i, /\bspec\b/i, /\blint\b/i] },
  { tag: 'theme', patterns: [/\btheme\b/i, /\btokens?\b/i, /\bpalette\b/i, /\bcolor\b/i] },
  { tag: 'refactor', patterns: [/\brefactor/i, /\bcleanup\b/i, /\brewrite\b/i] },
  { tag: 'perf', patterns: [/\bperf\b/i, /\boptimi[sz]/i, /\bspeed\b/i, /\bresize/i] },
  { tag: 'settings', patterns: [/\bsetting/i, /\bconfig/i, /\bconnection/i] },
  { tag: 'terminal', patterns: [/\bterminal\b/i, /\bshell\b/i, /\bbash\b/i, /\bpty\b/i] },
];

export interface TagSuggestionOptions {
  draft?: string;
  excludeTags?: string[];
  targetRow?: Pick<ThreadRow, 'title' | 'repo' | 'branch'> | null;
  limit?: number;
}

export function suggestTagsFromSessions(
  threads: Array<Pick<ThreadRow, 'title' | 'repo' | 'branch' | 'tags'>>,
  options: TagSuggestionOptions = {},
): string[] {
  const { draft = '', excludeTags = [], targetRow = null, limit = 5 } = options;
  const excluded = new Set(excludeTags.map((t) => normalizeSessionTag(t)).filter(Boolean));
  const scores = new Map<string, number>();

  const bump = (rawTag: string, weight: number) => {
    const tag = normalizeSessionTag(rawTag);
    if (!tag || tag.length < 2 || excluded.has(tag)) return;
    scores.set(tag, (scores.get(tag) ?? 0) + weight);
  };

  // Prioritize tags matched directly against the target session's title and branch
  if (targetRow) {
    const targetCorpus = `${targetRow.title} ${targetRow.branch}`;
    for (const rule of DOMAIN_TAG_KEYWORDS) {
      if (rule.patterns.some((re) => re.test(targetCorpus))) {
        bump(rule.tag, 6);
      }
    }
    for (const rawToken of targetRow.title.split(/[^a-zA-Z0-9_-]+/)) {
      const token = normalizeSessionTag(rawToken);
      if (token.length >= 3 && !STOP_TITLE_WORDS.has(token)) {
        bump(token, 4);
      }
    }
  }

  // Analyze recent session titles (most recent first, capped to recent 24 sessions)
  const recent = threads.slice(0, 24);
  const tokenFrequency = new Map<string, number>();

  recent.forEach((row, index) => {
    const recencyWeight = Math.max(1, 3 - Math.floor(index / 6));
    const corpus = `${row.title} ${row.branch}`;
    for (const rule of DOMAIN_TAG_KEYWORDS) {
      if (rule.patterns.some((re) => re.test(corpus))) {
        bump(rule.tag, recencyWeight * 2);
      }
    }
    for (const existingTag of row.tags ?? []) {
      bump(existingTag, recencyWeight);
    }
    const seenInRow = new Set<string>();
    for (const rawToken of row.title.split(/[^a-zA-Z0-9_-]+/)) {
      const token = normalizeSessionTag(rawToken);
      if (token.length >= 3 && !STOP_TITLE_WORDS.has(token) && !seenInRow.has(token)) {
        seenInRow.add(token);
        tokenFrequency.set(token, (tokenFrequency.get(token) ?? 0) + 1);
      }
    }
  });

  for (const [token, count] of tokenFrequency.entries()) {
    if (count >= 2) {
      bump(token, count * 2);
    }
  }

  const normalizedDraft = normalizeSessionTag(draft);
  const ranked = Array.from(scores.entries())
    .filter(([tag]) => (!normalizedDraft ? true : tag.includes(normalizedDraft)))
    .sort((a, b) => {
      if (normalizedDraft) {
        const aStarts = a[0].startsWith(normalizedDraft) ? 1 : 0;
        const bStarts = b[0].startsWith(normalizedDraft) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
      }
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .map(([tag]) => tag);

  return ranked.slice(0, Math.max(1, limit));
}

export function formatSessionPlainText(
  thread: ThreadRow,
  data: ThreadData,
  commits: CommitRecord[],
): string {
  const lines: string[] = [
    thread.title,
    '='.repeat(Math.max(12, Math.min(60, thread.title.length))),
    `Repository: ${thread.repo}`,
    `Branch:     ${thread.branch}`,
    `Model:      ${thread.model}`,
    `Tokens:     ${thread.tokenCount.toLocaleString()}`,
    '',
    'CONVERSATION',
    '------------',
  ];

  if (data.entries.length === 0) {
    lines.push('(No messages recorded in this session yet.)');
  } else {
    for (const entry of data.entries) {
      if (entry.kind === 'message') {
        const speaker = entry.message.role === 'you' ? 'User' : 'Alkaloid';
        lines.push('', `[${speaker} @ ${entry.message.timestamp}]`, entry.message.body);
      } else if (entry.kind === 'tool-call') {
        lines.push(
          `  * ${entry.item.toolName}: ${entry.item.targetPath} (${entry.item.status}, ${entry.item.durationLabel})`,
        );
      }
    }
  }

  if (data.diffHunks.length > 0) {
    lines.push('', 'MODIFIED FILES', '--------------');
    for (const hunk of data.diffHunks) {
      const adds = hunk.lines.filter((l) => l.kind === 'add').length;
      const dels = hunk.lines.filter((l) => l.kind === 'delete').length;
      lines.push(
        `- ${hunk.filePath} (${hunk.staged ? 'staged' : 'unstaged'}, +${adds} -${dels})`,
      );
    }
  }

  const branchCommits = commits.filter(
    (c) => c.repo === thread.repo && c.branch === thread.branch,
  );
  if (branchCommits.length > 0) {
    lines.push('', 'COMMITS', '-------');
    for (const commit of branchCommits) {
      lines.push(`- ${commit.timestamp} ${commit.message}`);
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function forkEntriesUpToMessage(
  entries: StreamEntry[],
  messageId: string,
): StreamEntry[] {
  const idx = entries.findIndex(
    (e) => e.kind === 'message' && e.message.id === messageId,
  );
  if (idx === -1) {
    return entries.map((e) => ({ ...e }));
  }
  return entries.slice(0, idx + 1).map((e) => ({ ...e }));
}

export function undoEntriesFromMessage(
  entries: StreamEntry[],
  messageId: string,
): { entries: StreamEntry[]; removedBody: string | null } {
  const idx = entries.findIndex(
    (e) => e.kind === 'message' && e.message.id === messageId,
  );
  if (idx === -1) {
    return { entries, removedBody: null };
  }
  const target = entries[idx];
  const removedBody = target?.kind === 'message' ? target.message.body : null;
  return {
    entries: entries.slice(0, idx),
    removedBody,
  };
}

export function editUserMessageEntries(
  entries: StreamEntry[],
  messageId: string,
  nextBody: string,
): StreamEntry[] {
  const idx = entries.findIndex(
    (e) => e.kind === 'message' && e.message.id === messageId,
  );
  if (idx === -1) return entries;
  const target = entries[idx];
  if (!target || target.kind !== 'message') return entries;
  return [
    ...entries.slice(0, idx),
    {
      kind: 'message',
      message: {
        ...target.message,
        body: nextBody,
      },
    },
  ];
}

export function getModelAccentColor(
  providerId?: ProviderId,
  modelName = '',
): string {
  const lower = modelName.toLowerCase();
  if (lower.includes('deepseek')) return PROVIDER_COLORS.deepseek;
  if (lower.includes('claude') || lower.includes('sonnet') || lower.includes('opus')) {
    return PROVIDER_COLORS.anthropic;
  }
  if (lower.includes('gpt') || lower.includes('codex') || lower.includes('o1') || lower.includes('o3')) {
    return PROVIDER_COLORS.openai;
  }
  if (lower.includes('gemini')) return PROVIDER_COLORS.google;
  if (providerId && providerId in PROVIDER_COLORS) {
    return PROVIDER_COLORS[providerId];
  }
  return '#E4E4E7';
}

export function orderStreamEntriesByTurn(entries: StreamEntry[]): StreamEntry[] {
  const ordered: StreamEntry[] = [];
  let turnThoughts: StreamEntry[] = [];
  let turnTools: StreamEntry[] = [];
  let turnRest: StreamEntry[] = [];

  const flushTurn = () => {
    if (turnThoughts.length === 0 && turnTools.length === 0 && turnRest.length === 0) {
      return;
    }
    ordered.push(...turnThoughts, ...turnTools, ...turnRest);
    turnThoughts = [];
    turnTools = [];
    turnRest = [];
  };

  for (const entry of entries) {
    if (entry.kind === 'message' && entry.message.role === 'you') {
      flushTurn();
      ordered.push(entry);
    } else if (entry.kind === 'thought') {
      turnThoughts.push(entry);
    } else if (entry.kind === 'tool-call') {
      turnTools.push(entry);
    } else {
      turnRest.push(entry);
    }
  }
  flushTurn();
  return ordered;
}

export interface BlackboxDashboardMetrics {
  totalTasks: number;
  runningTasks: number;
  pausedTasks: number;
  completedTasks: number;
  failedTasks: number;
  criticalFindings: number;
  highFindings: number;
  mediumFindings: number;
  lowFindings: number;
  totalFindings: number;
  fixedFindings: number;
  totalFlows: number;
  errorFlows: number;
  serverErrorFlows: number;
  pendingApprovals: number;
  inScopeAssets: number;
  totalAssets: number;
  unreadNotifications: number;
  connectedMcpCount: number;
  enabledWorkflowsCount: number;
}

export function buildBlackboxDashboardMetrics(state: BlackboxState): BlackboxDashboardMetrics {
  const activeTasks = state.tasks.filter((t) => !t.archived);
  let runningTasks = 0;
  let pausedTasks = 0;
  let completedTasks = 0;
  let failedTasks = 0;
  for (const t of activeTasks) {
    if (t.status === 'running') runningTasks += 1;
    else if (t.status === 'paused') pausedTasks += 1;
    else if (t.status === 'completed') completedTasks += 1;
    else if (t.status === 'failed') failedTasks += 1;
  }

  let criticalFindings = 0;
  let highFindings = 0;
  let mediumFindings = 0;
  let lowFindings = 0;
  let fixedFindings = 0;
  for (const f of state.findings) {
    if (f.severity === 'critical') criticalFindings += 1;
    else if (f.severity === 'high') highFindings += 1;
    else if (f.severity === 'medium') mediumFindings += 1;
    else if (f.severity === 'low') lowFindings += 1;
    if (f.verification === 'fixed') fixedFindings += 1;
  }

  let errorFlows = 0;
  let serverErrorFlows = 0;
  for (const flow of state.traffic) {
    if (flow.status >= 400) errorFlows += 1;
    if (flow.status >= 500) serverErrorFlows += 1;
  }

  return {
    totalTasks: activeTasks.length,
    runningTasks,
    pausedTasks,
    completedTasks,
    failedTasks,
    criticalFindings,
    highFindings,
    mediumFindings,
    lowFindings,
    totalFindings: state.findings.length,
    fixedFindings,
    totalFlows: state.traffic.length,
    errorFlows,
    serverErrorFlows,
    pendingApprovals: state.approvalRecords.filter((r) => r.status === 'pending').length,
    inScopeAssets: state.assets.filter((a) => a.inScope).length,
    totalAssets: state.assets.length,
    unreadNotifications: state.notifications.filter((n) => !n.read).length,
    connectedMcpCount: state.mcpServers.filter((m) => m.connected).length,
    enabledWorkflowsCount: state.workflows.filter((w) => w.enabled).length,
  };
}

export interface TaskAssetCoverageRow {
  asset: TrackedAsset;
  observedRequests: number;
  uniquePaths: string[];
  methods: HttpMethod[];
  findingCount: number;
  coveragePercent: number;
}

export function buildTaskAssetCoverage(
  task: EnvironmentTask,
  assets: TrackedAsset[],
  traffic: TrafficFlow[],
  findings: SecurityFinding[],
): TaskAssetCoverageRow[] {
  const targetDomain = task.target.split('.').slice(-2).join('.');
  const taskFindings = findings.filter((f) => f.taskId === task.id);

  const relevantAssets = assets.filter((asset) => {
    if (asset.host === task.target) return true;
    if (targetDomain && asset.host.includes(targetDomain)) return true;
    return taskFindings.some((f) => f.endpoint.includes(asset.host));
  });

  const rowsSource = relevantAssets.length > 0 ? relevantAssets : assets;

  return rowsSource.map((asset) => {
    const matchingFlows = traffic.filter((f) => f.host === asset.host);
    const uniquePaths = Array.from(new Set(matchingFlows.map((f) => f.path)));
    const methods = Array.from(new Set(matchingFlows.map((f) => f.method)));
    const findingCount = taskFindings.filter((f) => f.endpoint.includes(asset.host)).length;
    const rawCoverage =
      !asset.inScope && matchingFlows.length === 0
        ? 0
        : Math.min(100, uniquePaths.length * 22 + methods.length * 10 + (findingCount > 0 ? 15 : 0));

    return {
      asset,
      observedRequests: matchingFlows.length,
      uniquePaths,
      methods,
      findingCount,
      coveragePercent: rawCoverage,
    };
  });
}

function escapeShellSingleQuote(val: string): string {
  return val.replace(/'/g, `'\\''`);
}

export function formatTrafficFlowAsCurl(
  flow: Pick<TrafficFlow, 'method' | 'url' | 'requestHeaders' | 'requestBody'>,
): string {
  const parts = [`curl -i -X ${flow.method} '${escapeShellSingleQuote(flow.url)}'`];
  for (const [key, value] of Object.entries(flow.requestHeaders)) {
    parts.push(`  -H '${escapeShellSingleQuote(`${key}: ${value}`)}'`);
  }
  if (flow.requestBody.trim()) {
    parts.push(`  --data '${escapeShellSingleQuote(flow.requestBody)}'`);
  }
  return parts.join(' \\\n');
}

function matchesHostPattern(host: string, pattern: string): boolean {
  const p = pattern.trim().toLowerCase();
  const h = host.trim().toLowerCase();
  if (!p) return false;
  if (p === '*') return true;
  if (p.startsWith('*.')) {
    const suffix = p.slice(1);
    return h.endsWith(suffix) || h === p.slice(2);
  }
  return h === p;
}

export interface HttpReplayEvaluation {
  flow: TrafficFlow;
  blockedByRule?: AssetInterceptionRule;
  logEntry: SystemLogEntry;
  notification?: AppNotification;
}

export function evaluateHttpReplayDispatch(input: {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body: string;
  state: BlackboxState;
  timestamp: string;
  shortTimestamp: string;
}): HttpReplayEvaluation {
  const normalizedUrl = /^https?:\/\//i.test(input.url.trim())
    ? input.url.trim()
    : `https://${input.url.trim() || 'api.acme.com/v1/health'}`;

  let host: string;
  let path: string;
  try {
    const parsed = new URL(normalizedUrl);
    host = parsed.host || 'api.acme.com';
    path = `${parsed.pathname || '/'}${parsed.search || ''}`;
  } catch {
    host = 'api.acme.com';
    path = '/';
  }

  const matchedRule = input.state.assetInterceptionRules.find(
    (rule) => rule.enabled && matchesHostPattern(host, rule.hostPattern),
  );

  const flowId = `tf-${Date.now().toString().slice(-5)}`;
  const reqHeaders: Record<string, string> = {
    Host: host,
    'User-Agent': 'alkaloid-replay/1.0',
    ...input.headers,
  };

  if (matchedRule && matchedRule.mode === 'block') {
    const responseBody = JSON.stringify({
      blocked: true,
      rule: matchedRule.hostPattern,
      reason: matchedRule.note,
    });
    const flow: TrafficFlow = {
      id: flowId,
      timestamp: input.timestamp,
      host,
      method: input.method,
      path,
      url: normalizedUrl,
      status: 403,
      contentType: 'application/json',
      sizeBytes: responseBody.length,
      durationMs: 4,
      requestHeaders: reqHeaders,
      requestBody: input.body,
      responseHeaders: { 'Content-Type': 'application/json', 'X-Blackbox-Policy': 'blocked' },
      responseBody,
    };
    return {
      flow,
      blockedByRule: matchedRule,
      logEntry: {
        id: `log-${Date.now()}`,
        timestamp: input.timestamp,
        level: 'warn',
        source: 'interception',
        message: `Blocked ${input.method} ${normalizedUrl} via rule "${matchedRule.hostPattern}".`,
      },
      notification: {
        id: `notif-${Date.now()}`,
        title: `Blocked request to ${host}`,
        detail: `${input.method} ${path} matched asset interception rule (${matchedRule.hostPattern}).`,
        severity: 'warning',
        timestamp: input.shortTimestamp,
        read: false,
        targetTab: 'approvals',
      },
    };
  }

  const lowerPath = path.toLowerCase();
  const hasAuthHeader = Boolean(
    reqHeaders.Authorization || reqHeaders.authorization || reqHeaders.Cookie || reqHeaders.cookie,
  );

  let status = 200;
  let contentType = 'application/json';
  let responseBody = JSON.stringify({ ok: true, method: input.method, path, replayed: true });
  let durationMs = 29;

  if (lowerPath.includes('/.git/head')) {
    status = 200;
    contentType = 'text/plain';
    responseBody = 'ref: refs/heads/main\n';
    durationMs = 17;
  } else if (lowerPath.includes('/v1/orders')) {
    status = hasAuthHeader ? 200 : 401;
    responseBody = hasAuthHeader
      ? '{"orderId":1002,"ownerId":99,"total":4820.00,"email":"finance@acme.com","replayed":true}'
      : '{"error":"missing_bearer_token"}';
    durationMs = 31;
  } else if (lowerPath.includes('/v1/admin')) {
    const isAdminCred = (reqHeaders.Authorization ?? '').includes('ops_admin') ||
      (reqHeaders.Cookie ?? '').includes('ops_admin');
    status = isAdminCred ? 200 : 401;
    responseBody = isAdminCred
      ? '{"role":"operator","auditEnabled":true,"activeSessions":3}'
      : '{"error":"unauthorized_admin_scope"}';
    durationMs = 19;
  } else if (lowerPath.includes('/api/import') && (input.body.includes('<!DOCTYPE') || input.body.includes('ENTITY'))) {
    status = 500;
    responseBody = '{"error":"XMLStreamException: external entity evaluation disabled at line 1"}';
    durationMs = 122;
  } else if (lowerPath.includes('/script')) {
    contentType = 'text/plain';
    responseBody = 'Result: acme-build-worker-02/10.10.10.20 (replayed)\n';
    durationMs = 23;
  }

  const flow: TrafficFlow = {
    id: flowId,
    timestamp: input.timestamp,
    host,
    method: input.method,
    path,
    url: normalizedUrl,
    status,
    contentType,
    sizeBytes: responseBody.length,
    durationMs,
    requestHeaders: reqHeaders,
    requestBody: input.body,
    responseHeaders: {
      'Content-Type': contentType,
      'X-Proxy-Rule': matchedRule ? matchedRule.mode : 'default',
    },
    responseBody,
  };

  return {
    flow,
    logEntry: {
      id: `log-${Date.now()}`,
      timestamp: input.timestamp,
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
      source: `replay:${input.state.proxyPort}`,
      message: `Replayed ${input.method} ${normalizedUrl} -> ${status} (${durationMs}ms)`,
    },
    ...(status >= 500
      ? {
          notification: {
            id: `notif-${Date.now()}`,
            title: `HTTP ${status} detected on replay`,
            detail: `${input.method} ${normalizedUrl} returned server error during proxy replay.`,
            severity: 'critical' as const,
            timestamp: input.shortTimestamp,
            read: false,
            targetTab: 'traffic' as const,
          },
        }
      : {}),
  };
}





