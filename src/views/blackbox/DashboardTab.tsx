import { useMemo } from 'react';
import { BlackboxState, BlackboxTab } from '../../model/blackboxTypes';
import { buildBlackboxDashboardMetrics } from '../../model/workbenchLogic';

interface DashboardTabProps {
  state: BlackboxState;
  onSelectTab: (tab: BlackboxTab) => void;
  onOpenTask: (taskId: string) => void;
  onDecideApproval: (recordId: string, decision: 'allowed' | 'denied') => void;
  onSendToChat: (prompt: string) => void;
}

export function DashboardTab({
  state,
  onSelectTab,
  onOpenTask,
  onDecideApproval,
  onSendToChat,
}: DashboardTabProps) {
  const metrics = useMemo(() => buildBlackboxDashboardMetrics(state), [state]);
  const pendingApprovals = useMemo(
    () => state.approvalRecords.filter((r) => r.status === 'pending'),
    [state.approvalRecords],
  );
  const recentTasks = useMemo(
    () => state.tasks.filter((t) => !t.archived).slice(0, 6),
    [state.tasks],
  );
  const priorityFindings = useMemo(
    () => state.findings.slice(0, 5),
    [state.findings],
  );
  const recentLogs = useMemo(() => state.logs.slice(0, 5), [state.logs]);

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-4 overflow-y-auto">
      {/* Top 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y lg:divide-y-0 lg:divide-x divide-[#1A1A20] shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('tasks')}
          className="p-3.5 text-left hover:bg-[#131317]/60 transition-colors cursor-pointer flex flex-col gap-1"
        >
          <span className="text-[11px] text-[#6E6E77]">Active tasks</span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[20px] font-semibold text-[#F4F4F5] tabular-nums">
              {metrics.runningTasks}
            </span>
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
              of {metrics.totalTasks} · max {state.maxConcurrency}
            </span>
          </div>
          <span className="font-mono text-[10.5px] text-[#8E8E98] tabular-nums">
            {metrics.pausedTasks} paused · {metrics.completedTasks} completed
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('findings')}
          className="p-3.5 text-left hover:bg-[#131317]/60 transition-colors cursor-pointer flex flex-col gap-1"
        >
          <span className="text-[11px] text-[#6E6E77]">Findings ledger</span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[20px] font-semibold text-[#F4F4F5] tabular-nums">
              {metrics.totalFindings}
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              <span className="text-[#F0736F]">{metrics.criticalFindings}C</span>
              <span className="text-[#52525B]"> / </span>
              <span className="text-[#E8B34B]">{metrics.highFindings}H</span>
              <span className="text-[#52525B]"> / </span>
              <span className="text-[#E09F67]">{metrics.mediumFindings}M</span>
              <span className="text-[#52525B]"> / </span>
              <span className="text-[#71717A]">{metrics.lowFindings}L</span>
            </span>
          </div>
          <span className="font-mono text-[10.5px] text-[#8E8E98] tabular-nums">
            {metrics.inScopeAssets}/{metrics.totalAssets} assets in scope · {metrics.fixedFindings} fixed
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('traffic')}
          className="p-3.5 text-left hover:bg-[#131317]/60 transition-colors cursor-pointer flex flex-col gap-1"
        >
          <span className="text-[11px] text-[#6E6E77]">Proxy capture</span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[20px] font-semibold text-[#F4F4F5] tabular-nums">
              {metrics.totalFlows}
            </span>
            <span
              className="font-mono text-[11px]"
              style={{ color: state.proxyRecording ? '#5FD08A' : '#A1A1AA' }}
            >
              {state.proxyRecording ? 'Recording' : 'Paused'} :{state.proxyPort}
            </span>
          </div>
          <span className="font-mono text-[10.5px] text-[#8E8E98] tabular-nums">
            {metrics.errorFlows} non-2xx · {metrics.serverErrorFlows} HTTP 5xx
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('approvals')}
          className="p-3.5 text-left hover:bg-[#131317]/60 transition-colors cursor-pointer flex flex-col gap-1"
        >
          <span className="text-[11px] text-[#6E6E77]">Approval queue</span>
          <div className="flex items-baseline gap-2">
            <span
              className="font-mono text-[20px] font-semibold tabular-nums"
              style={{ color: metrics.pendingApprovals > 0 ? '#E8B34B' : '#F4F4F5' }}
            >
              {metrics.pendingApprovals}
            </span>
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
              pending · {metrics.connectedMcpCount}/{state.mcpServers.length} MCP
            </span>
          </div>
          <span className="font-mono text-[10.5px] text-[#8E8E98] tabular-nums">
            {metrics.enabledWorkflowsCount} workflows active
          </span>
        </button>
      </div>

      {/* Main Two-Column Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4 items-start">
        {/* Left: Tasks + Asset Posture */}
        <div className="flex flex-col gap-4 min-w-0">
          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#1A1A20] flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Autonomous tasks
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('tasks')}
                className="text-[11px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
              >
                View all tasks →
              </button>
            </div>
            <div className="divide-y divide-[#1A1A20]">
              {recentTasks.map((task) => {
                const pct =
                  task.progressTotal > 0
                    ? Math.round((task.progressDone / task.progressTotal) * 100)
                    : 0;
                const statusColor =
                  task.status === 'running'
                    ? '#60A5FA'
                    : task.status === 'completed'
                      ? '#5FD08A'
                      : task.status === 'paused'
                        ? '#E8B34B'
                        : '#F0736F';
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    className="w-full px-3.5 py-2.5 hover:bg-[#131317]/70 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                          {task.name}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#6E6E77] shrink-0">
                          {task.id}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#71717A] truncate">
                        {task.target} · {task.model} · {task.sessions.length} workers
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] tabular-nums">
                      <span className="w-14 text-right text-[#A1A1AA]">{pct}%</span>
                      <span className="w-16 text-right capitalize" style={{ color: statusColor }}>
                        {task.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Priority Findings */}
          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#1A1A20] flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Verified findings
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('findings')}
                className="text-[11px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
              >
                Open ledger →
              </button>
            </div>
            <div className="divide-y divide-[#1A1A20]">
              {priorityFindings.map((f) => (
                <div
                  key={f.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-mono text-[10.5px] uppercase shrink-0"
                        style={{
                          color:
                            f.severity === 'critical'
                              ? '#F0736F'
                              : f.severity === 'high'
                                ? '#E8B34B'
                                : f.severity === 'medium'
                                  ? '#E09F67'
                                  : '#60A5FA',
                        }}
                      >
                        {f.severity}
                      </span>
                      <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {f.title}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] text-[#6E6E77] truncate">
                      {f.endpoint}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToChat(
                        `Fix [${f.severity.toUpperCase()}] ${f.title} (${f.endpoint}). Remediation: ${f.remediation}`,
                      )
                    }
                    className="h-6 px-2 rounded-[5px] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#E4E4E7] cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Send to Chat
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Actionable Approvals + System Events */}
        <div className="flex flex-col gap-4 min-w-0">
          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#1A1A20] flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Pending approvals
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('approvals')}
                className="text-[11px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
              >
                Policy rules →
              </button>
            </div>
            {pendingApprovals.length === 0 ? (
              <div className="px-3.5 py-5 text-[12px] text-[#6E6E77]">
                No pending interception approvals.
              </div>
            ) : (
              <div className="divide-y divide-[#1A1A20]">
                {pendingApprovals.map((rec) => (
                  <div key={rec.id} className="p-3.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-[#E8B34B]">
                        #{rec.num} · {rec.tool} · {rec.sourceTaskId}
                      </span>
                      <span className="text-[#6E6E77] tabular-nums">{rec.requestedAt}</span>
                    </div>
                    <div className="text-[12px] text-[#D4D4D8]">{rec.contextSummary}</div>
                    <pre className="p-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] font-mono text-[10.5px] text-[#A1A1AA] whitespace-pre-wrap break-all m-0">
                      {rec.argumentsJson}
                    </pre>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onDecideApproval(rec.id, 'allowed')}
                        className="h-6.5 px-2.5 rounded-[5px] bg-[#E4E4E7] hover:opacity-90 text-[11px] font-medium text-[#09090B] cursor-pointer whitespace-nowrap"
                      >
                        Allow once
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideApproval(rec.id, 'denied')}
                        className="h-6.5 px-2.5 rounded-[5px] border border-[#F0736F]/30 hover:bg-[#251214] text-[11px] text-[#F0736F] cursor-pointer whitespace-nowrap"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#1A1A20] flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Recent activity
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('logs')}
                className="text-[11px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
              >
                All logs →
              </button>
            </div>
            <div className="divide-y divide-[#1A1A20] font-mono text-[11px]">
              {recentLogs.map((log) => (
                <div key={log.id} className="px-3.5 py-2 flex items-start gap-2.5">
                  <span
                    className="uppercase w-10 shrink-0"
                    style={{
                      color:
                        log.level === 'error'
                          ? '#F0736F'
                          : log.level === 'warn'
                            ? '#E8B34B'
                            : '#60A5FA',
                    }}
                  >
                    {log.level}
                  </span>
                  <span className="text-[#D4D4D8] flex-1 break-words">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
