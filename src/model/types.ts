export const DEFAULT_MODEL_NAME = 'sonnet-4';

export type ProviderId =
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'deepseek'
  | 'ollama'
  | 'openrouter';
export type ConnectionStatus = 'connected' | 'disconnected' | 'checking' | 'error';
export type ReasoningEffort = 'low' | 'medium' | 'high';

export const PROVIDER_COLORS: Record<ProviderId, string> = {
  anthropic: '#E09F67',
  openai: '#5FD08A',
  google: '#8AB4F8',
  deepseek: '#60A5FA',
  ollama: '#94A3B8',
  openrouter: '#A78BFA',
};

export interface ModelConnection {
  id: ProviderId;
  name: string;
  protocol: string;
  endpoint: string;
  status: ConnectionStatus;
  apiKeyHint: string;
  enabled: boolean;
  latencyMs: number | null;
}

export interface ModelDescriptor {
  id: string;
  name: string;
  providerId: ProviderId;
  contextWindow: string;
  capabilities: string[];
  description: string;
  reasoningSupport?: boolean;
  isCustom?: boolean;
}

export const DEFAULT_CONNECTIONS: ModelConnection[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    protocol: 'Messages API',
    endpoint: 'https://api.anthropic.com/v1',
    status: 'connected',
    apiKeyHint: 'sk-ant-••••94a2',
    enabled: true,
    latencyMs: 42,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    protocol: 'Responses API',
    endpoint: 'https://api.openai.com/v1',
    status: 'connected',
    apiKeyHint: 'sk-proj-••••7c18',
    enabled: true,
    latencyMs: 56,
  },
  {
    id: 'google',
    name: 'Google Gemini',
    protocol: 'Gemini API',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    status: 'connected',
    apiKeyHint: 'AIzaSy••••3x0M',
    enabled: true,
    latencyMs: 48,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    protocol: 'Chat Completions',
    endpoint: 'https://api.deepseek.com/v1',
    status: 'connected',
    apiKeyHint: 'sk-ds-••••81f4',
    enabled: true,
    latencyMs: 52,
  },
  {
    id: 'ollama',
    name: 'Ollama',
    protocol: 'Local HTTP',
    endpoint: 'http://127.0.0.1:11434',
    status: 'disconnected',
    apiKeyHint: 'Local runtime',
    enabled: false,
    latencyMs: null,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    protocol: 'OpenAI-compatible',
    endpoint: 'https://openrouter.ai/api/v1',
    status: 'disconnected',
    apiKeyHint: '',
    enabled: false,
    latencyMs: null,
  },
];

export const MODEL_CATALOG: ModelDescriptor[] = [
  {
    id: 'sonnet-4',
    name: 'sonnet-4',
    providerId: 'anthropic',
    contextWindow: '200K',
    capabilities: ['Tools', 'Vision', 'Edits'],
    description: 'Balanced reasoning and fast multi-file edits',
    reasoningSupport: true,
  },
  {
    id: 'opus-4',
    name: 'opus-4',
    providerId: 'anthropic',
    contextWindow: '200K',
    capabilities: ['Tools', 'Vision', 'Deep'],
    description: 'Deep architectural analysis and complex refactors',
    reasoningSupport: true,
  },
  {
    id: 'codex-5',
    name: 'codex-5',
    providerId: 'openai',
    contextWindow: '256K',
    capabilities: ['Tools', 'Shell', 'Patches'],
    description: 'High-throughput patch synthesis and shell checks',
    reasoningSupport: true,
  },
  {
    id: 'gemini-2.5-pro',
    name: 'gemini-2.5-pro',
    providerId: 'google',
    contextWindow: '1M',
    capabilities: ['Tools', 'Long Context'],
    description: 'Long-context repository synthesis and planning',
    reasoningSupport: true,
  },
  {
    id: 'deepseek-r1',
    name: 'deepseek-r1',
    providerId: 'deepseek',
    contextWindow: '128K',
    capabilities: ['Reasoning', 'Tools'],
    description: 'DeepSeek reasoning model for multi-step debugging',
    reasoningSupport: true,
  },
  {
    id: 'deepseek-v3',
    name: 'deepseek-v3',
    providerId: 'deepseek',
    contextWindow: '128K',
    capabilities: ['Tools', 'Fast'],
    description: 'Fast DeepSeek coding and refactoring model',
    reasoningSupport: false,
  },
  {
    id: 'qwen-2.5-coder:32b',
    name: 'qwen-2.5-coder:32b',
    providerId: 'ollama',
    contextWindow: '128K',
    capabilities: ['Local', 'Tools'],
    description: 'Offline local coding model via Ollama endpoint',
    reasoningSupport: false,
  },
];

export const AVAILABLE_MODELS = [
  'sonnet-4',
  'opus-4',
  'codex-5',
  'gemini-2.5-pro',
  'deepseek-r1',
  'deepseek-v3',
] as const;

export type AgentMode = 'plan' | 'build';

export type ThreadState = 'pinned' | 'active' | 'working' | 'settled' | 'snoozed';

export type ApprovalMode = 'supervised' | 'auto-accept-edits' | 'full-access';

export type SettledHighlightColor = 'none' | 'amber' | 'violet' | 'blue' | 'rose';

export interface SettledPreferences {
  highlightColor: SettledHighlightColor;
  dimTitles: boolean;
  showBranchMeta: boolean;
  sortBy: 'recent' | 'title';
  tags: string[];
  activeTagFilter: string | null;
}

export type PermissionDecision = 'allow-once' | 'allow-always' | 'deny' | 'ask';

export type RightTab = 'tools' | 'diff' | 'terminal';

export type BackendStatus =
  | { status: 'connected' }
  | { status: 'disconnected'; reason: string };

export interface RepoConfig {
  name: string;
  cwd: string;
  defaultBranch: string;
}

export interface AllowRule {
  id: string;
  toolName: string;
  pattern: string;
  createdAt: string;
}

export interface CommitRecord {
  id: string;
  repo: string;
  branch: string;
  message: string;
  files: string[];
  timestamp: string;
}

export interface ThreadRow {
  id: string;
  title: string;
  state: ThreadState;
  updatedLabel: string;
  repo: string;
  branch: string;
  branches: string[];
  model: string;
  tokenCount: number;
  maxTokens: number;
  isThinking: boolean;
  hasRunningTool: boolean;
  tags?: string[];
  settledHighlight?: SettledHighlightColor;
  settledDimTitle?: boolean;
  settledNote?: string;
}

export type MessageRole = 'you' | 'agent';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  body: string;
  timestamp: string;
}

export interface ThoughtBlockItem {
  id: string;
  durationLabel: string;
  summary: string;
  expanded: boolean;
}

export type ToolStatus = 'running' | 'done' | 'error';

export interface ToolCallItem {
  id: string;
  toolName: string;
  targetPath: string;
  status: ToolStatus;
  durationLabel: string;
  args: string;
  output: string;
  expanded: boolean;
}

export interface ToolRequest {
  toolName: string;
  rawCommand?: string;
  path?: string;
  url?: string;
}

export interface PendingPermission {
  id: string;
  request: ToolRequest;
  decision: PermissionDecision | null;
}

export type StreamEntry =
  | { kind: 'message'; message: ChatMessage }
  | { kind: 'thought'; thought: ThoughtBlockItem }
  | { kind: 'tool-call'; item: ToolCallItem }
  | { kind: 'permission'; permission: PendingPermission };

export type DiffLineKind = 'context' | 'add' | 'delete';

export interface DiffLine {
  oldLine: number | null;
  newLine: number | null;
  kind: DiffLineKind;
  text: string;
}

export interface DiffComment {
  id: string;
  lineIndex: number;
  lineNumber: number;
  author: string;
  body: string;
}

export interface DiffHunk {
  id: string;
  filePath: string;
  header: string;
  lines: DiffLine[];
  comments: DiffComment[];
  staged?: boolean;
}

export interface ActiveCommentTarget {
  hunkId: string;
  lineIndex: number;
  lineNumber: number;
}

export interface TerminalLine {
  id: number;
  isInput: boolean;
  text: string;
}

export interface ThreadData {
  entries: StreamEntry[];
  diffHunks: DiffHunk[];
  terminalLines: TerminalLine[];
  isThinking: boolean;
  backendStatus: BackendStatus;
}

export interface ComposerSuggestion {
  label: string;
  detail: string;
  insertText: string;
}

export interface WorkspaceSummary {
  repo: string;
  branch: string;
  branches: string[];
  cwd: string;
}

export type PaletteAction =
  | {
      type: 'switch-thread';
      id: string;
      label: string;
      detail: string;
    }
  | { type: 'toggle-panel' }
  | { type: 'toggle-sidebar' }
  | { type: 'focus-composer' }
  | { type: 'new-thread' }
  | { type: 'new-repo' }
  | { type: 'export-markdown' }
  | { type: 'open-settings' }
  | { type: 'toggle-token-meter' }
  | { type: 'stage-all-diffs' }
  | { type: 'open-blackbox' }
  | { type: 'show-shortcuts' };

export function approvalModeLabel(mode: ApprovalMode): string {
  switch (mode) {
    case 'supervised':
      return 'Supervised';
    case 'auto-accept-edits':
      return 'Auto-accept edits';
    case 'full-access':
      return 'Full access';
  }
}

export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}k`;
  }
  return `${tokens}`;
}

export function isToolActionAllowed(
  toolName: string,
  target: string,
  approvalMode: ApprovalMode,
  allowRules: AllowRule[],
): boolean {
  if (approvalMode === 'full-access') {
    return true;
  }
  if (approvalMode === 'auto-accept-edits' && toolName !== 'bash') {
    return true;
  }
  const normalizedTarget = target.trim();
  return allowRules.some((rule) => {
    if (rule.toolName !== toolName) return false;
    const pat = rule.pattern.trim();
    if (!pat) return false;
    if (pat === '*') return true;
    if (pat.endsWith('/**')) {
      const prefix = pat.slice(0, -3);
      return normalizedTarget.startsWith(prefix);
    }
    if (pat.endsWith('*')) {
      const prefix = pat.slice(0, -1);
      return normalizedTarget.startsWith(prefix);
    }
    return (
      normalizedTarget === pat ||
      normalizedTarget.startsWith(`${pat} `)
    );
  });
}

function parseHunkOffsets(header: string): [number, number] {
  let oldStart = 1;
  let newStart = 1;
  for (const part of header.split(/\s+/)) {
    if (part.startsWith('-')) {
      const n = Number.parseInt(part.slice(1).split(',')[0] ?? '', 10);
      if (!Number.isNaN(n)) oldStart = n;
    } else if (part.startsWith('+')) {
      const n = Number.parseInt(part.slice(1).split(',')[0] ?? '', 10);
      if (!Number.isNaN(n)) newStart = n;
    }
  }
  return [oldStart, newStart];
}

export function parseUnifiedDiff(raw: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let currentFile = '';
  let currentHunk: DiffHunk | null = null;
  let oldLn = 0;
  let newLn = 0;
  let seq = 0;

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice('+++ b/'.length);
    } else if (line.startsWith('@@ ')) {
      if (currentHunk) {
        hunks.push(currentHunk);
      }
      seq += 1;
      const [o, n] = parseHunkOffsets(line);
      oldLn = o;
      newLn = n;
      currentHunk = {
        id: `hunk-${seq}`,
        filePath: currentFile || 'workspace',
        header: line,
        lines: [],
        comments: [],
      };
    } else if (currentHunk) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        currentHunk.lines.push({
          oldLine: null,
          newLine: newLn,
          kind: 'add',
          text: line.slice(1),
        });
        newLn += 1;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        currentHunk.lines.push({
          oldLine: oldLn,
          newLine: null,
          kind: 'delete',
          text: line.slice(1),
        });
        oldLn += 1;
      } else if (line.startsWith(' ')) {
        currentHunk.lines.push({
          oldLine: oldLn,
          newLine: newLn,
          kind: 'context',
          text: line.slice(1),
        });
        oldLn += 1;
        newLn += 1;
      }
    }
  }

  if (currentHunk) {
    hunks.push(currentHunk);
  }
  return hunks;
}
