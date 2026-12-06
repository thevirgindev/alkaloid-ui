import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBlackboxDashboardMetrics,
  buildEditedFileHunk,
  buildSettingsExportPayload,
  buildTaskAssetCoverage,
  buildWorkspaceTree,
  clampInspectorDragWidth,
  clampSidebarDragWidth,
  collectDirectoryPaths,
  countTreeFiles,
  detectFileLanguage,
  editUserMessageEntries,
  evaluateHttpReplayDispatch,
  filterSettledThreads,
  filterThreads,
  filterTreeNodes,
  forkEntriesUpToMessage,
  formatSessionMarkdown,
  formatSessionPlainText,
  formatTrafficFlowAsCurl,
  getModelAccentColor,
  normalizeSessionTag,
  orderStreamEntriesByTurn,
  resolvePaneWidths,
  resolveSettledRowStyle,
  sanitizeBranchName,
  sanitizeRepoFilePath,
  sortSettledThreads,
  suggestTagsFromSessions,
  undoEntriesFromMessage,
} from './workbenchLogic';
import { isToolActionAllowed, parseUnifiedDiff } from './types';
import { createInitialBlackboxState } from './blackboxSeed';

test('buildWorkspaceTree sorts directories before files and propagates git badges', () => {
  const files = [
    'tokens.json',
    'src/views/diff_panel.rs',
    'crates/alkaloid-rt/src/mcp.rs',
    'Cargo.toml',
  ];
  const badges = new Map<string, 'M' | 'S'>([
    ['crates/alkaloid-rt/src/mcp.rs', 'S'],
    ['src/views/diff_panel.rs', 'M'],
  ]);
  const tree = buildWorkspaceTree(files, badges);
  assert.equal(tree.length, 4);
  assert.equal(tree[0]?.kind, 'dir');
  assert.equal(tree[0]?.name, 'crates');
  assert.equal(tree[0]?.gitState, 'S');
  assert.equal(tree[1]?.kind, 'dir');
  assert.equal(tree[1]?.name, 'src');
  assert.equal(tree[1]?.gitState, 'M');
  assert.equal(tree[2]?.name, 'Cargo.toml');
  assert.equal(tree[3]?.name, 'tokens.json');
  assert.deepEqual(collectDirectoryPaths(tree), [
    'crates',
    'crates/alkaloid-rt',
    'crates/alkaloid-rt/src',
    'src',
    'src/views',
  ]);
});

test('filterTreeNodes narrows nested tree and preserves matching parent directories', () => {
  const tree = buildWorkspaceTree(
    ['src/views/a.rs', 'src/widgets/b.rs', 'README.md'],
    new Map(),
  );
  const filtered = filterTreeNodes(tree, 'diff_nonexistent');
  assert.equal(filtered.length, 0);

  const widgetsOnly = filterTreeNodes(tree, 'widgets/b');
  assert.equal(widgetsOnly.length, 1);
  assert.equal(widgetsOnly[0]?.kind, 'dir');
  if (widgetsOnly[0]?.kind === 'dir') {
    assert.equal(widgetsOnly[0].children[0]?.name, 'widgets');
  }
});

test('buildEditedFileHunk produces accurate add/delete lines and returns null when unchanged', () => {
  assert.equal(buildEditedFileHunk('a.rs', 'line1\nline2', 'line1\nline2'), null);

  const hunk = buildEditedFileHunk(
    'src/main.rs',
    'fn a() {}\nlet x = 1;\nfn b() {}',
    'fn a() {}\nlet x = 2;\nlet y = 3;\nfn b() {}',
  );
  assert.ok(hunk);
  if (!hunk) throw new Error('expected hunk');
  assert.equal(hunk.filePath, 'src/main.rs');
  assert.equal(hunk.lines.filter((l) => l.kind === 'delete').length, 1);
  assert.equal(hunk.lines.filter((l) => l.kind === 'add').length, 2);
});

test('sanitizeBranchName, sanitizeRepoFilePath, and detectFileLanguage work as expected', () => {
  assert.equal(sanitizeBranchName(' feat / my branch!! '), 'feat-/-my-branch');
  assert.equal(sanitizeRepoFilePath('/src/../lib//main.ts'), 'src/lib/main.ts');
  assert.equal(detectFileLanguage('crates/app/main.rs'), 'Rust');
  assert.equal(detectFileLanguage('src/App.tsx'), 'TypeScript');
  assert.equal(detectFileLanguage('Cargo.toml'), 'TOML');
});

test('filterThreads filters by title, repo, and branch', () => {
  const rows = [
    {
      id: '1',
      title: 'ACP wiring',
      state: 'active' as const,
      updatedLabel: 'now',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 100,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: '2',
      title: 'Worktree guard',
      state: 'active' as const,
      updatedLabel: '1h',
      repo: 'alkaloid-rt',
      branch: 'feat/worktree',
      branches: ['main', 'feat/worktree'],
      model: 'opus-4',
      tokenCount: 200,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
  ];
  assert.equal(filterThreads(rows, 'worktree').length, 1);
  assert.equal(filterThreads(rows, 'alkaloid-rt')[0]?.id, '2');
  assert.equal(filterThreads(rows, '').length, 2);
});

test('formatSessionMarkdown includes conversation, diff hunks, and commits', () => {
  const md = formatSessionMarkdown(
    {
      id: '1',
      title: 'Test Session',
      state: 'active',
      updatedLabel: 'now',
      repo: 'alkaloid',
      branch: 'feat/ui',
      branches: ['main', 'feat/ui'],
      model: 'sonnet-4',
      tokenCount: 1200,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      entries: [
        { kind: 'message', message: { id: 'm1', role: 'you', body: 'Hello', timestamp: '10:00' } },
      ],
      diffHunks: parseUnifiedDiff(`--- a/a.rs\n+++ b/a.rs\n@@ -1,1 +1,1 @@\n-old\n+new`),
      terminalLines: [],
      isThinking: false,
      backendStatus: { status: 'connected' },
    },
    [
      {
        id: 'c1',
        repo: 'alkaloid',
        branch: 'feat/ui',
        message: 'polish UI',
        files: ['a.rs'],
        timestamp: '10:05',
      },
    ],
  );
  assert.match(md, /# Test Session/);
  assert.match(md, /Repository: `alkaloid`/);
  assert.match(md, /### User \(10:00\)/);
  assert.match(md, /`a\.rs` \(unstaged, \+1 -1\)/);
  assert.match(md, /polish UI/);
});

test('isToolActionAllowed respects approval modes and allow rules', () => {
  const rules = [{ id: 'r1', toolName: 'bash', pattern: 'cargo check', createdAt: '09:00' }];
  assert.equal(isToolActionAllowed('bash', 'cargo check -p app', 'supervised', rules), true);
  assert.equal(isToolActionAllowed('bash', 'rm -rf /', 'supervised', rules), false);
  assert.equal(isToolActionAllowed('edit_file', 'src/main.rs', 'auto-accept-edits', rules), true);
  assert.equal(isToolActionAllowed('bash', 'git status', 'auto-accept-edits', rules), false);
  assert.equal(isToolActionAllowed('bash', 'git status', 'full-access', rules), true);
});

test('buildSettingsExportPayload serializes configuration without session history', () => {
  const payload = buildSettingsExportPayload(
    {
      defaultModel: 'opus-4',
      agentMode: 'plan',
      approvalMode: 'auto-accept-edits',
      cwd: '/workspace/alkaloid',
      activeRepo: 'alkaloid',
      repos: [{ name: 'alkaloid', cwd: '/workspace/alkaloid', defaultBranch: 'main' }],
      allowRules: [{ id: 'r1', toolName: 'bash', pattern: 'cargo test', createdAt: '09:00' }],
      sidebarOpen: true,
      rightPanelOpen: true,
      sidebarWidth: 260,
      rightPanelWidth: 380,
      activeRightTab: 'diff',
      showTokenUsage: true,
      autoOpenDiffOnEdit: true,
      autoFocusTerminalOnRun: false,
      showTimestamps: false,
      autoExpandTools: true,
      autoStageAgentEdits: false,
      streamDensity: 'compact',
    },
    '2026-12-04T09:00:00.000Z',
  );

  assert.equal(payload.version, 1);
  assert.equal(payload.exportedAt, '2026-12-04T09:00:00.000Z');
  assert.equal(payload.configuration.defaultModel, 'opus-4');
  assert.equal(payload.configuration.streamDensity, 'compact');
  assert.equal(payload.configuration.allowRules.length, 1);
  assert.equal('threads' in payload, false);
});

test('pane resize clamping and resolvePaneWidths protect minimum main stream width', () => {
  const bounds = {
    sidebarMin: 200,
    sidebarMax: 380,
    inspectorMin: 320,
    inspectorMax: 600,
  };

  assert.equal(clampSidebarDragWidth(500, 1440, true, 400, bounds), 380);
  assert.equal(clampSidebarDragWidth(400, 1000, true, 500, bounds), 200);
  assert.equal(clampInspectorDragWidth(100, 1200, true, 260, bounds), 560);

  const resolved1440 = resolvePaneWidths({
    viewportWidth: 1440,
    sidebarOpen: true,
    rightPanelOpen: true,
    sidebarWidth: 260,
    rightPanelWidth: 420,
    bounds,
  });
  assert.deepEqual(resolved1440, { sidebarWidth: 260, rightPanelWidth: 420 });

  const resolved960 = resolvePaneWidths({
    viewportWidth: 960,
    sidebarOpen: true,
    rightPanelOpen: true,
    sidebarWidth: 320,
    rightPanelWidth: 560,
    bounds,
  });
  assert.ok(
    960 - resolved960.sidebarWidth - resolved960.rightPanelWidth - 20 >= 360,
    'expected at least 360px remaining for main stream',
  );
});

test('sortSettledThreads sorts alphabetically by title when requested', () => {
  const sample = [
    {
      id: '1',
      title: 'Zebra cleanup',
      state: 'settled' as const,
      updatedLabel: '1h',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 10,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      id: '2',
      title: 'Alpha patch',
      state: 'settled' as const,
      updatedLabel: '2h',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 10,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
  ];
  assert.deepEqual(
    sortSettledThreads(sample, 'title').map((r) => r.id),
    ['2', '1'],
  );
  assert.deepEqual(
    sortSettledThreads(sample, 'recent').map((r) => r.id),
    ['1', '2'],
  );
});

test('normalizeSessionTag and filterSettledThreads normalize tags and filter archived sessions', () => {
  assert.equal(normalizeSessionTag('  #Ready For Review!! '), 'ready-for-review');
  assert.equal(normalizeSessionTag('###'), '');

  const settled = [
    {
      id: 's1',
      title: 'Beta fix',
      state: 'settled' as const,
      updatedLabel: '1h',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 10,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
      tags: ['reviewed'],
    },
    {
      id: 's2',
      title: 'Alpha fix',
      state: 'settled' as const,
      updatedLabel: '2h',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 10,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
      tags: ['hold'],
    },
  ];

  assert.deepEqual(
    filterSettledThreads(settled, { activeTagFilter: 'hold', sortBy: 'recent' }).map((r) => r.id),
    ['s2'],
  );
  assert.deepEqual(
    filterSettledThreads(settled, { activeTagFilter: null, sortBy: 'title' }).map((r) => r.id),
    ['s2', 's1'],
  );
});

test('countTreeFiles counts filtered leaves and resolveSettledRowStyle prioritizes per-row overrides', () => {
  const tree = buildWorkspaceTree(
    ['src/views/a.rs', 'src/widgets/b.rs', 'README.md'],
    new Map(),
  );
  assert.equal(countTreeFiles(tree), 3);
  assert.equal(countTreeFiles(filterTreeNodes(tree, 'src/')), 2);

  const inherited = resolveSettledRowStyle(
    {},
    { highlightColor: 'violet', dimTitles: true },
  );
  assert.equal(inherited.highlightColor, 'violet');
  assert.equal(inherited.dimTitle, true);
  assert.equal(inherited.hasCustomHighlight, false);
  assert.equal(inherited.hasCustomDim, false);

  const overridden = resolveSettledRowStyle(
    { settledHighlight: 'rose', settledDimTitle: false },
    { highlightColor: 'violet', dimTitles: true },
  );
  assert.equal(overridden.highlightColor, 'rose');
  assert.equal(overridden.dimTitle, false);
  assert.equal(overridden.hasCustomHighlight, true);
  assert.equal(overridden.hasCustomDim, true);
});

test('suggestTagsFromSessions analyzes recent titles and filters drafts and exclusions', () => {
  const threads = [
    { title: 'OAuth callback token refresh', repo: 'alkaloid', branch: 'feat/auth', tags: ['reviewed'] },
    { title: 'Worktree permission policy', repo: 'alkaloid-rt', branch: 'feat/worktree', tags: [] },
    { title: 'Inline diff comments panel', repo: 'alkaloid', branch: 'feat/diff', tags: [] },
  ];

  const forTarget = suggestTagsFromSessions(threads, {
    targetRow: threads[1],
    excludeTags: ['policy'],
    limit: 4,
  });
  assert.ok(forTarget.includes('worktree'));
  assert.ok(forTarget.includes('auth'));

  const filtered = suggestTagsFromSessions(threads, {
    draft: 'di',
    excludeTags: [],
    limit: 4,
  });
  assert.deepEqual(filtered, ['diff']);

  const withoutExcluded = suggestTagsFromSessions(threads, {
    excludeTags: ['auth', 'worktree'],
    limit: 4,
  });
  assert.equal(withoutExcluded.includes('auth'), false);
  assert.equal(withoutExcluded.includes('worktree'), false);
});

test('formatSessionPlainText formats readable transcript and stream fork/undo/edit helpers mutate cleanly', () => {
  const txt = formatSessionPlainText(
    {
      id: '1',
      title: 'Session Export',
      state: 'active',
      updatedLabel: 'now',
      repo: 'alkaloid',
      branch: 'main',
      branches: ['main'],
      model: 'sonnet-4',
      tokenCount: 400,
      maxTokens: 200000,
      isThinking: false,
      hasRunningTool: false,
    },
    {
      entries: [
        { kind: 'message', message: { id: 'm1', role: 'you', body: 'First prompt', timestamp: '10:00' } },
        { kind: 'message', message: { id: 'm2', role: 'agent', body: 'First answer', timestamp: '10:01' } },
        { kind: 'message', message: { id: 'm3', role: 'you', body: 'Second prompt', timestamp: '10:02' } },
      ],
      diffHunks: [],
      terminalLines: [],
      isThinking: false,
      backendStatus: { status: 'connected' },
    },
    [],
  );
  assert.match(txt, /Session Export/);
  assert.match(txt, /\[User @ 10:00\]/);
  assert.match(txt, /First answer/);

  const baseEntries = [
    { kind: 'message' as const, message: { id: 'm1', role: 'you' as const, body: 'Q1', timestamp: '10:00' } },
    { kind: 'message' as const, message: { id: 'm2', role: 'agent' as const, body: 'A1', timestamp: '10:01' } },
    { kind: 'message' as const, message: { id: 'm3', role: 'you' as const, body: 'Q2', timestamp: '10:02' } },
  ];

  const forked = forkEntriesUpToMessage(baseEntries, 'm2');
  assert.deepEqual(
    forked.map((e) => (e.kind === 'message' ? e.message.id : '')),
    ['m1', 'm2'],
  );

  const undone = undoEntriesFromMessage(baseEntries, 'm3');
  assert.equal(undone.removedBody, 'Q2');
  assert.equal(undone.entries.length, 2);

  const edited = editUserMessageEntries(baseEntries, 'm1', 'Q1 updated');
  assert.equal(edited.length, 1);
  assert.equal(edited[0]?.kind === 'message' ? edited[0].message.body : '', 'Q1 updated');
});

test('getModelAccentColor returns provider colors and orderStreamEntriesByTurn places tools below thinking', () => {
  assert.equal(getModelAccentColor('deepseek', 'deepseek-r1'), '#60A5FA');
  assert.equal(getModelAccentColor('ollama', 'deepseek-r1:14b'), '#60A5FA');
  assert.equal(getModelAccentColor('anthropic', 'opus-4'), '#E09F67');
  assert.equal(getModelAccentColor('openai', 'codex-5'), '#5FD08A');
  assert.equal(getModelAccentColor('google', 'gemini-2.5-pro'), '#8AB4F8');

  const mixed = [
    { kind: 'message' as const, message: { id: 'u1', role: 'you' as const, body: 'hi', timestamp: '10:00' } },
    {
      kind: 'tool-call' as const,
      item: {
        id: 'tc1',
        toolName: 'read_file',
        targetPath: 'src/main.rs',
        status: 'done' as const,
        durationLabel: '20ms',
        args: '{}',
        output: 'ok',
        expanded: false,
      },
    },
    {
      kind: 'thought' as const,
      thought: { id: 'th1', durationLabel: '1s', summary: 'reasoned', expanded: false },
    },
    { kind: 'message' as const, message: { id: 'a1', role: 'agent' as const, body: 'done', timestamp: '10:00' } },
  ];

  const ordered = orderStreamEntriesByTurn(mixed);
  assert.deepEqual(
    ordered.map((e) => e.kind),
    ['message', 'thought', 'tool-call', 'message'],
  );
});

test('createInitialBlackboxState seeds tasks, DAG graph, proxy traffic, approvals, automation, and logs', () => {
  const bb = createInitialBlackboxState();
  assert.ok(bb.tasks.length >= 4);
  const webTask = bb.tasks.find((t) => t.id === 't-acme-web');
  assert.ok(webTask);
  assert.ok((webTask?.graph.nodes.length ?? 0) >= 8);
  assert.ok((webTask?.graph.edges.length ?? 0) >= 8);
  assert.ok(bb.traffic.length >= 15);
  assert.equal(bb.approvalRecords.filter((r) => r.status === 'pending').length, 1);
  assert.ok(bb.workflows.length >= 3);
  assert.ok(bb.mcpServers.length >= 3);
  assert.ok(bb.skills.length >= 3);
  assert.ok(bb.llmRecordings.length >= 2);
});

test('Blackbox helpers compute dashboard metrics, asset coverage, cURL export, and replay policy', () => {
  const bb = createInitialBlackboxState();
  const metrics = buildBlackboxDashboardMetrics(bb);
  assert.equal(metrics.totalTasks, 4);
  assert.equal(metrics.pendingApprovals, 1);
  assert.ok(metrics.totalFlows >= 15);
  assert.ok(metrics.criticalFindings >= 1);

  const webTask = bb.tasks.find((t) => t.id === 't-acme-web');
  assert.ok(webTask);
  assert.ok((webTask?.sessions.length ?? 0) >= 2);
  const coverage = buildTaskAssetCoverage(webTask!, bb.assets, bb.traffic, bb.findings);
  assert.ok(coverage.length >= 1);

  const flow = bb.traffic[0]!;
  const curl = formatTrafficFlowAsCurl(flow);
  assert.match(curl, /^curl -i -X /);
  assert.match(curl, new RegExp(flow.host));

  const blocked = evaluateHttpReplayDispatch({
    method: 'GET',
    url: 'https://payments-prod.stripe.com/v1/charges',
    headers: {},
    body: '',
    state: bb,
    timestamp: '11/14 10:00:00',
    shortTimestamp: '11/14 10:00',
  });
  assert.equal(blocked.flow.status, 403);
  assert.ok(blocked.blockedByRule);
  assert.equal(blocked.notification?.targetTab, 'approvals');
});



