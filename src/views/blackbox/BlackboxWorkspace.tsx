import { useEffect, useRef, useState } from 'react';
import {
  AppNotification,
  BlackboxState,
  BlackboxTab,
  FindingVerification,
  HttpMethod,
  TrafficFlow,
} from '../../model/blackboxTypes';
import { evaluateHttpReplayDispatch } from '../../model/workbenchLogic';
import { SvgIcon } from '../../components/SvgIcon';
import { DashboardTab } from './DashboardTab';
import { TasksTab } from './TasksTab';
import { TrafficTab } from './TrafficTab';
import { FindingsAssetsTab } from './FindingsAssetsTab';
import { ApprovalsTab } from './ApprovalsTab';
import { AutomationTab } from './AutomationTab';
import { LogsTab } from './LogsTab';

interface BlackboxWorkspaceProps {
  state: BlackboxState;
  activeTab: BlackboxTab;
  sidebarOpen: boolean;
  onSelectTab: (tab: BlackboxTab) => void;
  onToggleSidebar: () => void;
  onBackToChat: () => void;
  onSendToChat: (prompt: string) => void;
  onAddAllowRuleFromApproval: (toolName: string, pattern: string) => void;
  onUpdateState: (updater: (prev: BlackboxState) => BlackboxState) => void;
}

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function BlackboxWorkspace({
  state,
  activeTab,
  sidebarOpen,
  onSelectTab,
  onToggleSidebar,
  onBackToChat,
  onSendToChat,
  onAddAllowRuleFromApproval,
  onUpdateState,
}: BlackboxWorkspaceProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [pendingOpenTaskId, setPendingOpenTaskId] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const pendingApprovals = state.approvalRecords.filter((r) => r.status === 'pending').length;
  const unreadNotifs = state.notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [notifOpen]);

  const handleOpenTask = (taskId: string) => {
    setPendingOpenTaskId(taskId);
    onSelectTab('tasks');
  };

  const handleDecideApproval = (
    recordId: string,
    decision: 'allowed' | 'denied',
    alwaysAllowRule?: boolean,
  ) => {
    onUpdateState((prev) => {
      const target = prev.approvalRecords.find((r) => r.id === recordId);
      if (target && alwaysAllowRule) {
        try {
          const parsed = JSON.parse(target.argumentsJson) as { command?: string };
          if (parsed.command) {
            onAddAllowRuleFromApproval(target.tool, parsed.command);
          }
        } catch {
          onAddAllowRuleFromApproval(target.tool, '*');
        }
      }
      return {
        ...prev,
        approvalRecords: prev.approvalRecords.map((r) =>
          r.id === recordId
            ? {
                ...r,
                status: decision,
                decidedBy: 'Operator',
                decidedAt: nowStamp(),
                executionOutput:
                  decision === 'allowed'
                    ? 'Approved by operator; execution completed.'
                    : 'Denied by operator.',
              }
            : r,
        ),
        notifications: prev.notifications.map((n) =>
          n.targetTab === 'approvals' ? { ...n, read: true } : n,
        ),
        logs: [
          {
            id: `log-${Date.now()}`,
            timestamp: nowStamp(),
            level: decision === 'allowed' ? 'info' : 'warn',
            source: 'approvals',
            message: `Operator ${decision} approval #${target?.num ?? recordId}.`,
          },
          ...prev.logs,
        ],
      };
    });
  };

  const handleChangeFindingVerification = (
    findingId: string,
    verification: FindingVerification,
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      findings: prev.findings.map((f) =>
        f.id === findingId ? { ...f, verification } : f,
      ),
    }));
  };

  const handleRunRetest = (findingId: string) => {
    onUpdateState((prev) => {
      const target = prev.findings.find((f) => f.id === findingId);
      if (!target) return prev;
      const passed = target.verification === 'fixed';
      const notif: AppNotification | null = passed
        ? null
        : {
            id: `notif-${Date.now()}`,
            title: `Retest confirmed ${target.id} vulnerable`,
            detail: `${target.title} remains reproducible on ${target.endpoint}.`,
            severity: 'critical',
            timestamp: nowStamp().slice(0, 11),
            read: false,
            targetTab: 'findings',
            taskId: target.taskId,
          };
      return {
        ...prev,
        retests: [
          {
            id: `rt-${Date.now()}`,
            findingId,
            findingTitle: target.title,
            status: passed ? 'passed' : 'vulnerable',
            ranAt: nowStamp().slice(0, 11),
            summary: passed
              ? `Verified remediation against ${target.endpoint}.`
              : `Replayed ${target.endpoint}; vulnerability remains reproducible.`,
          },
          ...prev.retests,
        ],
        notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
        logs: [
          {
            id: `log-${Date.now()}`,
            timestamp: nowStamp(),
            level: passed ? 'info' : 'warn',
            source: 'retest',
            message: `Completed retest for ${findingId}: ${passed ? 'passed' : 'vulnerable'}.`,
          },
          ...prev.logs,
        ],
      };
    });
  };

  const handleToggleAssetScope = (assetId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        a.id === assetId ? { ...a, inScope: !a.inScope } : a,
      ),
    }));
  };

  const dispatchHttpRequest = (input: {
    method: HttpMethod;
    url: string;
    headers: Record<string, string>;
    body: string;
  }) => {
    onUpdateState((prev) => {
      const ts = nowStamp();
      const result = evaluateHttpReplayDispatch({
        ...input,
        state: prev,
        timestamp: ts,
        shortTimestamp: ts.slice(0, 11),
      });
      return {
        ...prev,
        traffic: [result.flow, ...prev.traffic],
        logs: [result.logEntry, ...prev.logs],
        notifications: result.notification
          ? [result.notification, ...prev.notifications]
          : prev.notifications,
      };
    });
  };

  const handleReplayFlow = (flow: TrafficFlow) => {
    dispatchHttpRequest({
      method: flow.method,
      url: flow.url,
      headers: flow.requestHeaders,
      body: flow.requestBody,
    });
  };

  const handleClickNotification = (notif: AppNotification) => {
    onUpdateState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notif.id ? { ...n, read: true } : n,
      ),
    }));
    setNotifOpen(false);
    if (notif.taskId) {
      setPendingOpenTaskId(notif.taskId);
      onSelectTab('tasks');
      return;
    }
    onSelectTab(notif.targetTab ?? 'logs');
  };

  const tabs: Array<{ id: BlackboxTab; label: string; count?: number; countColor?: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'traffic', label: 'Traffic' },
    { id: 'findings', label: 'Findings & Assets' },
    {
      id: 'approvals',
      label: 'Approvals',
      count: pendingApprovals > 0 ? pendingApprovals : undefined,
      countColor: '#E8B34B',
    },
    { id: 'automation', label: 'Automation' },
    { id: 'logs', label: 'Logs' },
  ];

  return (
    <main className="flex-1 min-w-0 h-full flex flex-col rounded-[12px] border border-[#1A1A20] bg-[#0D0D10] overflow-hidden">
      {/* Main Header (44px) matching ConversationStream */}
      <header className="w-full h-[44px] shrink-0 px-3 border-b border-[#1A1A20] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Show sidebar (Ctrl+B)"
              className="w-7 h-7 rounded-[6px] hover:bg-[#131317] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
            >
              <SvgIcon name="sidebar-left" size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={onBackToChat}
            className="h-7 px-2 rounded-[6px] hover:bg-[#131317] flex items-center gap-1 text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0 transition-colors"
          >
            <SvgIcon name="chevron-right" size={11} className="rotate-180" />
            <span>Chat</span>
          </button>
          <span className="text-[#272730]">/</span>
          <span className="text-[13.5px] font-semibold text-[#F4F4F5] tracking-tight">
            Blackbox
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-[#6E6E77] ml-1">
            proxy :{state.proxyPort} {state.proxyRecording ? 'recording' : 'paused'}
          </span>
        </div>

        {/* Live Notifications Popover Trigger */}
        <div ref={notifRef} className="relative flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Blackbox notifications"
            className={`h-7 px-2.5 rounded-[6px] border text-[11.5px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              notifOpen
                ? 'border-[#52525B] bg-[#1A1A20] text-[#F4F4F5]'
                : 'border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[#D4D4D8]'
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M12.5 10.5c-.6-.6-1-1.4-1-2.5V6.5a3.5 3.5 0 1 0-7 0V8c0 1.1-.4 1.9-1 2.5h9ZM6.8 12.8a1.5 1.5 0 0 0 2.4 0"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Alerts</span>
            {unreadNotifs > 0 && (
              <span className="font-mono text-[10.5px] text-[#E8B34B] tabular-nums">
                {unreadNotifs}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-[34px] z-50 w-[340px] max-h-[380px] rounded-[8px] border border-[#272730] bg-[#0B0B0E] shadow-2xl flex flex-col overflow-hidden">
              <div className="px-3 py-2 border-b border-[#1A1A20] flex items-center justify-between gap-2 shrink-0">
                <span className="text-[12px] font-medium text-[#F4F4F5]">
                  Notifications ({unreadNotifs} unread)
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  {unreadNotifs > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                        }))
                      }
                      className="text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  {state.notifications.some((n) => n.read) && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          notifications: prev.notifications.filter((n) => !n.read),
                        }))
                      }
                      className="text-[#6E6E77] hover:text-[#F0736F] cursor-pointer"
                    >
                      Clear read
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#1A1A20]">
                {state.notifications.length === 0 ? (
                  <div className="px-3 py-6 text-center text-[11.5px] text-[#6E6E77]">
                    No notifications yet.
                  </div>
                ) : (
                  state.notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleClickNotification(n)}
                      className={`w-full px-3 py-2.5 text-left hover:bg-[#131317] transition-colors cursor-pointer flex flex-col gap-1 ${
                        n.read ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono text-[10.5px] uppercase"
                          style={{
                            color:
                              n.severity === 'critical'
                                ? '#F0736F'
                                : n.severity === 'warning'
                                  ? '#E8B34B'
                                  : '#60A5FA',
                          }}
                        >
                          {n.severity}
                        </span>
                        <span className="font-mono text-[10px] text-[#6E6E77] tabular-nums">
                          {n.timestamp}
                        </span>
                      </div>
                      <div className="text-[12px] font-medium text-[#F4F4F5]">{n.title}</div>
                      <div className="text-[11px] text-[#8E8E98] leading-snug">{n.detail}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* 7 Consolidated Flat Underline Tabs */}
      <nav
        aria-label="Blackbox sections"
        className="w-full h-[38px] shrink-0 px-4 border-b border-[#1A1A20] bg-[#09090B]/40 flex items-stretch gap-5 overflow-x-auto no-scrollbar"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative h-full flex items-center gap-1.5 text-[12px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                active ? 'text-[#F4F4F5] font-medium' : 'text-[#6E6E77] hover:text-[#A1A1AA]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className="font-mono text-[10.5px] tabular-nums"
                  style={{ color: tab.countColor ?? '#A1A1AA' }}
                >
                  {tab.count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F4F4F5] rounded-full"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Tab Content */}
      <div className="flex-1 min-h-0 w-full overflow-hidden">
        {activeTab === 'dashboard' && (
          <DashboardTab
            state={state}
            onSelectTab={onSelectTab}
            onOpenTask={handleOpenTask}
            onDecideApproval={(recordId, decision) => handleDecideApproval(recordId, decision)}
            onSendToChat={onSendToChat}
          />
        )}

        {activeTab === 'tasks' && (
          <TasksTab
            tasks={state.tasks}
            categories={state.categories}
            maxConcurrency={state.maxConcurrency}
            findings={state.findings}
            assets={state.assets}
            credentials={state.credentials}
            retests={state.retests}
            traffic={state.traffic}
            approvalRecords={state.approvalRecords}
            initialSelectedTaskId={pendingOpenTaskId}
            onClearInitialSelectedTask={() => setPendingOpenTaskId(null)}
            onChangeMaxConcurrency={(next) =>
              onUpdateState((prev) => ({ ...prev, maxConcurrency: next }))
            }
            onAddCategory={(cat) =>
              onUpdateState((prev) =>
                prev.categories.includes(cat)
                  ? prev
                  : { ...prev, categories: [...prev.categories, cat] },
              )
            }
            onDeleteCategory={(cat) =>
              onUpdateState((prev) => ({
                ...prev,
                categories: prev.categories.filter((c) => c !== cat),
              }))
            }
            onCreateTask={(input) =>
              onUpdateState((prev) => {
                const slug = input.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/(^-|-$)/g, '')
                  .slice(0, 12);
                const id = `t-${slug || Date.now().toString().slice(-4)}`;
                const shortTs = nowStamp().slice(0, 11);
                return {
                  ...prev,
                  tasks: [
                    {
                      id,
                      name: input.name,
                      description: input.description,
                      goal: input.goal,
                      category: input.category,
                      target: input.target,
                      status: 'running',
                      starred: false,
                      pinned: false,
                      archived: false,
                      progressDone: 0,
                      progressTotal: 3,
                      findings: { critical: 0, high: 0, medium: 0, low: 0 },
                      model: input.model,
                      createdAt: shortTs,
                      sessions: [
                        {
                          id: `ws-${Date.now()}`,
                          label: 'work#1',
                          role: 'orchestrator',
                          summary: `Exploring ${input.target}`,
                          status: 'exploring',
                          startedAt: shortTs,
                          iterations: 1,
                        },
                      ],
                      graph: {
                        nodes: [
                          {
                            id: `${id}-start`,
                            kind: 'start',
                            title: `Start: ${id}`,
                            summary: input.target,
                            detail: input.description,
                            x: 60,
                            y: 160,
                            timestamp: shortTs,
                            status: 'verified',
                          },
                          {
                            id: `${id}-goal`,
                            kind: 'goal',
                            title: 'Goal',
                            summary: input.goal,
                            detail: input.goal,
                            x: 290,
                            y: 160,
                            timestamp: shortTs,
                            status: 'active',
                          },
                        ],
                        edges: [
                          {
                            id: `${id}-e1`,
                            from: `${id}-start`,
                            to: `${id}-goal`,
                            kind: 'spawns',
                          },
                        ],
                      },
                      broadcasts: [
                        {
                          id: `bc-${Date.now()}`,
                          agent: 'orchestrator',
                          message: `Launched task targeting ${input.target}.`,
                          timestamp: shortTs,
                        },
                      ],
                    },
                    ...prev.tasks,
                  ],
                  notifications: [
                    {
                      id: `notif-${Date.now()}`,
                      title: `Launched task ${id}`,
                      detail: `${input.name} started targeting ${input.target}.`,
                      severity: 'info',
                      timestamp: shortTs,
                      read: false,
                      targetTab: 'tasks',
                      taskId: id,
                    },
                    ...prev.notifications,
                  ],
                  logs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: nowStamp(),
                      level: 'info',
                      source: 'tasks',
                      message: `Launched autonomous task ${id} (${input.name}) on ${input.target}.`,
                    },
                    ...prev.logs,
                  ],
                };
              })
            }
            onToggleTaskStatus={(taskId) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId
                    ? { ...t, status: t.status === 'running' ? 'paused' : 'running' }
                    : t,
                ),
              }))
            }
            onToggleTaskStar={(taskId) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId ? { ...t, starred: !t.starred } : t,
                ),
              }))
            }
            onToggleTaskArchive={(taskId) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId ? { ...t, archived: !t.archived } : t,
                ),
              }))
            }
            onDeleteTask={(taskId) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== taskId),
              }))
            }
            onAddBroadcast={(taskId, message) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId
                    ? {
                        ...t,
                        broadcasts: [
                          {
                            id: `bc-${Date.now()}`,
                            agent: 'operator',
                            message,
                            timestamp: nowStamp().slice(0, 11),
                          },
                          ...t.broadcasts,
                        ],
                      }
                    : t,
                ),
              }))
            }
            onToggleSessionStatus={(taskId, sessionId) =>
              onUpdateState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId
                    ? {
                        ...t,
                        sessions: t.sessions.map((s) =>
                          s.id === sessionId
                            ? {
                                ...s,
                                status: s.status === 'exploring' ? 'paused' : 'exploring',
                              }
                            : s,
                        ),
                      }
                    : t,
                ),
              }))
            }
            onChangeFindingVerification={handleChangeFindingVerification}
            onRunRetest={handleRunRetest}
            onToggleAssetScope={handleToggleAssetScope}
            onDecideApproval={handleDecideApproval}
            onSendToChat={onSendToChat}
          />
        )}

        {activeTab === 'traffic' && (
          <TrafficTab
            flows={state.traffic}
            findings={state.findings}
            credentials={state.credentials}
            proxyRecording={state.proxyRecording}
            proxyPort={state.proxyPort}
            onToggleRecording={() =>
              onUpdateState((prev) => ({ ...prev, proxyRecording: !prev.proxyRecording }))
            }
            onSimulateFlow={() =>
              onUpdateState((prev) => {
                const samples = [
                  {
                    host: 'api.acme.com',
                    method: 'POST' as const,
                    path: '/v1/tokens/refresh',
                    status: 200,
                    ct: 'application/json',
                    body: '{"access_token":"eyJhbGci...","expires_in":3600}',
                  },
                  {
                    host: 'admin.acme.com',
                    method: 'GET' as const,
                    path: '/api/audit-export',
                    status: 403,
                    ct: 'application/json',
                    body: '{"error":"admin_mfa_required"}',
                  },
                  {
                    host: 'shop.acme.com',
                    method: 'POST' as const,
                    path: '/api/import',
                    status: 500,
                    ct: 'application/json',
                    body: '{"error":"Unhandled parser panic in XML loader"}',
                  },
                ];
                const pick = samples[prev.traffic.length % samples.length];
                const flowId = `tf-${Date.now().toString().slice(-5)}`;
                const ts = nowStamp();
                const serverErrNotif: AppNotification | null =
                  pick.status >= 500
                    ? {
                        id: `notif-${Date.now()}`,
                        title: `HTTP ${pick.status} captured on ${pick.host}`,
                        detail: `${pick.method} ${pick.path} returned server error on proxy :${prev.proxyPort}.`,
                        severity: 'critical',
                        timestamp: ts.slice(0, 11),
                        read: false,
                        targetTab: 'traffic',
                      }
                    : null;
                return {
                  ...prev,
                  traffic: [
                    {
                      id: flowId,
                      timestamp: ts,
                      host: pick.host,
                      method: pick.method,
                      path: pick.path,
                      url: `https://${pick.host}${pick.path}`,
                      status: pick.status,
                      contentType: pick.ct,
                      sizeBytes: pick.body.length,
                      durationMs: 36,
                      requestHeaders: { Host: pick.host, 'User-Agent': 'alkaloid-proxy/1.0' },
                      requestBody: '',
                      responseHeaders: { 'Content-Type': pick.ct },
                      responseBody: pick.body,
                    },
                    ...prev.traffic,
                  ],
                  notifications: serverErrNotif
                    ? [serverErrNotif, ...prev.notifications]
                    : prev.notifications,
                  logs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: ts,
                      level: pick.status >= 500 ? 'warn' : 'info',
                      source: `proxy:${prev.proxyPort}`,
                      message: `Captured ${pick.method} https://${pick.host}${pick.path} -> ${pick.status}`,
                    },
                    ...prev.logs,
                  ],
                };
              })
            }
            onReplayFlow={handleReplayFlow}
            onDispatchCustomRequest={dispatchHttpRequest}
            onDeleteHost={(host) =>
              onUpdateState((prev) => ({
                ...prev,
                traffic: prev.traffic.filter((f) => f.host !== host),
              }))
            }
            onPurgeAll={() => onUpdateState((prev) => ({ ...prev, traffic: [] }))}
            onLinkFlowsToFinding={(flowIds, findingId) =>
              onUpdateState((prev) => ({
                ...prev,
                traffic: prev.traffic.map((f) =>
                  flowIds.includes(f.id) ? { ...f, linkedFindingId: findingId } : f,
                ),
                findings: prev.findings.map((fd) =>
                  fd.id === findingId
                    ? {
                        ...fd,
                        linkedFlowIds: Array.from(new Set([...fd.linkedFlowIds, ...flowIds])),
                      }
                    : fd,
                ),
              }))
            }
            onSendToChat={onSendToChat}
          />
        )}

        {activeTab === 'findings' && (
          <FindingsAssetsTab
            findings={state.findings}
            assets={state.assets}
            credentials={state.credentials}
            retests={state.retests}
            onChangeVerification={handleChangeFindingVerification}
            onRunRetest={handleRunRetest}
            onToggleAssetScope={handleToggleAssetScope}
            onSyncAssets={() =>
              onUpdateState((prev) => ({
                ...prev,
                assets: prev.assets.map((a) => ({
                  ...a,
                  lastSyncedAt: nowStamp().slice(0, 11),
                })),
                logs: [
                  {
                    id: `log-${Date.now()}`,
                    timestamp: nowStamp(),
                    level: 'info',
                    source: 'asset-sync',
                    message: `Synchronized ${prev.assets.length} tracked workspace assets.`,
                  },
                  ...prev.logs,
                ],
              }))
            }
            onAddAsset={(host, kind, ports) =>
              onUpdateState((prev) => ({
                ...prev,
                assets: [
                  {
                    id: `as-${Date.now()}`,
                    host,
                    kind,
                    ports,
                    inScope: true,
                    source: 'Operator',
                    lastSyncedAt: nowStamp().slice(0, 11),
                  },
                  ...prev.assets,
                ],
              }))
            }
            onAddCredential={(label, username, secret, scope, role) =>
              onUpdateState((prev) => ({
                ...prev,
                credentials: [
                  {
                    id: `cred-${Date.now()}`,
                    label,
                    username,
                    secret,
                    scope,
                    role,
                    verified: true,
                  },
                  ...prev.credentials,
                ],
              }))
            }
            onDeleteCredential={(id) =>
              onUpdateState((prev) => ({
                ...prev,
                credentials: prev.credentials.filter((c) => c.id !== id),
              }))
            }
            onSendToChat={onSendToChat}
          />
        )}

        {activeTab === 'approvals' && (
          <ApprovalsTab
            records={state.approvalRecords}
            interceptionRules={state.interceptionRules}
            assetRules={state.assetInterceptionRules}
            onDecideRecord={handleDecideApproval}
            onAddInterceptionRule={(rule) =>
              onUpdateState((prev) => ({
                ...prev,
                interceptionRules: [
                  { ...rule, id: `ir-${Date.now()}`, hitCount: 0 },
                  ...prev.interceptionRules,
                ],
              }))
            }
            onToggleInterceptionRule={(ruleId) =>
              onUpdateState((prev) => ({
                ...prev,
                interceptionRules: prev.interceptionRules.map((r) =>
                  r.id === ruleId ? { ...r, enabled: !r.enabled } : r,
                ),
              }))
            }
            onDeleteInterceptionRule={(ruleId) =>
              onUpdateState((prev) => ({
                ...prev,
                interceptionRules: prev.interceptionRules.filter((r) => r.id !== ruleId),
              }))
            }
            onToggleAssetRule={(ruleId) =>
              onUpdateState((prev) => ({
                ...prev,
                assetInterceptionRules: prev.assetInterceptionRules.map((ar) =>
                  ar.id === ruleId ? { ...ar, enabled: !ar.enabled } : ar,
                ),
              }))
            }
            onAddAssetRule={(hostPattern, mode, note) =>
              onUpdateState((prev) => ({
                ...prev,
                assetInterceptionRules: [
                  { id: `air-${Date.now()}`, hostPattern, mode, note, enabled: true },
                  ...prev.assetInterceptionRules,
                ],
              }))
            }
          />
        )}

        {activeTab === 'automation' && (
          <AutomationTab
            workflows={state.workflows}
            mcpServers={state.mcpServers}
            skills={state.skills}
            onToggleWorkflow={(id) =>
              onUpdateState((prev) => ({
                ...prev,
                workflows: prev.workflows.map((wf) =>
                  wf.id === id ? { ...wf, enabled: !wf.enabled } : wf,
                ),
              }))
            }
            onRunWorkflowNow={(id) =>
              onUpdateState((prev) => {
                const target = prev.workflows.find((w) => w.id === id);
                const shortTs = nowStamp().slice(0, 11);
                return {
                  ...prev,
                  workflows: prev.workflows.map((wf) =>
                    wf.id === id ? { ...wf, runCount: wf.runCount + 1, lastRun: shortTs } : wf,
                  ),
                  notifications: target
                    ? [
                        {
                          id: `notif-${Date.now()}`,
                          title: `Workflow ran: ${target.name}`,
                          detail: target.actionSummary,
                          severity: 'info',
                          timestamp: shortTs,
                          read: false,
                          targetTab: 'automation',
                        },
                        ...prev.notifications,
                      ]
                    : prev.notifications,
                  logs: [
                    {
                      id: `log-${Date.now()}`,
                      timestamp: nowStamp(),
                      level: 'info',
                      source: 'automation',
                      message: `Executed workflow "${target?.name ?? id}": ${target?.actionSummary ?? 'completed'}.`,
                    },
                    ...prev.logs,
                  ],
                };
              })
            }
            onAddWorkflow={(name, trigger, actionSummary) =>
              onUpdateState((prev) => ({
                ...prev,
                workflows: [
                  {
                    id: `wf-${Date.now()}`,
                    name,
                    trigger,
                    actionSummary,
                    enabled: true,
                    lastRun: 'Never',
                    runCount: 0,
                  },
                  ...prev.workflows,
                ],
              }))
            }
            onToggleMcpServer={(id) =>
              onUpdateState((prev) => ({
                ...prev,
                mcpServers: prev.mcpServers.map((m) =>
                  m.id === id
                    ? {
                        ...m,
                        connected: !m.connected,
                        latencyMs: !m.connected ? 14 : null,
                      }
                    : m,
                ),
              }))
            }
            onToggleSkill={(id) =>
              onUpdateState((prev) => ({
                ...prev,
                skills: prev.skills.map((s) =>
                  s.id === id ? { ...s, enabled: !s.enabled } : s,
                ),
              }))
            }
            onExecuteTool={(toolName, target) => {
              const out =
                toolName === 'bash'
                  ? `Finished dev [unoptimized] target(s) in 0.84s (${target})`
                  : toolName === 'http_probe'
                    ? `HTTP/2 200 OK · TLS 1.3 · target ${target}`
                    : `Read 42 lines from ${target}`;
              onUpdateState((prev) => ({
                ...prev,
                logs: [
                  {
                    id: `log-${Date.now()}`,
                    timestamp: nowStamp(),
                    level: 'info',
                    source: `tool:${toolName}`,
                    message: `${toolName}(${target}) -> ok`,
                  },
                  ...prev.logs,
                ],
              }));
              return out;
            }}
            onSendToChat={onSendToChat}
          />
        )}

        {activeTab === 'logs' && (
          <LogsTab
            llmRecordings={state.llmRecordings}
            logs={state.logs}
            notifications={state.notifications}
            onClearLogs={() => onUpdateState((prev) => ({ ...prev, logs: [] }))}
            onMarkAllNotificationsRead={() =>
              onUpdateState((prev) => ({
                ...prev,
                notifications: prev.notifications.map((n) => ({ ...n, read: true })),
              }))
            }
            onJumpToTab={onSelectTab}
          />
        )}
      </div>
    </main>
  );
}
