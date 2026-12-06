import {
  AgentMode,
  AllowRule,
  ApprovalMode,
  CommitRecord,
  DEFAULT_CONNECTIONS,
  DEFAULT_MODEL_NAME,
  ModelConnection,
  ModelDescriptor,
  ReasoningEffort,
  RepoConfig,
  RightTab,
  SettledPreferences,
  ThreadData,
  ThreadRow,
} from './types';
import {
  INITIAL_ALLOW_RULES,
  INITIAL_REPOS,
  INITIAL_REPO_BRANCHES,
  createInitialSessions,
} from './sampleData';
import { BlackboxState, BlackboxTab, WorkspaceCanvasMode } from './blackboxTypes';
import { createInitialBlackboxState } from './blackboxSeed';
import { SHELL_THEME } from '../tokens';

const STORAGE_KEY = 'alkaloid.workspace.v1';

export interface PersistedWorkspaceState {
  version: 1;
  threads: ThreadRow[];
  threadData: Record<string, ThreadData>;
  repos: RepoConfig[];
  activeRepo: string;
  repoBranches: Record<string, string[]>;
  commits: CommitRecord[];
  selectedId: string | null;
  cwd: string;
  defaultModel: string;
  agentMode: AgentMode;
  approvalMode: ApprovalMode;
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
  customFiles: Record<string, Record<string, string>>;
  connections: ModelConnection[];
  customModels: ModelDescriptor[];
  reasoningEffort: ReasoningEffort;
  settledPreferences: SettledPreferences;
  activeWorkspaceView: WorkspaceCanvasMode;
  activeBlackboxTab: BlackboxTab;
  blackbox: BlackboxState;
}

function buildRepoBranchMap(
  threads: ThreadRow[],
  repos: RepoConfig[],
  stored?: Record<string, string[]>,
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const [repo, list] of Object.entries(INITIAL_REPO_BRANCHES)) {
    map[repo] = [...list];
  }
  for (const r of repos) {
    const existing = map[r.name] ?? [];
    map[r.name] = Array.from(new Set([...existing, r.defaultBranch].filter(Boolean)));
  }
  if (stored) {
    for (const [repo, list] of Object.entries(stored)) {
      if (Array.isArray(list)) {
        const existing = map[repo] ?? [];
        map[repo] = Array.from(
          new Set([...existing, ...list.filter((b) => typeof b === 'string' && b.trim())]),
        );
      }
    }
  }
  for (const row of threads) {
    const existing = map[row.repo] ?? [];
    const rowBranches = Array.isArray(row.branches) ? row.branches : [];
    map[row.repo] = Array.from(new Set([...existing, ...rowBranches, row.branch].filter(Boolean)));
  }
  return map;
}

export function createDefaultWorkspaceState(): PersistedWorkspaceState {
  const initial = createInitialSessions();
  const repos = [...INITIAL_REPOS];
  return {
    version: 1,
    threads: initial.threads,
    threadData: initial.threadData,
    repos,
    activeRepo: 'alkaloid',
    repoBranches: buildRepoBranchMap(initial.threads, repos),
    commits: [],
    selectedId: initial.threads[0]?.id ?? null,
    cwd: '/workspace/alkaloid',
    defaultModel: DEFAULT_MODEL_NAME,
    agentMode: 'build',
    approvalMode: 'supervised',
    allowRules: INITIAL_ALLOW_RULES,
    sidebarOpen: true,
    rightPanelOpen: true,
    sidebarWidth: SHELL_THEME.sidebarDefault,
    rightPanelWidth: SHELL_THEME.inspectorDefault,
    activeRightTab: 'tools',
    showTokenUsage: true,
    autoOpenDiffOnEdit: false,
    autoFocusTerminalOnRun: false,
    showTimestamps: true,
    autoExpandTools: false,
    autoStageAgentEdits: false,
    streamDensity: 'comfortable',
    customFiles: {},
    connections: DEFAULT_CONNECTIONS.map((c) => ({ ...c })),
    customModels: [],
    reasoningEffort: 'medium',
    settledPreferences: {
      highlightColor: 'none',
      dimTitles: true,
      showBranchMeta: true,
      sortBy: 'recent',
      tags: ['reviewed', 'merged', 'hold'],
      activeTagFilter: null,
    },
    activeWorkspaceView: 'chat',
    activeBlackboxTab: 'dashboard',
    blackbox: createInitialBlackboxState(),
  };
}

export function loadWorkspaceState(): PersistedWorkspaceState {
  const fallback = createDefaultWorkspaceState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.threads) || !parsed.threadData) {
      return fallback;
    }

    const repos: RepoConfig[] = Array.isArray(parsed.repos) && parsed.repos.length > 0
      ? parsed.repos
      : [...INITIAL_REPOS];

    for (const t of parsed.threads) {
      if (!repos.some((r) => r.name === t.repo)) {
        repos.push({ name: t.repo, cwd: `/workspace/${t.repo}`, defaultBranch: 'main' });
      }
    }

    const repoBranches = buildRepoBranchMap(parsed.threads, repos, parsed.repoBranches);

    const sanitizedThreads = parsed.threads.map((t) => ({
      ...t,
      branches: repoBranches[t.repo] ?? Array.from(new Set([...(t.branches ?? []), t.branch])),
      isThinking: false,
      hasRunningTool: false,
      ...(t.settledHighlight &&
      (t.settledHighlight === 'none' ||
        t.settledHighlight === 'amber' ||
        t.settledHighlight === 'violet' ||
        t.settledHighlight === 'blue' ||
        t.settledHighlight === 'rose')
        ? { settledHighlight: t.settledHighlight }
        : (t.settledHighlight as unknown) === 'emerald'
          ? { settledHighlight: 'none' as const }
          : {}),
    }));

    const sanitizedData: Record<string, ThreadData> = {};
    for (const [id, data] of Object.entries(parsed.threadData)) {
      if (data && Array.isArray(data.entries)) {
        sanitizedData[id] = {
          ...data,
          isThinking: false,
        };
      }
    }

    const activeRepo =
      typeof parsed.activeRepo === 'string' && repos.some((r) => r.name === parsed.activeRepo)
        ? parsed.activeRepo
        : (sanitizedThreads[0]?.repo ?? repos[0]?.name ?? 'alkaloid');

    return {
      version: 1,
      threads: sanitizedThreads,
      threadData: sanitizedData,
      repos,
      activeRepo,
      repoBranches,
      commits: Array.isArray(parsed.commits) ? parsed.commits : [],
      selectedId:
        parsed.selectedId && sanitizedThreads.some((t) => t.id === parsed.selectedId)
          ? parsed.selectedId
          : (sanitizedThreads[0]?.id ?? null),
      cwd: typeof parsed.cwd === 'string' && parsed.cwd.trim() ? parsed.cwd : fallback.cwd,
      defaultModel:
        typeof parsed.defaultModel === 'string' && parsed.defaultModel
          ? parsed.defaultModel
          : fallback.defaultModel,
      agentMode: parsed.agentMode === 'plan' ? 'plan' : 'build',
      approvalMode:
        parsed.approvalMode === 'supervised' ||
        parsed.approvalMode === 'auto-accept-edits' ||
        parsed.approvalMode === 'full-access'
          ? parsed.approvalMode
          : (parsed.approvalMode as unknown) === 'auto'
            ? 'auto-accept-edits'
            : fallback.approvalMode,
      allowRules: Array.isArray(parsed.allowRules) ? parsed.allowRules : fallback.allowRules,
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : true,
      rightPanelOpen: typeof parsed.rightPanelOpen === 'boolean' ? parsed.rightPanelOpen : true,
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number'
          ? Math.min(SHELL_THEME.sidebarMax, Math.max(SHELL_THEME.sidebarMin, parsed.sidebarWidth))
          : fallback.sidebarWidth,
      rightPanelWidth:
        typeof parsed.rightPanelWidth === 'number'
          ? Math.min(
              SHELL_THEME.inspectorMax,
              Math.max(SHELL_THEME.inspectorMin, parsed.rightPanelWidth),
            )
          : fallback.rightPanelWidth,
      activeRightTab:
        parsed.activeRightTab === 'diff' || parsed.activeRightTab === 'terminal'
          ? parsed.activeRightTab
          : 'tools',
      showTokenUsage:
        typeof parsed.showTokenUsage === 'boolean' ? parsed.showTokenUsage : true,
      autoOpenDiffOnEdit:
        typeof parsed.autoOpenDiffOnEdit === 'boolean' ? parsed.autoOpenDiffOnEdit : false,
      autoFocusTerminalOnRun:
        typeof parsed.autoFocusTerminalOnRun === 'boolean' ? parsed.autoFocusTerminalOnRun : false,
      showTimestamps:
        typeof parsed.showTimestamps === 'boolean' ? parsed.showTimestamps : true,
      autoExpandTools:
        typeof parsed.autoExpandTools === 'boolean' ? parsed.autoExpandTools : false,
      autoStageAgentEdits:
        typeof parsed.autoStageAgentEdits === 'boolean' ? parsed.autoStageAgentEdits : false,
      streamDensity: parsed.streamDensity === 'compact' ? 'compact' : 'comfortable',
      customFiles:
        parsed.customFiles && typeof parsed.customFiles === 'object'
          ? parsed.customFiles
          : {},
      connections:
        Array.isArray(parsed.connections) && parsed.connections.length > 0
          ? [
              ...parsed.connections,
              ...fallback.connections.filter(
                (defConn) => !parsed.connections?.some((c) => c.id === defConn.id),
              ),
            ]
          : fallback.connections,
      customModels: Array.isArray(parsed.customModels) ? parsed.customModels : [],
      reasoningEffort:
        parsed.reasoningEffort === 'low' ||
        parsed.reasoningEffort === 'medium' ||
        parsed.reasoningEffort === 'high'
          ? parsed.reasoningEffort
          : 'medium',
      settledPreferences:
        parsed.settledPreferences && typeof parsed.settledPreferences === 'object'
          ? {
              highlightColor:
                parsed.settledPreferences.highlightColor === 'amber' ||
                parsed.settledPreferences.highlightColor === 'violet' ||
                parsed.settledPreferences.highlightColor === 'blue' ||
                parsed.settledPreferences.highlightColor === 'rose'
                  ? parsed.settledPreferences.highlightColor
                  : fallback.settledPreferences.highlightColor,
              dimTitles:
                typeof parsed.settledPreferences.dimTitles === 'boolean'
                  ? parsed.settledPreferences.dimTitles
                  : fallback.settledPreferences.dimTitles,
              showBranchMeta:
                typeof parsed.settledPreferences.showBranchMeta === 'boolean'
                  ? parsed.settledPreferences.showBranchMeta
                  : fallback.settledPreferences.showBranchMeta,
              sortBy:
                parsed.settledPreferences.sortBy === 'title' ? 'title' : 'recent',
              tags:
                Array.isArray(parsed.settledPreferences.tags) &&
                parsed.settledPreferences.tags.length > 0
                  ? parsed.settledPreferences.tags.filter(
                      (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0,
                    )
                  : fallback.settledPreferences.tags,
              activeTagFilter:
                typeof parsed.settledPreferences.activeTagFilter === 'string' &&
                parsed.settledPreferences.activeTagFilter.trim().length > 0
                  ? parsed.settledPreferences.activeTagFilter
                  : null,
            }
          : fallback.settledPreferences,
      activeWorkspaceView:
        parsed.activeWorkspaceView === 'blackbox' ? 'blackbox' : 'chat',
      activeBlackboxTab:
        parsed.activeBlackboxTab === 'dashboard' ||
        parsed.activeBlackboxTab === 'tasks' ||
        parsed.activeBlackboxTab === 'traffic' ||
        parsed.activeBlackboxTab === 'findings' ||
        parsed.activeBlackboxTab === 'approvals' ||
        parsed.activeBlackboxTab === 'automation' ||
        parsed.activeBlackboxTab === 'logs'
          ? parsed.activeBlackboxTab
          : 'dashboard',
      blackbox:
        parsed.blackbox &&
        typeof parsed.blackbox === 'object' &&
        Array.isArray(parsed.blackbox.tasks)
          ? {
              ...fallback.blackbox,
              ...parsed.blackbox,
              tasks: parsed.blackbox.tasks.map((task) => {
                const seedTask = fallback.blackbox.tasks.find((s) => s.id === task.id);
                return {
                  ...task,
                  sessions: Array.isArray(task.sessions)
                    ? task.sessions
                    : (seedTask?.sessions ?? []),
                };
              }),
            }
          : fallback.blackbox,
    };
  } catch {
    return fallback;
  }
}

export function saveWorkspaceState(state: PersistedWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or restricted iframe errors gracefully
  }
}

export function clearWorkspaceState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
