import { FormEvent, useMemo, useState } from 'react';
import {
  ApprovalRecord,
  ApprovalRecordStatus,
  AssetInterceptionRule,
  DecisionSource,
  InterceptionRule,
} from '../../model/blackboxTypes';

interface ApprovalsTabProps {
  records: ApprovalRecord[];
  interceptionRules: InterceptionRule[];
  assetRules: AssetInterceptionRule[];
  onDecideRecord: (recordId: string, decision: 'allowed' | 'denied', alwaysAllowRule?: boolean) => void;
  onAddInterceptionRule: (rule: Omit<InterceptionRule, 'id' | 'hitCount'>) => void;
  onToggleInterceptionRule: (ruleId: string) => void;
  onDeleteInterceptionRule: (ruleId: string) => void;
  onToggleAssetRule: (ruleId: string) => void;
  onAddAssetRule: (hostPattern: string, mode: AssetInterceptionRule['mode'], note: string) => void;
}

function recordStatusColor(status: ApprovalRecordStatus): string {
  if (status === 'allowed') return '#5FD08A';
  if (status === 'denied') return '#F0736F';
  return '#E8B34B';
}

export function ApprovalsTab({
  records,
  interceptionRules,
  assetRules,
  onDecideRecord,
  onAddInterceptionRule,
  onToggleInterceptionRule,
  onDeleteInterceptionRule,
  onToggleAssetRule,
  onAddAssetRule,
}: ApprovalsTabProps) {
  const [subView, setSubView] = useState<'records' | 'rules' | 'assets'>('records');
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalRecordStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | DecisionSource>('all');
  const [actorFilter, setActorFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [ruleName, setRuleName] = useState('');
  const [ruleTool, setRuleTool] = useState('bash');
  const [rulePattern, setRulePattern] = useState('');
  const [ruleAction, setRuleAction] = useState<InterceptionRule['action']>('require-approval');
  const [assetHost, setAssetHost] = useState('');
  const [assetMode, setAssetMode] = useState<AssetInterceptionRule['mode']>('intercept');
  const [assetNote, setAssetNote] = useState('');

  const pendingRecords = useMemo(
    () => records.filter((r) => r.status === 'pending'),
    [records],
  );

  const uniqueActors = useMemo(
    () => Array.from(new Set(records.map((r) => r.decidedBy).filter((a) => a && a !== '—'))),
    [records],
  );

  const filteredRecords = useMemo(
    () =>
      records.filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (sourceFilter !== 'all' && r.decisionSource !== sourceFilter) return false;
        if (actorFilter !== 'all' && r.decidedBy !== actorFilter) return false;
        return true;
      }),
    [records, statusFilter, sourceFilter, actorFilter],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRuleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !rulePattern.trim()) return;
    onAddInterceptionRule({
      name: ruleName.trim(),
      toolName: ruleTool,
      pattern: rulePattern.trim(),
      action: ruleAction,
      enabled: true,
    });
    setRuleName('');
    setRulePattern('');
  };

  const handleAssetRuleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!assetHost.trim()) return;
    onAddAssetRule(assetHost.trim(), assetMode, assetNote.trim() || 'Operator policy');
    setAssetHost('');
    setAssetNote('');
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1A1A20] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSubView('records')}
            className={`relative pb-2 text-[12px] cursor-pointer flex items-center gap-1.5 ${
              subView === 'records'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            <span>Approval Records</span>
            {pendingRecords.length > 0 && (
              <span className="font-mono text-[10.5px] text-[#E8B34B] tabular-nums">
                {pendingRecords.length}
              </span>
            )}
            {subView === 'records' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubView('rules')}
            className={`relative pb-2 text-[12px] cursor-pointer ${
              subView === 'rules'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            Interception Rules ({interceptionRules.length})
            {subView === 'rules' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubView('assets')}
            className={`relative pb-2 text-[12px] cursor-pointer ${
              subView === 'assets'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            Asset Interception ({assetRules.length})
            {subView === 'assets' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
        </div>
      </div>

      {subView === 'records' && (
        <div className="flex flex-col gap-4">
          {/* Header & Filters */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[14px] font-semibold text-[#F4F4F5] m-0">Approval records</h3>
                <span className="font-mono text-[11px] text-[#E8B34B] tabular-nums">
                  {pendingRecords.length} pending
                </span>
              </div>
              <p className="text-[11.5px] text-[#6E6E77] m-0 mt-0.5">
                Expand a record to inspect tool arguments, rule matching, and allow or deny execution.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ApprovalRecordStatus)}
                className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="allowed">Allowed</option>
                <option value="denied">Denied</option>
              </select>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | DecisionSource)}
                className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
              >
                <option value="all">All sources</option>
                <option value="model-decision">Model decision</option>
                <option value="rule-match">Rule match</option>
                <option value="operator">Operator</option>
              </select>
              <select
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
              >
                <option value="all">All actors</option>
                {uniqueActors.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pending Queue */}
          <div className="rounded-[8px] border border-[#272730] bg-[#0B0B0E] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#1A1A20] flex items-center justify-between text-[12px]">
              <span className="font-medium text-[#F4F4F5]">
                Pending ({pendingRecords.length})
              </span>
              <span className="text-[11px] text-[#6E6E77]">expand to allow or deny</span>
            </div>
            {pendingRecords.length === 0 ? (
              <div className="px-3.5 py-4 text-[12px] text-[#6E6E77]">
                No pending approval requests.
              </div>
            ) : (
              pendingRecords.map((rec) => {
                const expanded = Boolean(expandedIds[rec.id]);
                return (
                  <div key={rec.id} className="border-b border-[#1A1A20] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => toggleExpand(rec.id)}
                      className="w-full px-3.5 py-2.5 hover:bg-[#131317]/60 grid grid-cols-[20px_44px_64px_120px_1fr_1fr_96px_110px] items-center gap-2 text-left text-[11.5px] cursor-pointer"
                    >
                      <span className="font-mono text-[#6E6E77]">{expanded ? '▾' : '▸'}</span>
                      <span className="font-mono text-[#A1A1AA] tabular-nums">{rec.num}</span>
                      <span className="font-mono text-[#F4F4F5]">{rec.tool}</span>
                      <span className="font-mono text-[#A1A1AA] truncate">
                        {rec.sourceTaskId} · {rec.workLabel}
                      </span>
                      <span className="text-[#D4D4D8] truncate">{rec.matchedRule}</span>
                      <span className="font-mono text-[#71717A] truncate">{rec.argumentsJson}</span>
                      <span className="font-mono text-[#E8B34B]">Pending</span>
                      <span className="font-mono text-[#6E6E77] tabular-nums text-right">
                        {rec.requestedAt}
                      </span>
                    </button>
                    {expanded && (
                      <div className="px-4 py-3 border-t border-[#1A1A20] bg-[#09090B] flex flex-col gap-2.5">
                        <div className="text-[12px] text-[#D4D4D8]">{rec.contextSummary}</div>
                        <pre className="p-2.5 rounded-[6px] border border-[#1A1A20] bg-[#0D0D10] font-mono text-[11px] text-[#E4E4E7] whitespace-pre-wrap break-words m-0">
                          {rec.argumentsJson}
                        </pre>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDecideRecord(rec.id, 'allowed', false)}
                            className="h-7 px-3 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 text-[11.5px] font-medium text-[#09090B] cursor-pointer"
                          >
                            Allow once
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideRecord(rec.id, 'allowed', true)}
                            className="h-7 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#F4F4F5] cursor-pointer"
                          >
                            Always allow rule
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideRecord(rec.id, 'denied', false)}
                            className="h-7 px-3 rounded-[6px] border border-[#F0736F]/30 hover:bg-[#251214] text-[11.5px] text-[#F0736F] cursor-pointer"
                          >
                            Deny
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* All Records Table */}
          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-x-auto">
            <div className="px-3.5 py-2 border-b border-[#1A1A20] text-[12px] font-medium text-[#F4F4F5]">
              All records ({filteredRecords.length})
            </div>
            <table className="w-full border-collapse text-left text-[11.5px]">
              <thead>
                <tr className="border-b border-[#1A1A20] text-[11px] text-[#6E6E77]">
                  <th className="py-2 px-2 font-medium">#</th>
                  <th className="py-2 px-2 font-medium">Tool</th>
                  <th className="py-2 px-2 font-medium">Source</th>
                  <th className="py-2 px-2 font-medium">Matched rule</th>
                  <th className="py-2 px-2 font-medium">Arguments</th>
                  <th className="py-2 px-2 font-medium">Status</th>
                  <th className="py-2 px-2 font-medium">By</th>
                  <th className="py-2 px-2 font-medium">Requested</th>
                  <th className="py-2 px-2 font-medium">Decided</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A20]">
                {filteredRecords.map((rec) => {
                  const exp = Boolean(expandedIds[`all-${rec.id}`]);
                  return (
                    <tr
                      key={`all-${rec.id}`}
                      onClick={() => toggleExpand(`all-${rec.id}`)}
                      className="hover:bg-[#131317]/60 cursor-pointer"
                    >
                      <td className="py-2 px-2 font-mono text-[#A1A1AA] tabular-nums">{rec.num}</td>
                      <td className="py-2 px-2 font-mono text-[#F4F4F5]">{rec.tool}</td>
                      <td className="py-2 px-2 font-mono text-[#A1A1AA] whitespace-nowrap">
                        {rec.sourceTaskId} · {rec.workLabel}
                      </td>
                      <td className="py-2 px-2 text-[#D4D4D8] max-w-[135px] truncate" title={rec.ruleSummary}>
                        {rec.matchedRule}
                      </td>
                      <td className="py-2 px-2 font-mono text-[#71717A] max-w-[140px] truncate">
                        {exp ? rec.executionOutput || rec.argumentsJson : rec.argumentsJson}
                      </td>
                      <td
                        className="py-2 px-2 font-mono capitalize whitespace-nowrap"
                        style={{ color: recordStatusColor(rec.status) }}
                      >
                        {rec.status}
                      </td>
                      <td className="py-2 px-2 text-[#A1A1AA]">{rec.decidedBy}</td>
                      <td className="py-2 px-2 font-mono text-[#6E6E77] tabular-nums whitespace-nowrap">
                        {rec.requestedAt}
                      </td>
                      <td className="py-2 px-2 font-mono text-[#6E6E77] tabular-nums whitespace-nowrap">
                        {rec.decidedAt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subView === 'rules' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleRuleSubmit} className="flex flex-wrap items-center gap-2">
            <input
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Rule name"
              className="w-44 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <select
              value={ruleTool}
              onChange={(e) => setRuleTool(e.target.value)}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="bash">bash</option>
              <option value="edit_file">edit_file</option>
              <option value="read_file">read_file</option>
            </select>
            <input
              value={rulePattern}
              onChange={(e) => setRulePattern(e.target.value)}
              placeholder="Pattern (e.g. curl *|wget *)"
              className="w-56 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <select
              value={ruleAction}
              onChange={(e) => setRuleAction(e.target.value as InterceptionRule['action'])}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="require-approval">Require approval</option>
              <option value="allow">Allow</option>
              <option value="deny">Deny</option>
            </select>
            <button
              type="submit"
              disabled={!ruleName.trim() || !rulePattern.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] text-[#F4F4F5] cursor-pointer"
            >
              + Add rule
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {interceptionRules.map((rule) => (
              <div key={rule.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="text-[12.5px] font-medium text-[#F4F4F5]">{rule.name}</span>
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {rule.toolName} · {rule.pattern} · {rule.hitCount} hits
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="font-mono text-[11px]"
                    style={{
                      color:
                        rule.action === 'allow'
                          ? '#5FD08A'
                          : rule.action === 'deny'
                            ? '#F0736F'
                            : '#E8B34B',
                    }}
                  >
                    {rule.action}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleInterceptionRule(rule.id)}
                    className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] text-[#D4D4D8] cursor-pointer"
                  >
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteInterceptionRule(rule.id)}
                    className="h-6 px-2 rounded-[5px] hover:bg-[#251214] text-[11px] text-[#F0736F] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subView === 'assets' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleAssetRuleSubmit} className="flex flex-wrap items-center gap-2">
            <input
              value={assetHost}
              onChange={(e) => setAssetHost(e.target.value)}
              placeholder="Host pattern (e.g. *.staging.acme.com)"
              className="w-56 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <select
              value={assetMode}
              onChange={(e) => setAssetMode(e.target.value as AssetInterceptionRule['mode'])}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="intercept">Intercept</option>
              <option value="passthrough">Passthrough</option>
              <option value="block">Block</option>
            </select>
            <input
              value={assetNote}
              onChange={(e) => setAssetNote(e.target.value)}
              placeholder="Note..."
              className="flex-1 min-w-[160px] h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <button
              type="submit"
              disabled={!assetHost.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] text-[#F4F4F5] cursor-pointer"
            >
              + Add host rule
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {assetRules.map((ar) => (
              <div key={ar.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="font-mono text-[12px] text-[#F4F4F5]">{ar.hostPattern}</span>
                  <span className="text-[11.5px] text-[#71717A]">{ar.note}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="font-mono text-[11px]"
                    style={{
                      color:
                        ar.mode === 'intercept'
                          ? '#5FD08A'
                          : ar.mode === 'block'
                            ? '#F0736F'
                            : '#A1A1AA',
                    }}
                  >
                    {ar.mode}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleAssetRule(ar.id)}
                    className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] text-[#D4D4D8] cursor-pointer"
                  >
                    {ar.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
