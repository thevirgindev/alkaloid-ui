import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandLogo, SvgIcon } from './components/SvgIcon';
import { SHELL_THEME } from './tokens';
import {
  INITIAL_REPO_BRANCHES,
  SAMPLE_DIFF_RAW,
  SLASH_COMMANDS,
  buildSimulatedEditHunk,
  getWorkspaceFilePreview,
  getWorkspaceFiles,
} from './model/sampleData';
import {
  clearWorkspaceState,
  createDefaultWorkspaceState,
  loadWorkspaceState,
  saveWorkspaceState,
} from './model/storage';
import {
  ActiveCommentTarget,
  AgentMode,
  AllowRule,
  ApprovalMode,
  CommitRecord,
  ComposerSuggestion,
  DiffHunk,
  MODEL_CATALOG,
  ModelConnection,
  ModelDescriptor,
  PaletteAction,
  PermissionDecision,
  ProviderId,
  ReasoningEffort,
  RepoConfig,
  RightTab,
  SettledPreferences,
  ThreadData,
  ThreadRow,
  isToolActionAllowed,
  parseUnifiedDiff,
} from './model/types';
import {
  buildEditedFileHunk,
  buildSettingsExportPayload,
  clampInspectorDragWidth,
  clampSidebarDragWidth,
  forkEntriesUpToMessage,
  formatSessionMarkdown,
  formatSessionPlainText,
  normalizeSessionTag,
  resolvePaneWidths,
  undoEntriesFromMessage,
} from './model/workbenchLogic';
import { ConversationStream } from './views/ConversationStream';
import { RightPanel } from './views/RightPanel';
import { ThreadList } from './views/ThreadList';
import { BlackboxWorkspace } from './views/blackbox/BlackboxWorkspace';
import { BlackboxState, BlackboxTab, WorkspaceCanvasMode } from './model/blackboxTypes';
import { CommandPalette } from './widgets/CommandPalette';
import { CreateRepoModal } from './widgets/CreateRepoModal';
import { SettingsModal, SettingsSection } from './widgets/SettingsModal';
import { ShortcutsModal } from './widgets/ShortcutsModal';

function nowTimestamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 5);
}

function buildContextualResponse(
  prompt: string,
  chips: string[],
  mode: AgentMode,
): {
  thought: string;
  toolName: string;
  toolPath: string;
  toolOutput: string;
  reply: string;
} {
  const lower = prompt.toLowerCase();
  const focusPath =
    chips[0] ??
    (lower.includes('diff')
      ? 'src/views/diff_panel.rs'
      : lower.includes('perm')
        ? 'crates/alkaloid-rt/src/permission.rs'
        : lower.includes('theme') || lower.includes('token')
          ? 'tokens.json'
          : lower.includes('composer')
            ? 'src/widgets/composer.rs'
            : 'crates/alkaloid-app/src/acp_driver.rs');

  if (mode === 'plan') {
    return {
      thought: `Parsed request in Plan mode targeting ${focusPath}. Outlining steps without mutating workspace files.`,
      toolName: 'analyze',
      toolPath: focusPath,
      toolOutput: `Indexed 14 symbols in ${focusPath}. No workspace writes performed in Plan mode.`,
      reply: `### Plan for \`${focusPath}\`\n\n1. Inspect callers and state transitions around \`${prompt.slice(0, 48)}\`\n2. Isolate changes behind existing module boundaries\n3. Verify compilation via \`/run cargo check -p alkaloid-app\``,
    };
  }

  if (lower.includes('perm') || lower.includes('approval')) {
    return {
      thought: `Checked ApprovalMode variants and PermissionDecision routing in ${focusPath}.`,
      toolName: 'read_file',
      toolPath: focusPath,
      toolOutput: 'enum ApprovalMode { Supervised, AutoAcceptEdits, FullAccess }',
      reply: `Updated permission policy handling in \`${focusPath}\`.\n\n> In **Supervised** mode, \`/run\` commands check persistent allow rules first and dock to the composer until resolved.`,
    };
  }

  if (lower.includes('diff') || lower.includes('git')) {
    return {
      thought: `Inspected unstaged hunks and inline comment state for ${focusPath}.`,
      toolName: 'read_file',
      toolPath: focusPath,
      toolOutput: 'Loaded line mappings and comment anchors.',
      reply: `Patched \`${focusPath}\` and refreshed the unstaged diff hunk.\n\nOpen the **Diff** tab or click any \`36px\` line-number gutter to attach review notes directly to your prompt.`,
    };
  }

  if (lower.includes('theme') || lower.includes('token') || lower.includes('gpui')) {
    return {
      thought: `Cross-referenced hex tokens in tokens.json against workbench surfaces.`,
      toolName: 'read_file',
      toolPath: 'tokens.json',
      toolOutput: 'Loaded unified tokens (#09090B shell, #0D0D10 pane, #131317 surface, #1A1A20 hairline).',
      reply: `Updated token definitions in \`tokens.json\` (\`#09090B\` shell, \`#0D0D10\` pane, \`#131317\` surface, \`#1A1A20\` hairline).`,
    };
  }

  return {
    thought: `Located references in ${focusPath}${chips.length > 1 ? ` and ${chips.length - 1} attached file(s)` : ''} and applied workspace patch.`,
    toolName: 'read_file',
    toolPath: focusPath,
    toolOutput: `Read ${focusPath} (clean symbol resolution, 0 diagnostics).`,
    reply: `Applied edits to \`${focusPath}\` for "${prompt.slice(0, 72)}${prompt.length > 72 ? '...' : ''}".\n\nCheck the **Diff** tab to review or stage the updated hunk, or run \`/run cargo check\` to verify.`,
  };
}

function buildShellOutput(
  shellCmd: string,
  cwd: string,
  activeRepo: string,
  activeBranch: string,
  knownBranches: string[],
  repoFiles: string[],
  diffHunks: DiffHunk[],
  commits: CommitRecord[],
  customFiles: Record<string, Record<string, string>>,
): string {
  const trimmed = shellCmd.trim();
  if (trimmed === 'pwd') return cwd;
  if (trimmed === 'ls' || trimmed === 'dir') {
    const topLevel = Array.from(
      new Set(
        repoFiles.map((f) => {
          const idx = f.indexOf('/');
          return idx >= 0 ? `${f.slice(0, idx)}/` : f;
        }),
      ),
    ).sort();
    return topLevel.join('  ');
  }
  if (trimmed.startsWith('cat ')) {
    const target = trimmed.slice(4).trim();
    if (!target) return 'cat: missing file operand';
    if (!repoFiles.includes(target)) {
      return `cat: ${target}: No such file in ${activeRepo}`;
    }
    return getWorkspaceFilePreview(target, activeRepo, customFiles);
  }
  if (trimmed === 'git branch' || trimmed === 'git branch -a') {
    return knownBranches.map((b) => (b === activeBranch ? `* ${b}` : `  ${b}`)).join('\n');
  }
  if (trimmed.startsWith('git status')) {
    if (diffHunks.length === 0) {
      return `On branch ${activeBranch}\nRepository: ${activeRepo}\nnothing to commit, working tree clean`;
    }
    return [
      `On branch ${activeBranch}`,
      `Repository: ${activeRepo}`,
      ...diffHunks.map((h) => `${h.staged ? 'M ' : ' M'} ${h.filePath}`),
    ].join('\n');
  }
  if (trimmed.startsWith('git diff --stat')) {
    if (diffHunks.length === 0) return '0 files changed';
    return diffHunks
      .map((h) => {
        const adds = h.lines.filter((l) => l.kind === 'add').length;
        const dels = h.lines.filter((l) => l.kind === 'delete').length;
        return ` ${h.filePath} | +${adds} -${dels}`;
      })
      .join('\n');
  }
  if (trimmed.startsWith('git log')) {
    const branchCommits = commits.filter(
      (c) => c.repo === activeRepo && c.branch === activeBranch,
    );
    if (branchCommits.length === 0) {
      return `8f3a19c (HEAD -> ${activeBranch}) Wire ACP session update stream`;
    }
    return [...branchCommits]
      .reverse()
      .slice(0, 6)
      .map((c) => `${c.id.slice(-7)} (${c.branch}) ${c.message} [${c.timestamp}]`)
      .join('\n');
  }
  if (trimmed.includes('cargo test')) {
    return 'test result: ok. 18 passed; 0 failed; 0 ignored; finished in 0.41s';
  }
  if (trimmed.includes('cargo')) {
    return '    Checking alkaloid-rt v0.4.2\n    Checking alkaloid-ui v0.4.2\n    Checking alkaloid-app v0.4.2\n    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.84s';
  }
  return `Command \`${trimmed}\` exited with status 0.`;
}

export function App() {
  const [hydrated] = useState(() => loadWorkspaceState());

  const [threads, setThreads] = useState<ThreadRow[]>(hydrated.threads);
  const [threadData, setThreadData] = useState<Record<string, ThreadData>>(hydrated.threadData);
  const [repos, setRepos] = useState<RepoConfig[]>(hydrated.repos);
  const [activeRepo, setActiveRepo] = useState<string>(hydrated.activeRepo);
  const [repoBranches, setRepoBranches] = useState<Record<string, string[]>>(hydrated.repoBranches);
  const [commits, setCommits] = useState<CommitRecord[]>(hydrated.commits);
  const [customFiles, setCustomFiles] = useState<Record<string, Record<string, string>>>(
    hydrated.customFiles,
  );
  const [selectedId, setSelectedId] = useState<string | null>(hydrated.selectedId);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [inspectedFile, setInspectedFile] = useState<string | null>(null);
  const [focusedDiffFile, setFocusedDiffFile] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(hydrated.sidebarOpen);
  const [rightPanelOpen, setRightPanelOpen] = useState(hydrated.rightPanelOpen);
  const [sidebarWidth, setSidebarWidth] = useState(hydrated.sidebarWidth);
  const [rightPanelWidth, setRightPanelWidth] = useState(hydrated.rightPanelWidth);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [activeRightTab, setActiveRightTab] = useState<RightTab>(hydrated.activeRightTab);
  const [draggingPane, setDraggingPane] = useState<'sidebar' | 'inspector' | null>(null);

  const [cwd, setCwd] = useState(hydrated.cwd);
  const [defaultModel, setDefaultModel] = useState<string>(hydrated.defaultModel);
  const [agentMode, setAgentMode] = useState<AgentMode>(hydrated.agentMode);
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>(hydrated.approvalMode);
  const [allowRules, setAllowRules] = useState<AllowRule[]>(hydrated.allowRules);
  const [showTokenUsage, setShowTokenUsage] = useState<boolean>(hydrated.showTokenUsage);
  const [autoOpenDiffOnEdit, setAutoOpenDiffOnEdit] = useState<boolean>(
    hydrated.autoOpenDiffOnEdit,
  );
  const [autoFocusTerminalOnRun, setAutoFocusTerminalOnRun] = useState<boolean>(
    hydrated.autoFocusTerminalOnRun,
  );
  const [showTimestamps, setShowTimestamps] = useState<boolean>(hydrated.showTimestamps);
  const [autoExpandTools, setAutoExpandTools] = useState<boolean>(hydrated.autoExpandTools);
  const [autoStageAgentEdits, setAutoStageAgentEdits] = useState<boolean>(
    hydrated.autoStageAgentEdits,
  );
  const [streamDensity, setStreamDensity] = useState<'comfortable' | 'compact'>(
    hydrated.streamDensity,
  );
  const [connections, setConnections] = useState<ModelConnection[]>(hydrated.connections);
  const [customModels, setCustomModels] = useState<ModelDescriptor[]>(hydrated.customModels);
  const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort>(hydrated.reasoningEffort);
  const [settledPreferences, setSettledPreferences] = useState<SettledPreferences>(
    hydrated.settledPreferences,
  );
  const [wideDiff, setWideDiff] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [composerChips, setComposerChips] = useState<string[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);

  const [activeComment, setActiveComment] = useState<ActiveCommentTarget | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteSelectedIndex, setPaletteSelectedIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('workspace');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [createRepoOpen, setCreateRepoOpen] = useState(false);
  const [activeWorkspaceView, setActiveWorkspaceView] = useState<WorkspaceCanvasMode>(
    hydrated.activeWorkspaceView,
  );
  const [activeBlackboxTab, setActiveBlackboxTab] = useState<BlackboxTab>(
    hydrated.activeBlackboxTab,
  );
  const [blackbox, setBlackbox] = useState<BlackboxState>(hydrated.blackbox);

  const [thinkingPhase, setThinkingPhase] = useState(0);
  const [pulseHigh, setPulseHigh] = useState(true);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const streamTimersRef = useRef<number[]>([]);
  const connectionTimersRef = useRef<Record<string, number>>({});
  const pendingBashCommandsRef = useRef<Record<string, string>>({});
  const focusRestoreRef = useRef<{ sidebarOpen: boolean; rightPanelOpen: boolean } | null>(null);

  const isFocusMode = !sidebarOpen && !rightPanelOpen;

  const allModels = useMemo(() => [...MODEL_CATALOG, ...customModels], [customModels]);
  const pendingBlackboxApprovalCount = useMemo(
    () => blackbox.approvalRecords.filter((r) => r.status === 'pending').length,
    [blackbox.approvalRecords],
  );

  useEffect(() => {
    const timers = connectionTimersRef.current;
    return () => {
      for (const timerId of Object.values(timers)) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveWorkspaceState({
        version: 1,
        threads,
        threadData,
        repos,
        activeRepo,
        repoBranches,
        commits,
        selectedId,
        cwd,
        defaultModel,
        agentMode,
        approvalMode,
        allowRules,
        sidebarOpen,
        rightPanelOpen,
        sidebarWidth,
        rightPanelWidth,
        activeRightTab,
        showTokenUsage,
        autoOpenDiffOnEdit,
        autoFocusTerminalOnRun,
        showTimestamps,
        autoExpandTools,
        autoStageAgentEdits,
        streamDensity,
        customFiles,
        connections,
        customModels,
        reasoningEffort,
        settledPreferences,
        activeWorkspaceView,
        activeBlackboxTab,
        blackbox,
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [
    threads,
    threadData,
    repos,
    activeRepo,
    repoBranches,
    commits,
    selectedId,
    cwd,
    defaultModel,
    agentMode,
    approvalMode,
    allowRules,
    sidebarOpen,
    rightPanelOpen,
    sidebarWidth,
    rightPanelWidth,
    activeRightTab,
    showTokenUsage,
    autoOpenDiffOnEdit,
    autoFocusTerminalOnRun,
    showTimestamps,
    autoExpandTools,
    autoStageAgentEdits,
    streamDensity,
    customFiles,
    connections,
    customModels,
    reasoningEffort,
    settledPreferences,
    activeWorkspaceView,
    activeBlackboxTab,
    blackbox,
  ]);

  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showRightPanel = rightPanelOpen && activeWorkspaceView !== 'blackbox';

  const effectiveRightPanelTarget =
    showRightPanel && activeRightTab === 'diff' && wideDiff
      ? Math.max(rightPanelWidth, 640)
      : rightPanelWidth;

  const resolvedPanes = useMemo(
    () =>
      resolvePaneWidths({
        viewportWidth,
        sidebarOpen,
        rightPanelOpen: showRightPanel,
        sidebarWidth,
        rightPanelWidth: effectiveRightPanelTarget,
        bounds: {
          sidebarMin: SHELL_THEME.sidebarMin,
          sidebarMax: SHELL_THEME.sidebarMax,
          inspectorMin: SHELL_THEME.inspectorMin,
          inspectorMax: SHELL_THEME.inspectorMax,
        },
      }),
    [viewportWidth, sidebarOpen, showRightPanel, sidebarWidth, effectiveRightPanelTarget],
  );

  useEffect(() => {
    if (!draggingPane) return;
    const bounds = {
      sidebarMin: SHELL_THEME.sidebarMin,
      sidebarMax: SHELL_THEME.sidebarMax,
      inspectorMin: SHELL_THEME.inspectorMin,
      inspectorMax: SHELL_THEME.inspectorMax,
    };
    const handleMove = (e: PointerEvent) => {
      if (draggingPane === 'sidebar') {
        const clamped = clampSidebarDragWidth(
          e.clientX,
          window.innerWidth,
          rightPanelOpen,
          resolvedPanes.rightPanelWidth,
          bounds,
        );
        setSidebarWidth(clamped);
      } else {
        const clamped = clampInspectorDragWidth(
          e.clientX,
          window.innerWidth,
          sidebarOpen,
          resolvedPanes.sidebarWidth,
          bounds,
        );
        setRightPanelWidth(clamped);
      }
    };
    const handleUp = () => setDraggingPane(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('blur', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('blur', handleUp);
    };
  }, [
    draggingPane,
    sidebarOpen,
    rightPanelOpen,
    resolvedPanes.sidebarWidth,
    resolvedPanes.rightPanelWidth,
  ]);

  const anyWorking = useMemo(
    () => threads.some((t) => t.isThinking || t.hasRunningTool),
    [threads],
  );

  useEffect(() => {
    if (!anyWorking) return;
    const t = window.setInterval(() => {
      setThinkingPhase((p) => (p + 1) % 3);
      setPulseHigh((h) => !h);
    }, 480);
    return () => window.clearInterval(t);
  }, [anyWorking]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isEditingText =
        targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setPaletteQuery('');
        setPaletteSelectedIndex(0);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setActiveWorkspaceView((v) => (v === 'blackbox' ? 'chat' : 'blackbox'));
      } else if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setRightPanelOpen((open) => !open);
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((open) => !open);
      } else if ((mod && e.key === '/') || (!mod && e.key === '?' && !isEditingText)) {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
      } else if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        if (settingsOpen) setSettingsOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
        if (createRepoOpen) setCreateRepoOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paletteOpen, settingsOpen, shortcutsOpen, createRepoOpen]);

  const currentThread = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? null,
    [threads, selectedId],
  );

  const currentData: ThreadData = useMemo(() => {
    if (selectedId && threadData[selectedId]) {
      return threadData[selectedId];
    }
    return {
      entries: [],
      diffHunks: [],
      terminalLines: [],
      isThinking: false,
      backendStatus: { status: 'connected' },
    };
  }, [selectedId, threadData]);

  const suggestions: ComposerSuggestion[] = useMemo(() => {
    const trimmed = composerText.trimStart();
    if (trimmed.startsWith('/')) {
      const query = trimmed.split(/\s+/)[0]?.toLowerCase() ?? '/';
      return SLASH_COMMANDS.filter((c) => c.label.startsWith(query));
    }
    const atMatch = composerText.match(/@([^\s@]*)$/);
    if (atMatch) {
      const q = (atMatch[1] ?? '').toLowerCase();
      return getWorkspaceFiles(currentThread?.repo ?? activeRepo, customFiles)
        .filter((f) => f.toLowerCase().includes(q))
        .slice(0, 6)
        .map((file) => ({
          label: `@${file}`,
          detail: 'workspace file',
          insertText: file,
        }));
    }
    return [];
  }, [composerText, currentThread?.repo, activeRepo, customFiles]);

  const safeSelectedSuggestion =
    suggestions.length > 0 ? Math.min(selectedSuggestion, suggestions.length - 1) : 0;

  const clearTimers = useCallback(() => {
    for (const id of streamTimersRef.current) {
      window.clearTimeout(id);
    }
    streamTimersRef.current = [];
  }, []);

  const handleNewThread = useCallback(
    (targetRepo?: string) => {
      const nextNum = threads.length + 1;
      const id = `local-${String(nextNum).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;
      const repoName = targetRepo ?? currentThread?.repo ?? activeRepo ?? 'alkaloid';
      const repoCfg = repos.find((r) => r.name === repoName);
      const knownBranches =
        repoBranches[repoName] ??
        INITIAL_REPO_BRANCHES[repoName] ??
        [repoCfg?.defaultBranch ?? 'main'];
      const activeBranch =
        targetRepo && targetRepo !== currentThread?.repo
          ? (repoCfg?.defaultBranch ?? knownBranches[0] ?? 'main')
          : (currentThread?.branch ?? repoCfg?.defaultBranch ?? knownBranches[0] ?? 'main');

      const newRow: ThreadRow = {
        id,
        title: 'Workspace session',
        state: 'active',
        updatedLabel: 'now',
        repo: repoName,
        branch: activeBranch,
        branches: knownBranches,
        model: currentThread?.model ?? defaultModel,
        tokenCount: 0,
        maxTokens: 200000,
        isThinking: false,
        hasRunningTool: false,
      };
      setThreads((prev) => [newRow, ...prev]);
      setActiveRepo(repoName);
      if (repoCfg) setCwd(repoCfg.cwd);
      setRepoBranches((prev) => ({
        ...prev,
        [repoName]: Array.from(new Set([...(prev[repoName] ?? knownBranches), activeBranch])),
      }));
      setThreadData((prev) => ({
        ...prev,
        [id]: {
          entries: [],
          diffHunks: [],
          terminalLines: [],
          isThinking: false,
          backendStatus: { status: 'connected' },
        },
      }));
      setSelectedId(id);
      setActiveWorkspaceView('chat');
      setActiveComment(null);
      setInspectedFile(null);
      if (!sidebarOpen) setSidebarOpen(true);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [
      threads.length,
      currentThread?.repo,
      currentThread?.branch,
      currentThread?.model,
      activeRepo,
      repos,
      repoBranches,
      defaultModel,
      sidebarOpen,
    ],
  );

  const handleCreateRepo = useCallback(
    (newRepo: RepoConfig) => {
      setRepos((prev) => [...prev, newRepo]);
      setRepoBranches((prev) => ({
        ...prev,
        [newRepo.name]: [newRepo.defaultBranch],
      }));
      setActiveRepo(newRepo.name);
      setCwd(newRepo.cwd);
      setCreateRepoOpen(false);

      const id = `local-${String(threads.length + 1).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;
      const newRow: ThreadRow = {
        id,
        title: 'Workspace session',
        state: 'active',
        updatedLabel: 'now',
        repo: newRepo.name,
        branch: newRepo.defaultBranch,
        branches: [newRepo.defaultBranch],
        model: defaultModel,
        tokenCount: 0,
        maxTokens: 200000,
        isThinking: false,
        hasRunningTool: false,
      };
      setThreads((prev) => [newRow, ...prev]);
      setThreadData((prev) => ({
        ...prev,
        [id]: {
          entries: [],
          diffHunks: [],
          terminalLines: [],
          isThinking: false,
          backendStatus: { status: 'connected' },
        },
      }));
      setSelectedId(id);
      setActiveWorkspaceView('chat');
      setActiveComment(null);
      setInspectedFile(null);
      if (!sidebarOpen) setSidebarOpen(true);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [threads.length, defaultModel, sidebarOpen],
  );

  const handleSwitchBranch = useCallback((threadId: string, branch: string) => {
    setThreads((prev) => {
      const target = prev.find((r) => r.id === threadId);
      if (!target) return prev;
      const repo = target.repo;
      setRepoBranches((rb) => {
        const nextList = Array.from(new Set([...(rb[repo] ?? target.branches ?? []), branch]));
        return { ...rb, [repo]: nextList };
      });
      return prev.map((r) => {
        if (r.id === threadId) {
          return {
            ...r,
            branch,
            branches: Array.from(new Set([...r.branches, branch])),
            updatedLabel: 'now',
          };
        }
        if (r.repo === repo) {
          return {
            ...r,
            branches: Array.from(new Set([...r.branches, branch])),
          };
        }
        return r;
      });
    });
  }, []);

  const handleCreateBranch = useCallback((threadId: string, repo: string, branchName: string) => {
    setRepoBranches((prev) => ({
      ...prev,
      [repo]: Array.from(new Set([...(prev[repo] ?? ['main']), branchName])),
    }));
    setThreads((prev) =>
      prev.map((r) => {
        if (r.id === threadId) {
          return {
            ...r,
            branch: branchName,
            branches: Array.from(new Set([...r.branches, branchName])),
            updatedLabel: 'now',
          };
        }
        if (r.repo === repo) {
          return {
            ...r,
            branches: Array.from(new Set([...r.branches, branchName])),
          };
        }
        return r;
      }),
    );
  }, []);

  const handleDeleteBranch = useCallback(
    (repo: string, branchName: string) => {
      if (branchName === 'main') return;
      const fallbackBranch =
        repos.find((r) => r.name === repo)?.defaultBranch ?? 'main';
      setRepoBranches((prev) => {
        const current = prev[repo] ?? [fallbackBranch];
        const next = current.filter((b) => b !== branchName);
        return {
          ...prev,
          [repo]: next.length > 0 ? next : [fallbackBranch],
        };
      });
      setThreads((prev) =>
        prev.map((r) => {
          if (r.repo !== repo) return r;
          const nextBranches = r.branches.filter((b) => b !== branchName);
          const safeBranches =
            nextBranches.length > 0 ? nextBranches : [fallbackBranch];
          return {
            ...r,
            branch: r.branch === branchName ? (safeBranches[0] ?? fallbackBranch) : r.branch,
            branches: safeBranches,
          };
        }),
      );
    },
    [repos],
  );

  const handleDuplicateThread = useCallback(
    (sourceId: string) => {
      const sourceRow = threads.find((t) => t.id === sourceId);
      if (!sourceRow) return;
      const newId = `local-dup-${Date.now().toString().slice(-6)}`;
      const sourceData = threadData[sourceId];
      const clonedRow: ThreadRow = {
        ...sourceRow,
        id: newId,
        title: `${sourceRow.title} (copy)`,
        state: 'active',
        updatedLabel: 'now',
        isThinking: false,
        hasRunningTool: false,
      };
      const clonedData: ThreadData = sourceData
        ? {
            ...sourceData,
            isThinking: false,
            entries: sourceData.entries.map((e) => ({ ...e })),
            diffHunks: sourceData.diffHunks.map((h) => ({
              ...h,
              lines: [...h.lines],
              comments: [...h.comments],
            })),
            terminalLines: [...sourceData.terminalLines],
          }
        : {
            entries: [],
            diffHunks: [],
            terminalLines: [],
            isThinking: false,
            backendStatus: { status: 'connected' },
          };

      setThreads((prev) => [clonedRow, ...prev]);
      setThreadData((prev) => ({ ...prev, [newId]: clonedData }));
      setSelectedId(newId);
      setInspectedFile(null);
      setActiveComment(null);
    },
    [threads, threadData],
  );

  const handleTogglePin = useCallback((id: string) => {
    setThreads((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, state: r.state === 'pinned' ? 'active' : 'pinned' } : r,
      ),
    );
  }, []);

  const appendTerminalLines = useCallback(
    (threadId: string, newLines: Array<{ isInput: boolean; text: string }>) => {
      setThreadData((prev) => {
        const data = prev[threadId];
        if (!data) return prev;
        let nextId = (data.terminalLines[data.terminalLines.length - 1]?.id ?? 0) + 1;
        const mapped = newLines.map((l) => ({ ...l, id: nextId++ }));
        return {
          ...prev,
          [threadId]: {
            ...data,
            terminalLines: [...data.terminalLines, ...mapped],
          },
        };
      });
    },
    [],
  );

  const executeShellCommand = useCallback(
    (targetId: string, shellCmd: string) => {
      const targetRow = threads.find((t) => t.id === targetId);
      const repoName = targetRow?.repo ?? activeRepo;
      const activeBranch = targetRow?.branch ?? 'main';
      const knownBranches = repoBranches[repoName] ?? targetRow?.branches ?? [activeBranch];
      const repoFiles = getWorkspaceFiles(repoName, customFiles);
      const hunks = threadData[targetId]?.diffHunks ?? [];
      const toolId = `tc-${Date.now()}`;

      setThreadData((prev) => {
        const data = prev[targetId];
        if (!data) return prev;
        return {
          ...prev,
          [targetId]: {
            ...data,
            isThinking: true,
            entries: [
              ...data.entries,
              {
                kind: 'tool-call',
                item: {
                  id: toolId,
                  toolName: 'bash',
                  targetPath: shellCmd,
                  status: 'running',
                  durationLabel: '...',
                  args: JSON.stringify({ command: shellCmd, cwd }),
                  output: 'Running...',
                  expanded: autoExpandTools,
                },
              },
            ],
          },
        };
      });
      if (autoFocusTerminalOnRun) {
        setRightPanelOpen(true);
        setActiveRightTab('terminal');
      }

      setThreads((prev) =>
        prev.map((r) =>
          r.id === targetId ? { ...r, isThinking: true, hasRunningTool: true } : r,
        ),
      );

      const t = window.setTimeout(() => {
        const outText = buildShellOutput(
          shellCmd,
          cwd,
          repoName,
          activeBranch,
          knownBranches,
          repoFiles,
          hunks,
          commits,
          customFiles,
        );

        appendTerminalLines(targetId, [
          { isInput: true, text: shellCmd },
          ...outText.split('\n').map((line) => ({ isInput: false, text: line })),
        ]);

        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          return {
            ...prev,
            [targetId]: {
              ...data,
              isThinking: false,
              entries: [
                ...data.entries.map((e) =>
                  e.kind === 'tool-call' && e.item.id === toolId
                    ? {
                        ...e,
                        item: {
                          ...e.item,
                          status: 'done' as const,
                          durationLabel: '84ms',
                          output: outText,
                        },
                      }
                    : e,
                ),
                {
                  kind: 'message',
                  message: {
                    id: `msg-${Date.now() + 1}`,
                    role: 'agent',
                    body: `Executed \`${shellCmd}\` in \`${cwd}\`:\n\n\`\`\`text\n${outText}\n\`\`\``,
                    timestamp: nowTimestamp(),
                  },
                },
              ],
            },
          };
        });

        setThreads((prev) =>
          prev.map((r) =>
            r.id === targetId
              ? {
                  ...r,
                  isThinking: false,
                  hasRunningTool: false,
                  tokenCount: r.tokenCount + 420,
                }
              : r,
          ),
        );
      }, 640);

      streamTimersRef.current = [...streamTimersRef.current, t];
    },
    [
      threads,
      activeRepo,
      repoBranches,
      cwd,
      customFiles,
      threadData,
      commits,
      appendTerminalLines,
      autoExpandTools,
      autoFocusTerminalOnRun,
    ],
  );

  const triggerSend = useCallback(
    (overrideText?: string) => {
      if (!selectedId) return;
      const raw = (overrideText ?? composerText).trim();
      if (!raw && composerChips.length === 0) return;

      const targetId = selectedId;

      if (raw === '/plan') {
        setAgentMode('plan');
        if (!overrideText) setComposerText('');
        return;
      }
      if (raw === '/build') {
        setAgentMode('build');
        if (!overrideText) setComposerText('');
        return;
      }
      if (raw === '/diff') {
        setRightPanelOpen(true);
        setActiveRightTab('diff');
        if (!overrideText) setComposerText('');
        return;
      }
      if (raw === '/clear') {
        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          return { ...prev, [targetId]: { ...data, entries: [], isThinking: false } };
        });
        if (!overrideText) setComposerText('');
        return;
      }

      const activeChips = [...composerChips];
      const bodyWithChips =
        activeChips.length > 0
          ? `${raw}${raw ? '\n\n' : ''}${activeChips.map((c) => `@${c}`).join('  ')}`
          : raw;

      if (!overrideText) {
        setComposerText('');
        setComposerChips([]);
        setSelectedSuggestion(0);
      }

      const userMsgId = `msg-${Date.now()}`;
      setThreadData((prev) => {
        const data = prev[targetId];
        if (!data) return prev;
        return {
          ...prev,
          [targetId]: {
            ...data,
            isThinking: true,
            entries: [
              ...data.entries,
              {
                kind: 'message',
                message: {
                  id: userMsgId,
                  role: 'you',
                  body: bodyWithChips,
                  timestamp: nowTimestamp(),
                },
              },
            ],
          },
        };
      });

      setThreads((prev) =>
        prev.map((row) =>
          row.id === targetId
            ? {
                ...row,
                title:
                  row.title === 'Workspace session'
                    ? raw.slice(0, 38) + (raw.length > 38 ? '...' : '')
                    : row.title,
                updatedLabel: 'now',
                isThinking: true,
                tokenCount: row.tokenCount + Math.max(180, bodyWithChips.length * 4),
              }
            : row,
        ),
      );

      clearTimers();

      if (raw.startsWith('/run ')) {
        const shellCmd = raw.slice(5).trim();
        if (!shellCmd) {
          setThreadData((prev) => {
            const data = prev[targetId];
            if (!data) return prev;
            return { ...prev, [targetId]: { ...data, isThinking: false } };
          });
          setThreads((prev) =>
            prev.map((r) => (r.id === targetId ? { ...r, isThinking: false } : r)),
          );
          return;
        }

        const allowed = isToolActionAllowed('bash', shellCmd, approvalMode, allowRules);
        if (!allowed) {
          const permId = `perm-${Date.now()}`;
          pendingBashCommandsRef.current[permId] = shellCmd;

          setThreadData((prev) => {
            const data = prev[targetId];
            if (!data) return prev;
            return {
              ...prev,
              [targetId]: {
                ...data,
                isThinking: false,
                entries: [
                  ...data.entries,
                  {
                    kind: 'permission',
                    permission: {
                      id: permId,
                      request: { toolName: 'bash', rawCommand: shellCmd },
                      decision: null,
                    },
                  },
                ],
              },
            };
          });
          setThreads((prev) =>
            prev.map((r) => (r.id === targetId ? { ...r, isThinking: false } : r)),
          );
          return;
        }

        executeShellCommand(targetId, shellCmd);
        return;
      }

      const contextual = buildContextualResponse(raw, activeChips, agentMode);
      const readToolId = `tc-read-${Date.now()}`;
      const editToolId = `tc-edit-${Date.now() + 1}`;
      const thoughtId = `th-${Date.now()}`;

      if (agentMode === 'plan') {
        const t1 = window.setTimeout(() => {
          setThreadData((prev) => {
            const data = prev[targetId];
            if (!data) return prev;
            return {
              ...prev,
              [targetId]: {
                ...data,
                entries: [
                  ...data.entries,
                  {
                    kind: 'thought',
                    thought: {
                      id: thoughtId,
                      durationLabel: '...',
                      summary: contextual.thought,
                      expanded: false,
                    },
                  },
                  {
                    kind: 'tool-call',
                    item: {
                      id: readToolId,
                      toolName: contextual.toolName,
                      targetPath: contextual.toolPath,
                      status: 'running',
                      durationLabel: '...',
                      args: JSON.stringify({ target: contextual.toolPath, mode: 'plan' }),
                      output: 'Indexing...',
                      expanded: autoExpandTools,
                    },
                  },
                ],
              },
            };
          });
        }, 240);

        const t2 = window.setTimeout(() => {
          setThreadData((prev) => {
            const data = prev[targetId];
            if (!data) return prev;
            return {
              ...prev,
              [targetId]: {
                ...data,
                isThinking: false,
                entries: [
                  ...data.entries.map((e) => {
                    if (e.kind === 'thought' && e.thought.id === thoughtId) {
                      return { ...e, thought: { ...e.thought, durationLabel: '1s' } };
                    }
                    if (e.kind === 'tool-call' && e.item.id === readToolId) {
                      return {
                        ...e,
                        item: {
                          ...e.item,
                          status: 'done' as const,
                          durationLabel: '42ms',
                          output: contextual.toolOutput,
                        },
                      };
                    }
                    return e;
                  }),
                  {
                    kind: 'message',
                    message: {
                      id: `msg-${Date.now() + 2}`,
                      role: 'agent',
                      body: contextual.reply,
                      timestamp: nowTimestamp(),
                    },
                  },
                ],
              },
            };
          });
          setThreads((prev) =>
            prev.map((r) =>
              r.id === targetId ? { ...r, isThinking: false, tokenCount: r.tokenCount + 460 } : r,
            ),
          );
        }, 860);

        streamTimersRef.current = [t1, t2];
        return;
      }

      // Build mode: thought first, then read_file -> edit_file -> live diff hunk update
      const t1 = window.setTimeout(() => {
        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          return {
            ...prev,
            [targetId]: {
              ...data,
              entries: [
                ...data.entries,
                {
                  kind: 'thought',
                  thought: {
                    id: thoughtId,
                    durationLabel: '...',
                    summary: contextual.thought,
                    expanded: false,
                  },
                },
                {
                  kind: 'tool-call',
                  item: {
                    id: readToolId,
                    toolName: 'read_file',
                    targetPath: contextual.toolPath,
                    status: 'running',
                    durationLabel: '...',
                    args: JSON.stringify({ path: contextual.toolPath }),
                    output: 'Reading...',
                    expanded: autoExpandTools,
                  },
                },
              ],
            },
          };
        });
      }, 220);

      const t2 = window.setTimeout(() => {
        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          return {
            ...prev,
            [targetId]: {
              ...data,
              entries: [
                ...data.entries.map((e) =>
                  e.kind === 'tool-call' && e.item.id === readToolId
                    ? {
                        ...e,
                        item: {
                          ...e.item,
                          status: 'done' as const,
                          durationLabel: '34ms',
                          output: contextual.toolOutput,
                        },
                      }
                    : e,
                ),
                {
                  kind: 'tool-call',
                  item: {
                    id: editToolId,
                    toolName: 'edit_file',
                    targetPath: contextual.toolPath,
                    status: 'running',
                    durationLabel: '...',
                    args: JSON.stringify({ path: contextual.toolPath, hunks: 1 }),
                    output: 'Applying patch...',
                    expanded: autoExpandTools,
                  },
                },
              ],
            },
          };
        });
      }, 600);

      const t3 = window.setTimeout(() => {
        const rawHunk = buildSimulatedEditHunk(contextual.toolPath, raw);
        const newHunk = autoStageAgentEdits ? { ...rawHunk, staged: true } : rawHunk;
        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          const hasExisting = data.diffHunks.some((h) => h.filePath === contextual.toolPath);
          const nextHunks = hasExisting
            ? data.diffHunks.map((h) => (h.filePath === contextual.toolPath ? newHunk : h))
            : [...data.diffHunks, newHunk];

          return {
            ...prev,
            [targetId]: {
              ...data,
              isThinking: false,
              diffHunks: nextHunks,
              entries: [
                ...data.entries.map((e) => {
                  if (e.kind === 'thought' && e.thought.id === thoughtId) {
                    return { ...e, thought: { ...e.thought, durationLabel: '1s' } };
                  }
                  if (e.kind === 'tool-call' && e.item.id === editToolId) {
                    return {
                      ...e,
                      item: {
                        ...e.item,
                        status: 'done' as const,
                        durationLabel: '58ms',
                        output: `Applied 1 hunk (+3 -1 lines) in ${contextual.toolPath}.`,
                      },
                    };
                  }
                  return e;
                }),
                {
                  kind: 'message',
                  message: {
                    id: `msg-${Date.now() + 3}`,
                    role: 'agent',
                    body: contextual.reply,
                    timestamp: nowTimestamp(),
                  },
                },
              ],
            },
          };
        });
        setThreads((prev) =>
          prev.map((r) =>
            r.id === targetId ? { ...r, isThinking: false, tokenCount: r.tokenCount + 640 } : r,
          ),
        );
        if (autoOpenDiffOnEdit) {
          setRightPanelOpen(true);
          setActiveRightTab('diff');
        }
      }, 1020);

      streamTimersRef.current = [t1, t2, t3];
    },
    [
      selectedId,
      composerText,
      composerChips,
      agentMode,
      approvalMode,
      allowRules,
      autoOpenDiffOnEdit,
      autoExpandTools,
      autoStageAgentEdits,
      clearTimers,
      executeShellCommand,
    ],
  );

  const handleStop = useCallback(() => {
    clearTimers();
    if (!selectedId) return;
    setThreadData((prev) => {
      const data = prev[selectedId];
      if (!data) return prev;
      return {
        ...prev,
        [selectedId]: {
          ...data,
          isThinking: false,
          entries: data.entries.map((e) => {
            if (e.kind === 'thought' && e.thought.durationLabel === '...') {
              return { ...e, thought: { ...e.thought, durationLabel: 'stopped' } };
            }
            if (e.kind === 'tool-call' && e.item.status === 'running') {
              return {
                ...e,
                item: {
                  ...e.item,
                  status: 'error',
                  durationLabel: 'stopped',
                  output: 'Interrupted by user.',
                },
              };
            }
            return e;
          }),
        },
      };
    });
    setThreads((prev) =>
      prev.map((r) =>
        r.id === selectedId ? { ...r, isThinking: false, hasRunningTool: false } : r,
      ),
    );
  }, [clearTimers, selectedId]);

  const handlePermissionDecide = useCallback(
    (permId: string, decision: PermissionDecision) => {
      if (!selectedId) return;

      const targetId = selectedId;
      const existingData = threadData[targetId];
      const matched = existingData?.entries.find(
        (e) => e.kind === 'permission' && e.permission.id === permId,
      );
      const toolName =
        matched && matched.kind === 'permission' ? matched.permission.request.toolName : 'bash';
      const cmd =
        pendingBashCommandsRef.current[permId] ??
        (matched && matched.kind === 'permission'
          ? (matched.permission.request.rawCommand ??
            matched.permission.request.path ??
            toolName)
          : 'cargo check -p alkaloid-app');
      delete pendingBashCommandsRef.current[permId];

      if (decision === 'allow-always') {
        setAllowRules((prev) => {
          if (prev.some((r) => r.toolName === toolName && r.pattern === cmd)) {
            return prev;
          }
          return [
            ...prev,
            {
              id: `rule-${Date.now()}`,
              toolName,
              pattern: cmd,
              createdAt: nowTimestamp(),
            },
          ];
        });
      }

      setThreadData((prev) => {
        const data = prev[targetId];
        if (!data) return prev;
        return {
          ...prev,
          [targetId]: {
            ...data,
            entries: data.entries.map((e) =>
              e.kind === 'permission' && e.permission.id === permId
                ? { ...e, permission: { ...e.permission, decision } }
                : e,
            ),
          },
        };
      });

      if (decision === 'allow-once' || decision === 'allow-always') {
        executeShellCommand(targetId, cmd);
      } else if (decision === 'deny') {
        setThreadData((prev) => {
          const data = prev[targetId];
          if (!data) return prev;
          return {
            ...prev,
            [targetId]: {
              ...data,
              isThinking: false,
              entries: [
                ...data.entries,
                {
                  kind: 'message',
                  message: {
                    id: `msg-deny-${Date.now()}`,
                    role: 'agent',
                    body: `Permission denied for \`${cmd}\`.`,
                    timestamp: nowTimestamp(),
                  },
                },
              ],
            },
          };
        });
      }
    },
    [selectedId, threadData, executeShellCommand],
  );

  const handleApplySuggestion = useCallback(
    (index: number) => {
      const suggestion = suggestions[index];
      if (!suggestion) return;
      if (suggestion.label.startsWith('@')) {
        const stripped = composerText.replace(/@([^\s@]*)$/, '').trimEnd();
        setComposerText(stripped ? `${stripped} ` : '');
        setComposerChips((prev) =>
          prev.includes(suggestion.insertText) ? prev : [...prev, suggestion.insertText],
        );
      } else {
        setComposerText(suggestion.insertText);
      }
      setSelectedSuggestion(0);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [suggestions, composerText],
  );

  const handleExportMarkdown = useCallback(() => {
    if (!currentThread) return;
    const md = formatSessionMarkdown(currentThread, currentData, commits);
    navigator.clipboard?.writeText(md).catch(() => {});

    try {
      const slug =
        currentThread.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'session';
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Clipboard copy already succeeded
    }
  }, [currentThread, currentData, commits]);

  const handleExportText = useCallback(() => {
    if (!currentThread) return;
    const txt = formatSessionPlainText(currentThread, currentData, commits);
    navigator.clipboard?.writeText(txt).catch(() => {});

    try {
      const slug =
        currentThread.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'session';
      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Clipboard copy already succeeded
    }
  }, [currentThread, currentData, commits]);

  const handleExportBackupJson = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      threads,
      threadData,
      repos,
      activeRepo,
      repoBranches,
      commits,
      allowRules,
      customFiles,
    };
    const json = JSON.stringify(payload, null, 2);
    navigator.clipboard?.writeText(json).catch(() => {});
    try {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'alkaloid-workspace-backup.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore blob fallback
    }
  }, [threads, threadData, repos, activeRepo, repoBranches, commits, allowRules, customFiles]);

  const handleUpdateConnection = useCallback(
    (id: ProviderId, patch: Partial<ModelConnection>) => {
      setConnections((prev) =>
        prev.map((conn) => (conn.id === id ? { ...conn, ...patch } : conn)),
      );
    },
    [],
  );

  const handleTestConnection = useCallback((id: ProviderId) => {
    const existingTimer = connectionTimersRef.current[id];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    setConnections((prev) =>
      prev.map((conn) =>
        conn.id === id ? { ...conn, status: 'checking', latencyMs: null } : conn,
      ),
    );
    connectionTimersRef.current[id] = window.setTimeout(() => {
      setConnections((prev) =>
        prev.map((conn) => {
          if (conn.id !== id) return conn;
          const endpoint = conn.endpoint.trim();
          const valid = /^https?:\/\/.+/.test(endpoint);
          if (!valid) {
            return { ...conn, status: 'error', latencyMs: null };
          }
          const latency = 36 + ((id.length * 9 + endpoint.length) % 28);
          return {
            ...conn,
            enabled: true,
            status: 'connected',
            latencyMs: latency,
          };
        }),
      );
      delete connectionTimersRef.current[id];
    }, 340);
  }, []);

  const handleAddCustomModel = useCallback((model: ModelDescriptor) => {
    setCustomModels((prev) => {
      const filtered = prev.filter((item) => item.id !== model.id);
      return [...filtered, model];
    });
    setConnections((prev) =>
      prev.map((conn) =>
        conn.id === model.providerId && !conn.enabled ? { ...conn, enabled: true } : conn,
      ),
    );
  }, []);

  const handleRemoveCustomModel = useCallback(
    (modelId: string) => {
      setCustomModels((prev) => prev.filter((item) => item.id !== modelId));
      setDefaultModel((cur) => (cur === modelId ? 'sonnet-4' : cur));
      setThreads((prev) =>
        prev.map((t) => (t.model === modelId ? { ...t, model: 'sonnet-4' } : t)),
      );
    },
    [],
  );

  const handleChangeSettledPreferences = useCallback(
    (patch: Partial<SettledPreferences>) => {
      setSettledPreferences((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const handleToggleThreadTag = useCallback((threadId: string, rawTag: string) => {
    const tag = normalizeSessionTag(rawTag);
    if (!tag) return;
    setThreads((prev) =>
      prev.map((row) => {
        if (row.id !== threadId) return row;
        const existing = row.tags ?? [];
        const hasTag = existing.includes(tag);
        return {
          ...row,
          tags: hasTag ? existing.filter((t) => t !== tag) : [...existing, tag],
        };
      }),
    );
  }, []);

  const handleUpdateSettledRow = useCallback(
    (
      threadId: string,
      patch: Partial<
        Pick<ThreadRow, 'settledHighlight' | 'settledDimTitle' | 'settledNote' | 'tags'>
      >,
    ) => {
      setThreads((prev) =>
        prev.map((row) => (row.id === threadId ? { ...row, ...patch } : row)),
      );
    },
    [],
  );

  const handleExportSettingsJson = useCallback(() => {
    const payload = buildSettingsExportPayload({
      defaultModel,
      agentMode,
      approvalMode,
      cwd,
      activeRepo,
      repos,
      allowRules,
      sidebarOpen,
      rightPanelOpen,
      sidebarWidth,
      rightPanelWidth,
      activeRightTab,
      showTokenUsage,
      autoOpenDiffOnEdit,
      autoFocusTerminalOnRun,
      showTimestamps,
      autoExpandTools,
      autoStageAgentEdits,
      streamDensity,
      reasoningEffort,
      settledPreferences,
      connections,
      customModels,
    });
    const json = JSON.stringify(payload, null, 2);
    navigator.clipboard?.writeText(json).catch(() => {});
    try {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'alkaloid-settings.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore blob fallback
    }
  }, [
    defaultModel,
    agentMode,
    approvalMode,
    cwd,
    activeRepo,
    repos,
    allowRules,
    sidebarOpen,
    rightPanelOpen,
    sidebarWidth,
    rightPanelWidth,
    activeRightTab,
    showTokenUsage,
    autoOpenDiffOnEdit,
    autoFocusTerminalOnRun,
    showTimestamps,
    autoExpandTools,
    autoStageAgentEdits,
    streamDensity,
    reasoningEffort,
    settledPreferences,
    connections,
    customModels,
  ]);

  const handleResetSettingsToDefaults = useCallback(() => {
    const defaults = createDefaultWorkspaceState();
    const fallbackRepo = repos.some((r) => r.name === defaults.activeRepo)
      ? defaults.activeRepo
      : (repos[0]?.name ?? defaults.activeRepo);
    const fallbackRepoCfg = repos.find((r) => r.name === fallbackRepo);

    setDefaultModel(defaults.defaultModel);
    setAgentMode(defaults.agentMode);
    setApprovalMode(defaults.approvalMode);
    setActiveRepo(fallbackRepo);
    setCwd(fallbackRepoCfg?.cwd ?? defaults.cwd);
    setAllowRules(defaults.allowRules);
    setSidebarOpen(defaults.sidebarOpen);
    setRightPanelOpen(defaults.rightPanelOpen);
    setSidebarWidth(defaults.sidebarWidth);
    setRightPanelWidth(defaults.rightPanelWidth);
    setActiveRightTab(defaults.activeRightTab);
    setShowTokenUsage(defaults.showTokenUsage);
    setAutoOpenDiffOnEdit(defaults.autoOpenDiffOnEdit);
    setAutoFocusTerminalOnRun(defaults.autoFocusTerminalOnRun);
    setShowTimestamps(defaults.showTimestamps);
    setAutoExpandTools(defaults.autoExpandTools);
    setAutoStageAgentEdits(defaults.autoStageAgentEdits);
    setStreamDensity(defaults.streamDensity);
    setConnections(defaults.connections);
    setCustomModels(defaults.customModels);
    setReasoningEffort(defaults.reasoningEffort);
    setSettledPreferences(defaults.settledPreferences);
    setWideDiff(false);
  }, [repos]);

  const handleCreateCustomFile = useCallback(
    (filePath: string) => {
      const repo = currentThread?.repo ?? activeRepo;
      const initialContent = `// ${repo}/${filePath}\nexport function init(): void {\n  // TODO\n}\n`;
      setCustomFiles((prev) => ({
        ...prev,
        [repo]: {
          ...(prev[repo] ?? {}),
          [filePath]: prev[repo]?.[filePath] ?? initialContent,
        },
      }));
      if (selectedId) {
        const hunk = buildEditedFileHunk(filePath, '', initialContent);
        if (hunk) {
          setThreadData((prev) => {
            const data = prev[selectedId];
            if (!data) return prev;
            const exists = data.diffHunks.some((h) => h.filePath === filePath);
            if (exists) return prev;
            return {
              ...prev,
              [selectedId]: {
                ...data,
                diffHunks: [...data.diffHunks, hunk],
              },
            };
          });
        }
      }
    },
    [currentThread?.repo, activeRepo, selectedId],
  );

  const handleSaveCustomFile = useCallback(
    (filePath: string, nextContent: string, previousContent: string) => {
      const repo = currentThread?.repo ?? activeRepo;
      setCustomFiles((prev) => ({
        ...prev,
        [repo]: {
          ...(prev[repo] ?? {}),
          [filePath]: nextContent,
        },
      }));
      if (!selectedId) return;
      const hunk = buildEditedFileHunk(filePath, previousContent, nextContent);
      if (!hunk) return;
      const finalHunk = autoStageAgentEdits ? { ...hunk, staged: true } : hunk;
      setThreadData((prev) => {
        const data = prev[selectedId];
        if (!data) return prev;
        const hasExisting = data.diffHunks.some((h) => h.filePath === filePath);
        return {
          ...prev,
          [selectedId]: {
            ...data,
            diffHunks: hasExisting
              ? data.diffHunks.map((h) => (h.filePath === filePath ? finalHunk : h))
              : [...data.diffHunks, finalHunk],
          },
        };
      });
    },
    [currentThread?.repo, activeRepo, selectedId, autoStageAgentEdits],
  );

  const handleDiscardHunk = useCallback(
    (hunkId: string) => {
      if (!selectedId) return;
      const targetHunk = threadData[selectedId]?.diffHunks.find((h) => h.id === hunkId);
      setThreadData((prev) => {
        const data = prev[selectedId];
        if (!data) return prev;
        return {
          ...prev,
          [selectedId]: {
            ...data,
            diffHunks: data.diffHunks.filter((h) => h.id !== hunkId),
          },
        };
      });
      if (targetHunk) {
        const repo = currentThread?.repo ?? activeRepo;
        setCustomFiles((prev) => {
          const repoMap = prev[repo];
          if (!repoMap || !(targetHunk.filePath in repoMap)) return prev;
          const nextRepoMap = { ...repoMap };
          delete nextRepoMap[targetHunk.filePath];
          return { ...prev, [repo]: nextRepoMap };
        });
      }
    },
    [selectedId, threadData, currentThread?.repo, activeRepo],
  );

  const handleForkFromMessage = useCallback(
    (messageId: string) => {
      if (!selectedId || !currentThread) return;
      const sourceData = threadData[selectedId];
      if (!sourceData) return;

      const forkedId = `local-fork-${Date.now().toString().slice(-6)}`;
      const forkedEntries = forkEntriesUpToMessage(sourceData.entries, messageId);
      const forkedRow: ThreadRow = {
        ...currentThread,
        id: forkedId,
        title: `${currentThread.title} (fork)`,
        state: 'active',
        updatedLabel: 'now',
        isThinking: false,
        hasRunningTool: false,
      };
      const forkedData: ThreadData = {
        ...sourceData,
        isThinking: false,
        entries: forkedEntries,
        diffHunks: sourceData.diffHunks.map((h) => ({
          ...h,
          lines: [...h.lines],
          comments: [...h.comments],
        })),
        terminalLines: [...sourceData.terminalLines],
      };

      setThreads((prev) => [forkedRow, ...prev]);
      setThreadData((prev) => ({ ...prev, [forkedId]: forkedData }));
      setSelectedId(forkedId);
      setInspectedFile(null);
      setActiveComment(null);
    },
    [selectedId, currentThread, threadData],
  );

  const handleUndoUserMessage = useCallback(
    (messageId: string) => {
      if (!selectedId) return;
      const data = threadData[selectedId];
      if (!data) return;
      clearTimers();
      const { entries: truncated, removedBody } = undoEntriesFromMessage(data.entries, messageId);
      setThreadData((prev) => {
        const cur = prev[selectedId];
        if (!cur) return prev;
        return {
          ...prev,
          [selectedId]: {
            ...cur,
            isThinking: false,
            entries: truncated,
          },
        };
      });
      setThreads((prev) =>
        prev.map((r) =>
          r.id === selectedId ? { ...r, isThinking: false, hasRunningTool: false } : r,
        ),
      );
      if (removedBody !== null) {
        setComposerText(removedBody);
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [selectedId, threadData, clearTimers],
  );

  const handleEditUserMessage = useCallback(
    (messageId: string, nextBody: string) => {
      if (!selectedId) return;
      const data = threadData[selectedId];
      if (!data) return;
      clearTimers();
      const { entries: truncated } = undoEntriesFromMessage(data.entries, messageId);
      setThreadData((prev) => {
        const cur = prev[selectedId];
        if (!cur) return prev;
        return {
          ...prev,
          [selectedId]: {
            ...cur,
            isThinking: false,
            entries: truncated,
          },
        };
      });
      setThreads((prev) =>
        prev.map((r) =>
          r.id === selectedId ? { ...r, isThinking: false, hasRunningTool: false } : r,
        ),
      );
      window.setTimeout(() => {
        triggerSend(nextBody);
      }, 0);
    },
    [selectedId, threadData, clearTimers, triggerSend],
  );

  const handleRetryLastPrompt = useCallback(() => {
    const lastUser = [...currentData.entries]
      .reverse()
      .find((entry) => entry.kind === 'message' && entry.message.role === 'you');
    if (lastUser && lastUser.kind === 'message') {
      triggerSend(lastUser.message.body);
    }
  }, [currentData.entries, triggerSend]);

  const handleOpenFileDiff = useCallback((targetPath: string) => {
    setRightPanelOpen(true);
    setActiveRightTab('diff');
    setFocusedDiffFile(targetPath);
  }, []);

  const handleCommitStaged = useCallback(
    (message: string) => {
      if (!selectedId || !currentThread) return;
      const data = threadData[selectedId];
      if (!data) return;
      const staged = data.diffHunks.filter((h) => h.staged);
      if (staged.length === 0) return;

      const record: CommitRecord = {
        id: `c${Date.now().toString(16)}`,
        repo: currentThread.repo,
        branch: currentThread.branch,
        message,
        files: staged.map((h) => h.filePath),
        timestamp: nowTimestamp(),
      };

      setCommits((prev) => [...prev, record]);
      setThreadData((prev) => {
        const cur = prev[selectedId];
        if (!cur) return prev;
        return {
          ...prev,
          [selectedId]: {
            ...cur,
            diffHunks: cur.diffHunks.filter((h) => !h.staged),
          },
        };
      });
      appendTerminalLines(selectedId, [
        { isInput: true, text: `git commit -m "${message}"` },
        {
          isInput: false,
          text: `[${currentThread.branch} ${record.id.slice(-7)}] ${message}`,
        },
        {
          isInput: false,
          text: ` ${staged.length} file${staged.length > 1 ? 's' : ''} committed`,
        },
      ]);
      setActiveComment(null);
    },
    [selectedId, currentThread, threadData, appendTerminalLines],
  );

  const paletteActions: PaletteAction[] = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    const base: PaletteAction[] = [
      ...threads.map((t) => ({
        type: 'switch-thread' as const,
        id: t.id,
        label: t.title,
        detail: `${t.repo} · ${t.branch}`,
      })),
      { type: 'open-blackbox' },
      { type: 'new-thread' },
      { type: 'new-repo' },
      { type: 'toggle-sidebar' },
      { type: 'toggle-panel' },
      { type: 'focus-composer' },
      { type: 'stage-all-diffs' },
      { type: 'toggle-token-meter' },
      { type: 'export-markdown' },
      { type: 'open-settings' },
      { type: 'show-shortcuts' },
    ];
    if (!q) return base;
    return base.filter((action) => {
      if (action.type === 'switch-thread') {
        return (
          action.label.toLowerCase().includes(q) || action.detail.toLowerCase().includes(q)
        );
      }
      return action.type.replace(/-/g, ' ').includes(q);
    });
  }, [threads, paletteQuery]);

  const executePaletteAction = useCallback(
    (index: number) => {
      const action = paletteActions[index];
      if (!action) return;
      if (action.type === 'switch-thread') {
        const row = threads.find((t) => t.id === action.id);
        setSelectedId(action.id);
        setActiveWorkspaceView('chat');
        setInspectedFile(null);
        setActiveComment(null);
        if (row) {
          setActiveRepo(row.repo);
          const cfg = repos.find((r) => r.name === row.repo);
          if (cfg) setCwd(cfg.cwd);
        }
      } else if (action.type === 'open-blackbox') {
        setActiveWorkspaceView((v) => (v === 'blackbox' ? 'chat' : 'blackbox'));
      } else if (action.type === 'new-thread') {
        handleNewThread();
      } else if (action.type === 'new-repo') {
        setCreateRepoOpen(true);
      } else if (action.type === 'toggle-sidebar') {
        setSidebarOpen((v) => !v);
      } else if (action.type === 'toggle-panel') {
        setRightPanelOpen((v) => !v);
      } else if (action.type === 'focus-composer') {
        setActiveWorkspaceView('chat');
        requestAnimationFrame(() => textareaRef.current?.focus());
      } else if (action.type === 'stage-all-diffs') {
        if (selectedId) {
          setThreadData((prev) => {
            const data = prev[selectedId];
            if (!data || data.diffHunks.length === 0) return prev;
            const allStaged = data.diffHunks.every((h) => Boolean(h.staged));
            return {
              ...prev,
              [selectedId]: {
                ...data,
                diffHunks: data.diffHunks.map((h) => ({ ...h, staged: !allStaged })),
              },
            };
          });
          setRightPanelOpen(true);
          setActiveRightTab('diff');
        }
      } else if (action.type === 'toggle-token-meter') {
        setShowTokenUsage((v) => !v);
      } else if (action.type === 'export-markdown') {
        handleExportMarkdown();
      } else if (action.type === 'open-settings') {
        setSettingsSection('workspace');
        setSettingsOpen(true);
      } else if (action.type === 'show-shortcuts') {
        setShortcutsOpen(true);
      }
      setPaletteOpen(false);
    },
    [paletteActions, threads, repos, selectedId, handleNewThread, handleExportMarkdown],
  );

  const toggleMaximizeWindow = () => {
    if (isFocusMode) {
      const prev = focusRestoreRef.current ?? { sidebarOpen: true, rightPanelOpen: true };
      setSidebarOpen(prev.sidebarOpen || (!prev.sidebarOpen && !prev.rightPanelOpen));
      setRightPanelOpen(prev.rightPanelOpen || (!prev.sidebarOpen && !prev.rightPanelOpen));
      focusRestoreRef.current = null;
    } else {
      focusRestoreRef.current = { sidebarOpen, rightPanelOpen };
      setSidebarOpen(false);
      setRightPanelOpen(false);
    }
  };

  const handleMinimizeWindow = () => {
    focusRestoreRef.current = { sidebarOpen, rightPanelOpen };
    setSidebarOpen(false);
    setRightPanelOpen(false);
  };

  const handleCloseWindowAction = () => {
    if (paletteOpen) {
      setPaletteOpen(false);
      return;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (shortcutsOpen) {
      setShortcutsOpen(false);
      return;
    }
    if (createRepoOpen) {
      setCreateRepoOpen(false);
      return;
    }
    setSidebarOpen(true);
    setRightPanelOpen(true);
    focusRestoreRef.current = null;
  };

  const toggleAttachChip = useCallback((file: string) => {
    setComposerChips((prev) =>
      prev.includes(file) ? prev.filter((item) => item !== file) : [...prev, file],
    );
  }, []);

  const currentRepoLabel = currentThread?.repo ?? activeRepo;

  return (
    <div
      className={`w-full h-full flex flex-col bg-[#09090B] text-[#F4F4F5] overflow-hidden select-none ${
        draggingPane ? 'cursor-col-resize' : ''
      }`}
    >
      {/* Minimal 32px desktop chrome bar */}
      <header className="w-full h-8 shrink-0 pl-3 pr-1.5 bg-[#09090B] flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0 select-none">
          <BrandLogo size={16} />
          <span className="text-[12.5px] font-medium text-[#F4F4F5] tracking-tight">
            Alkaloid
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleMinimizeWindow}
            title="Collapse side panes"
            aria-label="Minimize side panes"
            className="w-7 h-6 rounded-[5px] hover:bg-[#131317] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M2 5.5h6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            onClick={toggleMaximizeWindow}
            title={isFocusMode ? 'Restore panes' : 'Focus conversation'}
            aria-label={isFocusMode ? 'Restore panes' : 'Maximize stream'}
            className="w-7 h-6 rounded-[5px] hover:bg-[#131317] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <rect
                x="2"
                y="2"
                width="6"
                height="6"
                rx="0.8"
                stroke="currentColor"
                strokeWidth="1.15"
              />
            </svg>
          </button>

          <button
            type="button"
            onClick={handleCloseWindowAction}
            title="Close modal or restore layout"
            aria-label="Close modal or restore layout"
            className="w-7 h-6 rounded-[5px] hover:bg-[#251214] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F09A9E] transition-colors"
          >
            <SvgIcon name="close" size={11} />
          </button>
        </div>
      </header>

      {/* Main Rounded 3-Pane Shell */}
      <div
        className={`flex-1 min-h-0 w-full flex overflow-hidden pb-1.5 pr-1.5 ${
          sidebarOpen ? '' : 'pl-1.5'
        }`}
      >
        <div
          data-pane-transition
          style={{ width: sidebarOpen ? resolvedPanes.sidebarWidth : 0 }}
          className={`h-full shrink-0 overflow-hidden ${
            draggingPane === 'sidebar'
              ? 'transition-none'
              : 'transition-[width,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
          } ${sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          aria-hidden={!sidebarOpen}
        >
          <ThreadList
            width={resolvedPanes.sidebarWidth}
            threads={threads}
            repos={repos}
            repoBranches={repoBranches}
            selectedId={selectedId}
            renamingId={renamingId}
            settledPreferences={settledPreferences}
            onChangeSettledPreferences={handleChangeSettledPreferences}
            onToggleThreadTag={handleToggleThreadTag}
            onUpdateSettledRow={handleUpdateSettledRow}
            onSelect={(id) => {
              setSelectedId(id);
              setActiveWorkspaceView('chat');
              setActiveComment(null);
              setInspectedFile(null);
              const row = threads.find((t) => t.id === id);
              if (row) {
                setActiveRepo(row.repo);
                const cfg = repos.find((r) => r.name === row.repo);
                if (cfg) setCwd(cfg.cwd);
              }
            }}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onNewThread={handleNewThread}
            onOpenCreateRepo={() => setCreateRepoOpen(true)}
            onOpenSearch={() => {
              setPaletteOpen(true);
              setPaletteQuery('');
              setPaletteSelectedIndex(0);
            }}
            onStartRename={(id) => setRenamingId(id)}
            onCommitRename={(id, title) => {
              const trimmed = title.trim();
              if (trimmed) {
                setThreads((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, title: trimmed } : r)),
                );
              }
              setRenamingId(null);
            }}
            onCancelRename={() => setRenamingId(null)}
            onDeleteThread={(id) => {
              setThreads((prev) => {
                const next = prev.filter((r) => r.id !== id);
                if (selectedId === id) {
                  setSelectedId(next[0]?.id ?? null);
                }
                return next;
              });
            }}
            onDuplicateThread={handleDuplicateThread}
            onToggleSettled={(id) => {
              setThreads((prev) =>
                prev.map((r) =>
                  r.id === id
                    ? { ...r, state: r.state === 'settled' ? 'active' : 'settled' }
                    : r,
                ),
              );
            }}
            onRestoreAllSettled={() => {
              setThreads((prev) =>
                prev.map((r) =>
                  r.state === 'settled' || r.state === 'snoozed'
                    ? { ...r, state: 'active' }
                    : r,
                ),
              );
            }}
            onClearSettled={() => {
              setThreads((prev) => {
                const next = prev.filter(
                  (r) => r.state !== 'settled' && r.state !== 'snoozed',
                );
                if (selectedId && !next.some((r) => r.id === selectedId)) {
                  setSelectedId(next[0]?.id ?? null);
                }
                return next;
              });
            }}
            onTogglePin={handleTogglePin}
            onSwitchBranch={handleSwitchBranch}
            onCreateBranch={handleCreateBranch}
            onDeleteBranch={handleDeleteBranch}
            onOpenSettings={() => {
              setSettingsSection('workspace');
              setSettingsOpen(true);
            }}
            activeWorkspaceView={activeWorkspaceView}
            pendingApprovalCount={pendingBlackboxApprovalCount}
            onToggleBlackbox={() =>
              setActiveWorkspaceView((v) => (v === 'blackbox' ? 'chat' : 'blackbox'))
            }
          />
        </div>

        {sidebarOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sessions sidebar"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingPane('sidebar');
            }}
            className="w-1.5 h-full shrink-0 cursor-col-resize select-none"
          />
        )}

        {activeWorkspaceView === 'blackbox' ? (
          <BlackboxWorkspace
            state={blackbox}
            activeTab={activeBlackboxTab}
            sidebarOpen={sidebarOpen}
            onSelectTab={setActiveBlackboxTab}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onBackToChat={() => setActiveWorkspaceView('chat')}
            onSendToChat={(prompt) => {
              setActiveWorkspaceView('chat');
              setComposerText((cur) => (cur.trim() ? `${cur.trim()}\n\n${prompt}` : prompt));
              requestAnimationFrame(() => textareaRef.current?.focus());
            }}
            onAddAllowRuleFromApproval={(toolName, pattern) => {
              setAllowRules((prev) =>
                prev.some((r) => r.toolName === toolName && r.pattern === pattern)
                  ? prev
                  : [
                      ...prev,
                      {
                        id: `rule-${Date.now()}`,
                        toolName,
                        pattern,
                        createdAt: nowTimestamp(),
                      },
                    ],
              );
            }}
            onUpdateState={(updater) => setBlackbox((prev) => updater(prev))}
          />
        ) : (
          <ConversationStream
            thread={currentThread}
            entries={currentData.entries}
            isThinking={currentData.isThinking}
            thinkingPhase={thinkingPhase}
            pulseHigh={pulseHigh}
            backendStatus={currentData.backendStatus}
            composerText={composerText}
            onComposerTextChange={(val) => {
              setComposerText(val);
              setSelectedSuggestion(0);
            }}
            composerChips={composerChips}
            customFiles={customFiles}
            agentMode={agentMode}
            approvalMode={approvalMode}
            sidebarOpen={sidebarOpen}
            rightPanelOpen={rightPanelOpen}
            showTokenUsage={showTokenUsage}
            showTimestamps={showTimestamps}
            streamDensity={streamDensity}
            suggestions={suggestions}
            selectedSuggestion={safeSelectedSuggestion}
            textareaRef={textareaRef}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onToggleRightPanel={() => setRightPanelOpen((v) => !v)}
            onToggleThought={(thoughtId) => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    entries: data.entries.map((e) =>
                      e.kind === 'thought' && e.thought.id === thoughtId
                        ? { ...e, thought: { ...e.thought, expanded: !e.thought.expanded } }
                        : e,
                    ),
                  },
                };
              });
            }}
            onPermissionDecide={handlePermissionDecide}
            onSend={() => triggerSend()}
            onStop={handleStop}
            onToggleChip={toggleAttachChip}
            onRemoveChip={(chip) =>
              setComposerChips((prev) => prev.filter((existing) => existing !== chip))
            }
            onClearChips={() => setComposerChips([])}
            onInspectFile={(file) => {
              setInspectedFile(file);
              setActiveRightTab('tools');
              setRightPanelOpen(true);
            }}
            onSetMode={setAgentMode}
            onSelectModel={(model) => {
              if (!selectedId) return;
              setThreads((prev) =>
                prev.map((r) => (r.id === selectedId ? { ...r, model } : r)),
              );
            }}
            onSelectApproval={setApprovalMode}
            onRetryBackend={() => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: { ...data, backendStatus: { status: 'connected' } },
                };
              });
            }}
            onApplySuggestion={handleApplySuggestion}
            onNavigateSuggestion={(delta) => {
              if (suggestions.length === 0) return;
              setSelectedSuggestion(
                (prev) => (prev + delta + suggestions.length) % suggestions.length,
              );
            }}
            onNewThread={() => handleNewThread()}
            onExportMarkdown={handleExportMarkdown}
            onExportText={handleExportText}
            onEditUserMessage={handleEditUserMessage}
            onUndoUserMessage={handleUndoUserMessage}
            onForkFromMessage={handleForkFromMessage}
            onRetryLast={handleRetryLastPrompt}
            onOpenFileDiff={handleOpenFileDiff}
            models={allModels}
            connections={connections}
            reasoningEffort={reasoningEffort}
            onChangeReasoningEffort={setReasoningEffort}
            onUpdateConnection={handleUpdateConnection}
            onTestConnection={handleTestConnection}
            onAddCustomModel={handleAddCustomModel}
            onRemoveCustomModel={handleRemoveCustomModel}
            onOpenModelSettings={() => {
              setSettingsSection('connections');
              setSettingsOpen(true);
            }}
          />
        )}

        {showRightPanel && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inspector panel"
            onPointerDown={(e) => {
              e.preventDefault();
              setWideDiff(false);
              setDraggingPane('inspector');
            }}
            className="w-1.5 h-full shrink-0 cursor-col-resize select-none"
          />
        )}

        <div
          data-pane-transition
          style={{ width: showRightPanel ? resolvedPanes.rightPanelWidth : 0 }}
          className={`h-full shrink-0 overflow-hidden ${
            draggingPane === 'inspector'
              ? 'transition-none'
              : 'transition-[width,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
          } ${showRightPanel ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          aria-hidden={!showRightPanel}
        >
          <RightPanel
            width={resolvedPanes.rightPanelWidth}
            activeTab={activeRightTab}
            workspace={{
              repo: currentRepoLabel,
              branch: currentThread?.branch ?? 'main',
              branches:
                currentThread?.branches ??
                repoBranches[currentRepoLabel] ?? ['main'],
              cwd,
            }}
            entries={currentData.entries}
            diffHunks={currentData.diffHunks}
            commits={commits}
            activeComment={activeComment}
            attachedFiles={composerChips}
            inspectedFile={inspectedFile}
            focusedDiffFile={focusedDiffFile}
            customFiles={customFiles}
            onSelectInspectedFile={setInspectedFile}
            onSelectTab={setActiveRightTab}
            onAttachFile={toggleAttachChip}
            onClearAttachedFiles={() => setComposerChips([])}
            onSwitchBranch={(branch) => {
              if (selectedId) {
                handleSwitchBranch(selectedId, branch);
              }
            }}
            onCreateBranch={(branch) => {
              if (selectedId) {
                handleCreateBranch(selectedId, currentRepoLabel, branch);
              }
            }}
            onDeleteBranch={(branch) => {
              handleDeleteBranch(currentRepoLabel, branch);
            }}
            onSaveFileContent={handleSaveCustomFile}
            onCreateFile={handleCreateCustomFile}
            onOpenComment={setActiveComment}
            onSubmitComment={(body) => {
              if (!selectedId || !activeComment) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    diffHunks: data.diffHunks.map((h) =>
                      h.id === activeComment.hunkId
                        ? {
                            ...h,
                            comments: [
                              ...h.comments,
                              {
                                id: `c-${Date.now()}`,
                                lineIndex: activeComment.lineIndex,
                                lineNumber: activeComment.lineNumber,
                                author: 'you',
                                body,
                              },
                            ],
                          }
                        : h,
                    ),
                  },
                };
              });
              setActiveComment(null);
            }}
            onCancelComment={() => setActiveComment(null)}
            onDeleteComment={(hunkId, commentId) => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    diffHunks: data.diffHunks.map((h) =>
                      h.id === hunkId
                        ? {
                            ...h,
                            comments: h.comments.filter((c) => c.id !== commentId),
                          }
                        : h,
                    ),
                  },
                };
              });
            }}
            onAttachComments={() => {
              const notes: string[] = [];
              for (const hunk of currentData.diffHunks) {
                for (const c of hunk.comments) {
                  notes.push(`${hunk.filePath}:L${c.lineNumber} — ${c.body}`);
                }
              }
              if (notes.length > 0) {
                const prefix = composerText.trim() ? `${composerText.trim()}\n\n` : '';
                setComposerText(
                  `${prefix}Review notes:\n${notes.map((n) => `- ${n}`).join('\n')}`,
                );
                requestAnimationFrame(() => textareaRef.current?.focus());
              }
            }}
            onRefreshDiff={() => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    diffHunks:
                      data.diffHunks.length > 0
                        ? data.diffHunks
                        : parseUnifiedDiff(SAMPLE_DIFF_RAW),
                  },
                };
              });
            }}
            onToggleStageFile={(hunkId) => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    diffHunks: data.diffHunks.map((h) =>
                      h.id === hunkId ? { ...h, staged: !h.staged } : h,
                    ),
                  },
                };
              });
            }}
            onToggleStageAll={() => {
              if (!selectedId) return;
              setThreadData((prev) => {
                const data = prev[selectedId];
                if (!data) return prev;
                const allStaged =
                  data.diffHunks.length > 0 && data.diffHunks.every((h) => Boolean(h.staged));
                return {
                  ...prev,
                  [selectedId]: {
                    ...data,
                    diffHunks: data.diffHunks.map((h) => ({ ...h, staged: !allStaged })),
                  },
                };
              });
            }}
            onDiscardHunk={handleDiscardHunk}
            onCommitStaged={handleCommitStaged}
            wideDiff={wideDiff}
            onToggleWideDiff={() => setWideDiff((v) => !v)}
          />
        </div>
      </div>

      {paletteOpen && (
        <CommandPalette
          query={paletteQuery}
          onQueryChange={(q) => {
            setPaletteQuery(q);
            setPaletteSelectedIndex(0);
          }}
          actions={paletteActions}
          selectedIndex={paletteSelectedIndex}
          onSelectIndex={setPaletteSelectedIndex}
          onExecute={executePaletteAction}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {createRepoOpen && (
        <CreateRepoModal
          existingNames={repos.map((r) => r.name)}
          onCreate={handleCreateRepo}
          onClose={() => setCreateRepoOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          key={settingsSection}
          initialSection={settingsSection}
          defaultModel={defaultModel}
          models={allModels}
          connections={connections}
          reasoningEffort={reasoningEffort}
          agentMode={agentMode}
          approvalMode={approvalMode}
          cwd={cwd}
          repos={repos}
          activeRepo={activeRepo}
          allowRules={allowRules}
          sessionCount={threads.length}
          customFileCount={Object.values(customFiles).reduce(
            (sum, repoMap) => sum + Object.keys(repoMap).length,
            0,
          )}
          sidebarWidth={sidebarWidth}
          rightPanelWidth={rightPanelWidth}
          showTokenUsage={showTokenUsage}
          autoOpenDiffOnEdit={autoOpenDiffOnEdit}
          autoFocusTerminalOnRun={autoFocusTerminalOnRun}
          showTimestamps={showTimestamps}
          autoExpandTools={autoExpandTools}
          autoStageAgentEdits={autoStageAgentEdits}
          streamDensity={streamDensity}
          onSelectDefaultModel={setDefaultModel}
          onChangeReasoningEffort={setReasoningEffort}
          onUpdateConnection={handleUpdateConnection}
          onTestConnection={handleTestConnection}
          onAddCustomModel={handleAddCustomModel}
          onRemoveCustomModel={handleRemoveCustomModel}
          onSelectAgentMode={setAgentMode}
          onSelectApproval={setApprovalMode}
          onChangeCwd={setCwd}
          onSelectActiveRepo={(repoName) => {
            setActiveRepo(repoName);
            const found = repos.find((r) => r.name === repoName);
            if (found) setCwd(found.cwd);
          }}
          onOpenCreateRepo={() => setCreateRepoOpen(true)}
          onAddRule={(toolName, pattern) => {
            setAllowRules((prev) => [
              ...prev,
              {
                id: `rule-${Date.now()}`,
                toolName,
                pattern,
                createdAt: nowTimestamp(),
              },
            ]);
          }}
          onRevokeRule={(ruleId) =>
            setAllowRules((prev) => prev.filter((r) => r.id !== ruleId))
          }
          onClearRules={() => setAllowRules([])}
          onToggleShowTokenUsage={() => setShowTokenUsage((v) => !v)}
          onToggleAutoOpenDiffOnEdit={() => setAutoOpenDiffOnEdit((v) => !v)}
          onToggleAutoFocusTerminalOnRun={() => setAutoFocusTerminalOnRun((v) => !v)}
          onToggleShowTimestamps={() => setShowTimestamps((v) => !v)}
          onToggleAutoExpandTools={() => setAutoExpandTools((v) => !v)}
          onToggleAutoStageAgentEdits={() => setAutoStageAgentEdits((v) => !v)}
          onChangeStreamDensity={setStreamDensity}
          onResetLayout={() => {
            setSidebarWidth(SHELL_THEME.sidebarDefault);
            setRightPanelWidth(SHELL_THEME.inspectorDefault);
            setSidebarOpen(true);
            setRightPanelOpen(true);
            setWideDiff(false);
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onExportSettings={handleExportSettingsJson}
          onExportBackup={handleExportBackupJson}
          onResetSettings={handleResetSettingsToDefaults}
          onResetWorkspace={() => {
            clearWorkspaceState();
            const defaults = createDefaultWorkspaceState();
            setThreads(defaults.threads);
            setThreadData(defaults.threadData);
            setRepos(defaults.repos);
            setActiveRepo(defaults.activeRepo);
            setRepoBranches(defaults.repoBranches);
            setCommits(defaults.commits);
            setCustomFiles(defaults.customFiles);
            setSelectedId(defaults.selectedId);
            setCwd(defaults.cwd);
            setDefaultModel(defaults.defaultModel);
            setAgentMode(defaults.agentMode);
            setApprovalMode(defaults.approvalMode);
            setAllowRules(defaults.allowRules);
            setSidebarOpen(defaults.sidebarOpen);
            setRightPanelOpen(defaults.rightPanelOpen);
            setSidebarWidth(defaults.sidebarWidth);
            setRightPanelWidth(defaults.rightPanelWidth);
            setActiveRightTab(defaults.activeRightTab);
            setShowTokenUsage(defaults.showTokenUsage);
            setAutoOpenDiffOnEdit(defaults.autoOpenDiffOnEdit);
            setAutoFocusTerminalOnRun(defaults.autoFocusTerminalOnRun);
            setShowTimestamps(defaults.showTimestamps);
            setAutoExpandTools(defaults.autoExpandTools);
            setAutoStageAgentEdits(defaults.autoStageAgentEdits);
            setStreamDensity(defaults.streamDensity);
            setConnections(defaults.connections);
            setCustomModels(defaults.customModels);
            setReasoningEffort(defaults.reasoningEffort);
            setSettledPreferences(defaults.settledPreferences);
            setActiveWorkspaceView(defaults.activeWorkspaceView);
            setActiveBlackboxTab(defaults.activeBlackboxTab);
            setBlackbox(defaults.blackbox);
            setWideDiff(false);
            setInspectedFile(null);
            setComposerChips([]);
            setComposerText('');
            setSettingsOpen(false);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}

export default App;
