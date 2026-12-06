import { FormEvent, useMemo, useState } from 'react';
import {
  ApprovalRecord,
  EnvironmentTask,
  ExplorationNode,
  FindingVerification,
  RetestRun,
  SecurityFinding,
  TaskDetailTab,
  TaskStatus,
  TestCredential,
  TrackedAsset,
  TrafficFlow,
} from '../../model/blackboxTypes';
import { AVAILABLE_MODELS, ProviderId } from '../../model/types';
import { buildTaskAssetCoverage, getModelAccentColor } from '../../model/workbenchLogic';
import { ExplorationGraphCanvas } from './ExplorationGraphCanvas';
import { ProviderGlyph } from '../../components/ProviderGlyph';
import { SvgIcon } from '../../components/SvgIcon';

function inferProviderId(modelName: string): ProviderId {
  const lower = modelName.toLowerCase();
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower.includes('gpt') || lower.includes('codex')) return 'openai';
  if (lower.includes('gemini')) return 'google';
  if (lower.includes('qwen') || lower.includes('llama')) return 'ollama';
  return 'anthropic';
}

interface TasksTabProps {
  tasks: EnvironmentTask[];
  categories: string[];
  maxConcurrency: number;
  findings: SecurityFinding[];
  assets: TrackedAsset[];
  credentials: TestCredential[];
  retests: RetestRun[];
  traffic: TrafficFlow[];
  approvalRecords: ApprovalRecord[];
  initialSelectedTaskId?: string | null;
  onClearInitialSelectedTask?: () => void;
  onChangeMaxConcurrency: (next: number) => void;
  onAddCategory: (category: string) => void;
  onDeleteCategory: (category: string) => void;
  onCreateTask: (input: {
    name: string;
    description: string;
    goal: string;
    category: string;
    target: string;
    model: string;
  }) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onToggleTaskStar: (taskId: string) => void;
  onToggleTaskArchive: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddBroadcast: (taskId: string, message: string) => void;
  onToggleSessionStatus: (taskId: string, sessionId: string) => void;
  onChangeFindingVerification: (findingId: string, verification: FindingVerification) => void;
  onRunRetest: (findingId: string) => void;
  onToggleAssetScope: (assetId: string) => void;
  onDecideApproval: (
    recordId: string,
    decision: 'allowed' | 'denied',
    alwaysAllowRule?: boolean,
  ) => void;
  onSendToChat: (prompt: string) => void;
}

function statusMeta(status: TaskStatus): { label: string; color: string } {
  switch (status) {
    case 'completed':
      return { label: 'Completed', color: '#5FD08A' };
    case 'paused':
      return { label: 'Paused', color: '#E8B34B' };
    case 'running':
      return { label: 'Running', color: '#60A5FA' };
    case 'failed':
      return { label: 'Failed', color: '#F0736F' };
  }
}

export function TasksTab({
  tasks,
  categories,
  maxConcurrency,
  findings,
  assets,
  credentials,
  retests,
  traffic,
  approvalRecords,
  initialSelectedTaskId,
  onClearInitialSelectedTask,
  onChangeMaxConcurrency,
  onAddCategory,
  onDeleteCategory,
  onCreateTask,
  onToggleTaskStatus,
  onToggleTaskStar,
  onToggleTaskArchive,
  onDeleteTask,
  onAddBroadcast,
  onToggleSessionStatus,
  onChangeFindingVerification,
  onRunRetest,
  onToggleAssetScope,
  onDecideApproval,
  onSendToChat,
}: TasksTabProps) {
  const [archiveView, setArchiveView] = useState<'current' | 'archived'>('current');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [pageSize, setPageSize] = useState(20);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<TaskDetailTab>('graph');
  const [concurrencyOpen, setConcurrencyOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftGoal, setDraftGoal] = useState('');
  const [draftTarget, setDraftTarget] = useState('');
  const [draftCategory, setDraftCategory] = useState(categories[0] ?? 'Web');
  const [draftModel, setDraftModel] = useState<string>('opus-4');
  const [broadcastInput, setBroadcastInput] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);
  const [revealedCreds, setRevealedCreds] = useState<Record<string, boolean>>({});
  const [copiedCredId, setCopiedCredId] = useState<string | null>(null);

  const effectiveSelectedTaskId = initialSelectedTaskId ?? selectedTaskId;

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === effectiveSelectedTaskId) ?? null,
    [tasks, effectiveSelectedTaskId],
  );

  const scopedTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (archiveView === 'current' && t.archived) return false;
      if (archiveView === 'archived' && !t.archived) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.goal.toLowerCase().includes(q)
      );
    });
  }, [tasks, archiveView, statusFilter, categoryFilter, search]);

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draftName.trim() || !draftGoal.trim()) return;
    onCreateTask({
      name: draftName.trim(),
      description: draftDesc.trim() || `Autonomous task targeting ${draftTarget.trim() || 'workspace'}`,
      goal: draftGoal.trim(),
      category: draftCategory || 'Web',
      target: draftTarget.trim() || 'www.acme.com',
      model: draftModel,
    });
    setDraftName('');
    setDraftDesc('');
    setDraftGoal('');
    setDraftTarget('');
    setNewTaskOpen(false);
  };

  const handleSendNodeToChat = (node: ExplorationNode) => {
    onSendToChat(
      `Inspect exploration node [${node.kind.toUpperCase()}] ${node.title}: ${node.detail}`,
    );
  };

  if (selectedTask) {
    const taskFindings = findings.filter((f) => f.taskId === selectedTask.id);
    const taskFindingIds = new Set(taskFindings.map((f) => f.id));
    const taskRetests = retests.filter((r) => taskFindingIds.has(r.findingId));
    const taskApprovals = approvalRecords.filter((a) => a.sourceTaskId === selectedTask.id);
    const pendingTaskApprovals = taskApprovals.filter((a) => a.status === 'pending').length;
    const coverageRows = buildTaskAssetCoverage(selectedTask, assets, traffic, findings);
    const taskDomain = selectedTask.target.split('.').slice(-2).join('.');
    const scopedCreds = credentials.filter(
      (c) =>
        c.scope === '*' ||
        c.scope === selectedTask.target ||
        (taskDomain && c.scope.includes(taskDomain)),
    );
    const displayCreds = scopedCreds.length > 0 ? scopedCreds : credentials;

    const meta = statusMeta(selectedTask.status);
    const providerId = inferProviderId(selectedTask.model);
    const modelColor = getModelAccentColor(providerId, selectedTask.model);
    const markdownReport = `# ${selectedTask.name} (${selectedTask.id})\n\nGoal: ${selectedTask.goal}\nTarget: ${selectedTask.target}\nStatus: ${meta.label} (${selectedTask.progressDone}/${selectedTask.progressTotal})\nWorkers: ${selectedTask.sessions.length}\n\n## Findings (${taskFindings.length})\n${
      taskFindings.length === 0
        ? '- No findings confirmed yet.'
        : taskFindings
            .map(
              (f) =>
                `- [${f.severity.toUpperCase()}] ${f.title} (${f.endpoint}) [${f.verification}]\n  Remediation: ${f.remediation}`,
            )
            .join('\n')
    }\n\n## Asset Coverage (${coverageRows.length})\n${coverageRows
      .map(
        (row) =>
          `- ${row.asset.host}: ${row.coveragePercent}% (${row.observedRequests} flows, ${row.uniquePaths.length} paths)`,
      )
      .join('\n')}`;

    const detailTabs: Array<{ id: TaskDetailTab; label: string; count?: number; countColor?: string }> = [
      { id: 'sessions', label: `Sessions (${selectedTask.sessions.length})` },
      { id: 'overview', label: 'Overview' },
      { id: 'graph', label: 'Exploration graph' },
      { id: 'broadcast', label: `Broadcast (${selectedTask.broadcasts.length})` },
      { id: 'findings', label: `Findings (${taskFindings.length})` },
      { id: 'retests', label: `Retests (${taskRetests.length})` },
      { id: 'test-assets', label: `Test assets (${coverageRows.length})` },
      { id: 'credentials', label: `Credentials (${displayCreds.length})` },
      { id: 'asset-coverage', label: 'Asset coverage' },
      {
        id: 'interception-approval',
        label: 'Interception approval',
        count: pendingTaskApprovals > 0 ? pendingTaskApprovals : undefined,
        countColor: '#E8B34B',
      },
      { id: 'report', label: 'Report' },
    ];

    return (
      <div className="w-full h-full flex flex-col min-h-0">
        {/* Task Detail Header */}
        <div className="px-4 py-2.5 border-b border-[#1A1A20] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                onClearInitialSelectedTask?.();
                setSelectedTaskId(null);
              }}
              className="h-7 px-2 rounded-[5px] hover:bg-[#131317] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer flex items-center gap-1 shrink-0"
            >
              <SvgIcon name="chevron-right" size={11} className="rotate-180" />
              <span>Tasks</span>
            </button>
            <span className="text-[#272730]">/</span>
            <h3 className="text-[14px] font-semibold text-[#F4F4F5] truncate m-0">
              {selectedTask.name}
            </h3>
            <span className="font-mono text-[11px] text-[#6E6E77] shrink-0">
              {selectedTask.id}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px]" style={{ color: modelColor }}>
              <ProviderGlyph providerId={providerId} size={12} />
              <span>{selectedTask.model}</span>
            </span>
            <span className="font-mono text-[11px]" style={{ color: meta.color }}>
              {selectedTask.status === 'running' ? 'Exploring' : meta.label}
            </span>
            <button
              type="button"
              onClick={() => onToggleTaskStatus(selectedTask.id)}
              className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#E4E4E7] cursor-pointer whitespace-nowrap"
            >
              {selectedTask.status === 'running' ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteTask(selectedTask.id);
                onClearInitialSelectedTask?.();
                setSelectedTaskId(null);
              }}
              className="h-7 px-2.5 rounded-[6px] border border-[#272730] hover:bg-[#251214] text-[11.5px] text-[#F0736F] cursor-pointer whitespace-nowrap"
            >
              Delete
            </button>
          </div>
        </div>

        {/* Task Goal + 11 ARTEX Sub-tabs */}
        <div className="px-4 pt-2 border-b border-[#1A1A20] flex flex-col gap-2 shrink-0 bg-[#0B0B0E]">
          <p className="text-[12px] text-[#A1A1AA] m-0 truncate">{selectedTask.goal}</p>
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
            {detailTabs.map((sub) => {
              const active = detailTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setDetailTab(sub.id)}
                  className={`relative pb-2 text-[12px] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'text-[#F4F4F5] font-medium'
                      : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                  }`}
                >
                  <span>{sub.label}</span>
                  {sub.count !== undefined && (
                    <span
                      className="font-mono text-[10.5px] tabular-nums"
                      style={{ color: sub.countColor ?? '#A1A1AA' }}
                    >
                      {sub.count}
                    </span>
                  )}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-tab body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {detailTab === 'graph' && (
            <ExplorationGraphCanvas
              graph={selectedTask.graph}
              onSendNodeToChat={handleSendNodeToChat}
            />
          )}

          {detailTab === 'overview' && (
            <div className="flex flex-col gap-4 max-w-[860px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y sm:divide-y-0 sm:divide-x divide-[#1A1A20]">
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6E6E77]">Target</div>
                  <div className="font-mono text-[12.5px] text-[#F4F4F5] mt-0.5 truncate">
                    {selectedTask.target}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6E6E77]">Category</div>
                  <div className="text-[12.5px] text-[#F4F4F5] mt-0.5">{selectedTask.category}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6E6E77]">Goal progress</div>
                  <div className="font-mono text-[12.5px] text-[#F4F4F5] tabular-nums mt-0.5">
                    {selectedTask.progressDone}/{selectedTask.progressTotal} milestones
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6E6E77]">Graph & workers</div>
                  <div className="font-mono text-[12.5px] text-[#F4F4F5] tabular-nums mt-0.5">
                    {selectedTask.graph.nodes.length} nodes · {selectedTask.sessions.length} workers
                  </div>
                </div>
              </div>
              <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] p-3.5 flex flex-col gap-1.5">
                <span className="text-[11.5px] font-medium text-[#A1A1AA]">Description</span>
                <p className="text-[12.5px] text-[#D4D4D8] m-0">{selectedTask.description}</p>
              </div>
            </div>
          )}

          {detailTab === 'sessions' && (
            <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20] max-w-[860px]">
              {selectedTask.sessions.length === 0 ? (
                <div className="p-4 text-[12px] text-[#6E6E77]">No worker sessions spawned yet.</div>
              ) : (
                selectedTask.sessions.map((session) => {
                  const statusColor =
                    session.status === 'done'
                      ? '#5FD08A'
                      : session.status === 'blocked'
                        ? '#E8B34B'
                        : session.status === 'exploring'
                          ? '#60A5FA'
                          : '#A1A1AA';
                  return (
                    <div
                      key={session.id}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-mono text-[12px]">
                          <span className="text-[#F4F4F5] font-medium">{session.label}</span>
                          <span className="text-[#6E6E77]">·</span>
                          <span className="text-[#A1A1AA]">{session.role}</span>
                          <span className="text-[#52525B] text-[10.5px] tabular-nums">
                            {session.iterations} steps · started {session.startedAt}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#8E8E98] mt-0.5">{session.summary}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] capitalize" style={{ color: statusColor }}>
                          {session.status}
                        </span>
                        {session.status === 'blocked' ? (
                          <button
                            type="button"
                            onClick={() => setDetailTab('interception-approval')}
                            className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#E8B34B] cursor-pointer"
                          >
                            Review approval
                          </button>
                        ) : (
                          session.status !== 'done' && (
                            <button
                              type="button"
                              onClick={() => onToggleSessionStatus(selectedTask.id, session.id)}
                              className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#D4D4D8] cursor-pointer"
                            >
                              {session.status === 'exploring' ? 'Pause' : 'Resume'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {detailTab === 'broadcast' && (
            <div className="flex flex-col gap-3 max-w-[780px]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!broadcastInput.trim()) return;
                  onAddBroadcast(selectedTask.id, broadcastInput.trim());
                  setBroadcastInput('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={broadcastInput}
                  onChange={(e) => setBroadcastInput(e.target.value)}
                  placeholder="Broadcast directive to active task workers..."
                  className="flex-1 h-8 px-3 rounded-[6px] border border-[#272730] bg-[#09090B] text-[12px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                />
                <button
                  type="submit"
                  disabled={!broadcastInput.trim()}
                  className="h-8 px-3 rounded-[6px] bg-[#E4E4E7] disabled:opacity-40 text-[12px] font-medium text-[#09090B] cursor-pointer"
                >
                  Broadcast
                </button>
              </form>
              <div className="border border-[#1A1A20] rounded-[8px] divide-y divide-[#1A1A20]">
                {selectedTask.broadcasts.map((b) => (
                  <div key={b.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="font-mono text-[11px] text-[#60A5FA]">{b.agent}</span>
                      <span className="text-[12.5px] text-[#E4E4E7]">{b.message}</span>
                    </div>
                    <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums shrink-0">
                      {b.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detailTab === 'findings' && (
            <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
              {taskFindings.length === 0 ? (
                <div className="p-4 text-[12px] text-[#6E6E77]">No findings recorded for this task yet.</div>
              ) : (
                taskFindings.map((f) => (
                  <div key={f.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-[10.5px] uppercase"
                          style={{
                            color:
                              f.severity === 'critical' || f.severity === 'high'
                                ? '#F0736F'
                                : '#E8B34B',
                          }}
                        >
                          {f.severity}
                        </span>
                        <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                          {f.title}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#6E6E77] truncate">
                        {f.endpoint}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={f.verification}
                        onChange={(e) =>
                          onChangeFindingVerification(f.id, e.target.value as FindingVerification)
                        }
                        className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] text-[#E4E4E7] outline-none"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="needs-retest">Needs retest</option>
                        <option value="fixed">Fixed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onRunRetest(f.id)}
                        className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#F4F4F5] cursor-pointer"
                      >
                        Retest
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToChat(`Investigate finding ${f.id}: ${f.title} (${f.endpoint})`)}
                        className="h-6 px-2.5 rounded-[5px] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#E4E4E7] cursor-pointer"
                      >
                        Send to Chat
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {detailTab === 'retests' && (
            <div className="flex flex-col gap-3 max-w-[860px]">
              {taskFindings.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {taskFindings.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onRunRetest(f.id)}
                      className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#F4F4F5] cursor-pointer"
                    >
                      Run retest: {f.id}
                    </button>
                  ))}
                </div>
              )}
              <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
                {taskRetests.length === 0 ? (
                  <div className="p-4 text-[12px] text-[#6E6E77]">
                    No retests recorded for this task yet.
                  </div>
                ) : (
                  taskRetests.map((rt) => (
                    <div key={rt.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                          {rt.findingTitle}
                        </span>
                        <span className="text-[11.5px] text-[#A1A1AA]">{rt.summary}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                        <span style={{ color: rt.status === 'passed' ? '#5FD08A' : '#F0736F' }}>
                          {rt.status}
                        </span>
                        <span className="text-[#6E6E77] tabular-nums">{rt.ranAt}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {detailTab === 'test-assets' && (
            <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20] max-w-[860px]">
              {coverageRows.map(({ asset, observedRequests }) => (
                <div key={asset.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <span className="font-mono text-[12px] text-[#F4F4F5]">{asset.host}</span>
                    <span className="font-mono text-[11px] text-[#6E6E77]">
                      {asset.kind} · ports {asset.ports} · {observedRequests} flows · synced {asset.lastSyncedAt}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleAssetScope(asset.id)}
                    className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] font-mono text-[11px] cursor-pointer shrink-0"
                    style={{ color: asset.inScope ? '#5FD08A' : '#71717A' }}
                  >
                    {asset.inScope ? 'In scope' : 'Out of scope'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {detailTab === 'credentials' && (
            <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20] max-w-[860px]">
              {displayCreds.map((cred) => {
                const revealed = Boolean(revealedCreds[cred.id]);
                return (
                  <div key={cred.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="text-[12.5px] font-medium text-[#F4F4F5]">{cred.label}</span>
                      <span className="font-mono text-[11px] text-[#71717A]">
                        {cred.username} · {cred.scope} · {cred.role}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-[#A1A1AA] max-w-[200px] truncate">
                        {revealed ? cred.secret : '••••••••••••••••••••'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedCreds((prev) => ({ ...prev, [cred.id]: !prev[cred.id] }))
                        }
                        className="px-2 py-0.5 rounded-[4px] border border-[#272730] bg-[#131317] text-[#D4D4D8] cursor-pointer"
                      >
                        {revealed ? 'Hide' : 'Reveal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(cred.secret).catch(() => {});
                          setCopiedCredId(cred.id);
                          window.setTimeout(() => setCopiedCredId(null), 1400);
                        }}
                        className="px-2 py-0.5 rounded-[4px] border border-[#272730] bg-[#131317] text-[#E4E4E7] cursor-pointer"
                      >
                        {copiedCredId === cred.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {detailTab === 'asset-coverage' && (
            <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#1A1A20] text-[11px] text-[#6E6E77]">
                    <th className="py-2 px-3 font-medium">Asset</th>
                    <th className="py-2 px-3 font-medium">Scope</th>
                    <th className="py-2 px-3 font-medium">Flows</th>
                    <th className="py-2 px-3 font-medium">Paths probed</th>
                    <th className="py-2 px-3 font-medium">Methods</th>
                    <th className="py-2 px-3 font-medium">Findings</th>
                    <th className="py-2 px-3 font-medium text-right">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A20] font-mono text-[11px]">
                  {coverageRows.map((row) => (
                    <tr key={row.asset.id} className="hover:bg-[#131317]/60">
                      <td className="py-2.5 px-3 text-[#F4F4F5] whitespace-nowrap">{row.asset.host}</td>
                      <td
                        className="py-2.5 px-3 whitespace-nowrap"
                        style={{ color: row.asset.inScope ? '#5FD08A' : '#71717A' }}
                      >
                        {row.asset.inScope ? 'In scope' : 'Out'}
                      </td>
                      <td className="py-2.5 px-3 text-[#D4D4D8] tabular-nums">{row.observedRequests}</td>
                      <td className="py-2.5 px-3 text-[#A1A1AA] max-w-[260px] truncate">
                        {row.uniquePaths.length > 0 ? row.uniquePaths.join(', ') : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#A1A1AA] whitespace-nowrap">
                        {row.methods.length > 0 ? row.methods.join(' ') : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#E8B34B] tabular-nums">{row.findingCount}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-[#1A1A20] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${row.coveragePercent}%`,
                                backgroundColor: row.coveragePercent >= 60 ? '#5FD08A' : '#60A5FA',
                              }}
                            />
                          </div>
                          <span className="text-[#F4F4F5] tabular-nums w-8 text-right">
                            {row.coveragePercent}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {detailTab === 'interception-approval' && (
            <div className="border border-[#1A1A20] rounded-[8px] bg-[#0B0B0E] divide-y divide-[#1A1A20] max-w-[860px]">
              {taskApprovals.length === 0 ? (
                <div className="p-4 text-[12px] text-[#6E6E77]">
                  No interception approvals recorded for {selectedTask.id}.
                </div>
              ) : (
                taskApprovals.map((rec) => (
                  <div key={rec.id} className="p-3.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="text-[#A1A1AA]">#{rec.num}</span>
                        <span className="text-[#F4F4F5]">{rec.tool}</span>
                        <span className="text-[#6E6E77]">{rec.workLabel}</span>
                        <span className="text-[#8E8E98]">{rec.matchedRule}</span>
                      </div>
                      <span
                        className="capitalize"
                        style={{
                          color:
                            rec.status === 'allowed'
                              ? '#5FD08A'
                              : rec.status === 'denied'
                                ? '#F0736F'
                                : '#E8B34B',
                        }}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#D4D4D8]">{rec.contextSummary}</div>
                    <pre className="p-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#E4E4E7] whitespace-pre-wrap break-words m-0">
                      {rec.argumentsJson}
                    </pre>
                    {rec.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onDecideApproval(rec.id, 'allowed', false)}
                          className="h-7 px-3 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 text-[11.5px] font-medium text-[#09090B] cursor-pointer"
                        >
                          Allow once
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideApproval(rec.id, 'allowed', true)}
                          className="h-7 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#F4F4F5] cursor-pointer"
                        >
                          Always allow rule
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideApproval(rec.id, 'denied', false)}
                          className="h-7 px-3 rounded-[6px] border border-[#F0736F]/30 hover:bg-[#251214] text-[11.5px] text-[#F0736F] cursor-pointer"
                        >
                          Deny
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {detailTab === 'report' && (
            <div className="flex flex-col gap-3 max-w-[780px]">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-[#A1A1AA]">Markdown summary report</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(markdownReport).catch(() => {});
                    setCopiedReport(true);
                    window.setTimeout(() => setCopiedReport(false), 1600);
                  }}
                  className="h-7 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#F4F4F5] cursor-pointer"
                >
                  {copiedReport ? 'Copied Markdown' : 'Copy Report'}
                </button>
              </div>
              <pre className="p-3.5 rounded-[8px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#D4D4D8] whitespace-pre-wrap m-0">
                {markdownReport}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      {/* Top Sub-tabs + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-4 border-b border-[#1A1A20]">
          <button
            type="button"
            onClick={() => setArchiveView('current')}
            className={`relative pb-1.5 text-[12.5px] cursor-pointer transition-colors ${
              archiveView === 'current'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            Current tasks
            {archiveView === 'current' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setArchiveView('archived')}
            className={`relative pb-1.5 text-[12.5px] cursor-pointer transition-colors ${
              archiveView === 'archived'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            Archived
            {archiveView === 'archived' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
        </div>

        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setConcurrencyOpen((v) => !v);
              setCategoriesOpen(false);
            }}
            className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#D4D4D8] cursor-pointer"
          >
            Concurrency ({maxConcurrency})
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoriesOpen((v) => !v);
              setConcurrencyOpen(false);
            }}
            className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#D4D4D8] cursor-pointer"
          >
            Category management
          </button>
          <button
            type="button"
            onClick={() => setNewTaskOpen((v) => !v)}
            className="h-7 px-3 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 text-[11.5px] font-medium text-[#09090B] cursor-pointer"
          >
            + New task
          </button>

          {concurrencyOpen && (
            <div className="absolute right-0 top-9 w-64 rounded-[8px] border border-[#272730] bg-[#131317] p-3 shadow-2xl z-20 flex items-center justify-between gap-2">
              <span className="text-[11.5px] text-[#D4D4D8]">Max parallel tasks</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeMaxConcurrency(Math.max(1, maxConcurrency - 1))}
                  className="w-6 h-6 rounded-[4px] bg-[#1A1A20] text-[#F4F4F5] cursor-pointer"
                >
                  −
                </button>
                <span className="font-mono text-[12px] text-[#F4F4F5] w-5 text-center tabular-nums">
                  {maxConcurrency}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeMaxConcurrency(Math.min(12, maxConcurrency + 1))}
                  className="w-6 h-6 rounded-[4px] bg-[#1A1A20] text-[#F4F4F5] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {categoriesOpen && (
            <div className="absolute right-0 top-9 w-64 rounded-[8px] border border-[#272730] bg-[#131317] p-3 shadow-2xl z-20 flex flex-col gap-2">
              <div className="text-[11px] font-medium text-[#A1A1AA]">Task categories</div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1A1A20] text-[11px] text-[#E4E4E7]"
                  >
                    {cat}
                    {categories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat)}
                        className="text-[#6E6E77] hover:text-[#F0736F] cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCategoryDraft.trim()) return;
                  onAddCategory(newCategoryDraft.trim());
                  setNewCategoryDraft('');
                }}
                className="flex items-center gap-1"
              >
                <input
                  value={newCategoryDraft}
                  onChange={(e) => setNewCategoryDraft(e.target.value)}
                  placeholder="Add category..."
                  className="flex-1 min-w-0 h-6 px-2 rounded-[4px] border border-[#272730] bg-[#09090B] text-[11px] text-[#F4F4F5] outline-none"
                />
                <button
                  type="submit"
                  className="h-6 px-2 rounded-[4px] bg-[#22222C] text-[11px] text-[#F4F4F5] cursor-pointer"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Inline New Task Creator */}
      {newTaskOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-[8px] border border-[#272730] bg-[#0B0B0E] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0"
        >
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Task name (e.g. Auth service audit)"
            className="h-8 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] text-[12px] text-[#F4F4F5] outline-none"
          />
          <input
            value={draftTarget}
            onChange={(e) => setDraftTarget(e.target.value)}
            placeholder="Target host (e.g. api.acme.com)"
            className="h-8 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] outline-none"
          />
          <select
            value={draftCategory}
            onChange={(e) => setDraftCategory(e.target.value)}
            className="h-8 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] text-[12px] text-[#F4F4F5] outline-none"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            value={draftGoal}
            onChange={(e) => setDraftGoal(e.target.value)}
            placeholder="Goal (e.g. Verify RBAC boundaries across admin routes)"
            className="sm:col-span-2 h-8 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] text-[12px] text-[#F4F4F5] outline-none"
          />
          <div className="flex items-center gap-2">
            <select
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              className="flex-1 h-8 px-2 rounded-[6px] border border-[#272730] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            >
              {AVAILABLE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!draftName.trim() || !draftGoal.trim()}
              className="h-8 px-3 rounded-[6px] bg-[#E4E4E7] disabled:opacity-40 text-[12px] font-medium text-[#09090B] cursor-pointer shrink-0"
            >
              Launch
            </button>
          </div>
          <input
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            placeholder="Optional description..."
            className="sm:col-span-3 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#A1A1AA] outline-none"
          />
        </form>
      )}

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search description / goal / ID"
          className="w-64 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[12px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#3F3F46]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
          className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[12px] text-[#D4D4D8] outline-none"
        >
          <option value="all">All statuses</option>
          <option value="running">Running</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[12px] text-[#D4D4D8] outline-none"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span className="font-mono text-[11px] text-[#6E6E77] tabular-nums ml-auto">
          {scopedTasks.length}/{tasks.filter((t) => (archiveView === 'archived' ? t.archived : !t.archived)).length} tasks
        </span>
      </div>

      {/* Tasks Table */}
      <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#1A1A20] text-[11px] text-[#6E6E77]">
              <th className="py-2 px-2.5 font-medium">ID</th>
              <th className="py-2 px-2.5 font-medium">Name</th>
              <th className="py-2 px-2.5 font-medium">Description</th>
              <th className="py-2 px-2.5 font-medium">Goal</th>
              <th className="py-2 px-2.5 font-medium">Status</th>
              <th className="py-2 px-2.5 font-medium">Progress</th>
              <th className="py-2 px-2.5 font-medium">Findings</th>
              <th className="py-2 px-2.5 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A1A20] text-[12px]">
            {scopedTasks.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-[#6E6E77]">
                  No tasks match the current filter.
                </td>
              </tr>
            ) : (
              scopedTasks.slice(0, pageSize).map((task) => {
                const sm = statusMeta(task.status);
                const totalFindings =
                  task.findings.critical +
                  task.findings.high +
                  task.findings.medium +
                  task.findings.low;
                return (
                  <tr key={task.id} className="hover:bg-[#131317]/70 transition-colors">
                    <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="hover:text-[#F4F4F5] cursor-pointer"
                      >
                        {task.id}
                      </button>
                    </td>
                    <td className="py-2.5 px-2.5 font-medium text-[#F4F4F5] max-w-[165px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="hover:underline cursor-pointer truncate"
                        >
                          {task.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleTaskStar(task.id)}
                          title={task.starred ? 'Unstar task' : 'Star task'}
                          className={`cursor-pointer text-[12px] shrink-0 ${
                            task.starred ? 'text-[#E8B34B]' : 'text-[#3F3F46] hover:text-[#A1A1AA]'
                          }`}
                        >
                          ★
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-[#8E8E98] max-w-[125px] truncate">
                      {task.description}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#A1A1AA] max-w-[130px] truncate">
                      {task.goal}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap font-mono text-[11px]" style={{ color: sm.color }}>
                      {sm.label}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#D4D4D8] tabular-nums whitespace-nowrap">
                      {task.progressDone}/{task.progressTotal}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {totalFindings === 0 ? (
                        <span className="text-[#52525B]">0</span>
                      ) : (
                        <span>
                          <span className="text-[#F0736F]">{task.findings.critical}</span>/
                          <span className="text-[#E8B34B]">{task.findings.high}</span>/
                          <span className="text-[#E09F67]">{task.findings.medium}</span>/
                          <span className="text-[#71717A]">{task.findings.low}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[11px] text-[#D4D4D8] cursor-pointer"
                        >
                          Graph
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleTaskStatus(task.id)}
                          className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[11px] text-[#A1A1AA] cursor-pointer"
                        >
                          {task.status === 'running' ? 'Pause' : 'Run'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleTaskArchive(task.id)}
                          className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[11px] text-[#6E6E77] hover:text-[#D4D4D8] cursor-pointer"
                        >
                          {task.archived ? 'Restore' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#251214] text-[11px] text-[#6E6E77] hover:text-[#F0736F] cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center gap-2 text-[11.5px] text-[#6E6E77]">
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className="h-6 px-1.5 rounded-[5px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#A1A1AA] outline-none"
        >
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
        <span>per page</span>
        <span className="font-mono tabular-nums ml-1">
          1–{Math.min(pageSize, scopedTasks.length)} / {scopedTasks.length} total
        </span>
      </div>
    </div>
  );
}
