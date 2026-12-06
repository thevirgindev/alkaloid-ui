import { FormEvent, useState } from 'react';
import {
  FindingSeverity,
  FindingVerification,
  RetestRun,
  SecurityFinding,
  TestCredential,
  TrackedAsset,
} from '../../model/blackboxTypes';

interface FindingsAssetsTabProps {
  findings: SecurityFinding[];
  assets: TrackedAsset[];
  credentials: TestCredential[];
  retests: RetestRun[];
  onChangeVerification: (findingId: string, verification: FindingVerification) => void;
  onRunRetest: (findingId: string) => void;
  onToggleAssetScope: (assetId: string) => void;
  onSyncAssets: () => void;
  onAddAsset: (host: string, kind: TrackedAsset['kind'], ports: string) => void;
  onAddCredential: (label: string, username: string, secret: string, scope: string, role: string) => void;
  onDeleteCredential: (id: string) => void;
  onSendToChat: (prompt: string) => void;
}

const SEVERITY_COLORS: Record<FindingSeverity, string> = {
  critical: '#F0736F',
  high: '#E8B34B',
  medium: '#E09F67',
  low: '#60A5FA',
};

export function FindingsAssetsTab({
  findings,
  assets,
  credentials,
  retests,
  onChangeVerification,
  onRunRetest,
  onToggleAssetScope,
  onSyncAssets,
  onAddAsset,
  onAddCredential,
  onDeleteCredential,
  onSendToChat,
}: FindingsAssetsTabProps) {
  const [subView, setSubView] = useState<'findings' | 'assets' | 'credentials' | 'retests'>('findings');
  const [severityFilter, setSeverityFilter] = useState<'all' | FindingSeverity>('all');
  const [expandedFindingId, setExpandedFindingId] = useState<string | null>(findings[0]?.id ?? null);
  const [revealedCreds, setRevealedCreds] = useState<Record<string, boolean>>({});
  const [newAssetHost, setNewAssetHost] = useState('');
  const [newAssetPorts, setNewAssetPorts] = useState('443');
  const [newAssetKind, setNewAssetKind] = useState<TrackedAsset['kind']>('web');
  const [credLabel, setCredLabel] = useState('');
  const [credUser, setCredUser] = useState('');
  const [credSecret, setCredSecret] = useState('');
  const [credScope, setCredScope] = useState('api.acme.com');

  const visibleFindings = findings.filter(
    (f) => severityFilter === 'all' || f.severity === severityFilter,
  );

  const handleAssetSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newAssetHost.trim()) return;
    onAddAsset(newAssetHost.trim(), newAssetKind, newAssetPorts.trim() || '443');
    setNewAssetHost('');
  };

  const handleCredSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!credLabel.trim() || !credUser.trim() || !credSecret.trim()) return;
    onAddCredential(credLabel.trim(), credUser.trim(), credSecret.trim(), credScope.trim() || '*', 'tester');
    setCredLabel('');
    setCredUser('');
    setCredSecret('');
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      {/* Sub-navigation strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1A1A20] shrink-0">
        <div className="flex items-center gap-4">
          {(
            [
              { id: 'findings', label: `Findings (${findings.length})` },
              { id: 'assets', label: `Assets (${assets.length})` },
              { id: 'credentials', label: `Credentials (${credentials.length})` },
              { id: 'retests', label: `Retests (${retests.length})` },
            ] as const
          ).map((item) => {
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`relative pb-2 text-[12px] cursor-pointer transition-colors ${
                  active ? 'text-[#F4F4F5] font-medium' : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                }`}
              >
                {item.label}
                {active && <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />}
              </button>
            );
          })}
        </div>

        {subView === 'assets' && (
          <button
            type="button"
            onClick={onSyncAssets}
            className="h-7 px-2.5 mb-1.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#F4F4F5] cursor-pointer"
          >
            Sync Assets
          </button>
        )}
      </div>

      {subView === 'findings' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | FindingSeverity)}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {visibleFindings.map((finding) => {
              const expanded = expandedFindingId === finding.id;
              return (
                <div key={finding.id} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setExpandedFindingId(expanded ? null : finding.id)}
                    className="w-full px-3.5 py-2.5 hover:bg-[#131317]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="font-mono text-[10.5px] uppercase w-16 shrink-0"
                        style={{ color: SEVERITY_COLORS[finding.severity] }}
                      >
                        {finding.severity}
                      </span>
                      <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                        {finding.title}
                      </span>
                      <span className="font-mono text-[11px] text-[#6E6E77] truncate hidden md:inline">
                        {finding.endpoint}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                      <span className="text-[#71717A] tabular-nums">
                        {finding.linkedFlowIds.length} flows
                      </span>
                      <span
                        style={{
                          color:
                            finding.verification === 'fixed'
                              ? '#5FD08A'
                              : finding.verification === 'needs-retest'
                                ? '#E8B34B'
                                : '#A1A1AA',
                        }}
                      >
                        {finding.verification}
                      </span>
                    </div>
                  </button>
                  {expanded && (
                    <div className="px-3.5 pb-3 pt-1 border-t border-[#1A1A20] bg-[#09090B]/60 flex flex-col gap-2 text-[12px]">
                      <div className="text-[#D4D4D8]">
                        <span className="text-[#6E6E77]">Evidence: </span>
                        {finding.evidence}
                      </div>
                      <div className="text-[#A1A1AA]">
                        <span className="text-[#6E6E77]">Remediation: </span>
                        {finding.remediation}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <select
                            value={finding.verification}
                            onChange={(e) =>
                              onChangeVerification(
                                finding.id,
                                e.target.value as FindingVerification,
                              )
                            }
                            className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] text-[#E4E4E7] outline-none"
                          >
                            <option value="confirmed">Confirmed</option>
                            <option value="needs-retest">Needs retest</option>
                            <option value="fixed">Fixed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onRunRetest(finding.id)}
                            className="h-6 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#F4F4F5] cursor-pointer"
                          >
                            Trigger Retest
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToChat(
                              `Fix vulnerability [${finding.severity.toUpperCase()}] ${finding.title} at ${finding.endpoint}.\nRemediation: ${finding.remediation}`,
                            )
                          }
                          className="h-6 px-2.5 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#F4F4F5] cursor-pointer"
                        >
                          Send to Chat
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subView === 'assets' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleAssetSubmit} className="flex flex-wrap items-center gap-2">
            <input
              value={newAssetHost}
              onChange={(e) => setNewAssetHost(e.target.value)}
              placeholder="Add host (e.g. auth.acme.com)"
              className="w-56 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <select
              value={newAssetKind}
              onChange={(e) => setNewAssetKind(e.target.value as TrackedAsset['kind'])}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="web">web</option>
              <option value="api">api</option>
              <option value="internal">internal</option>
              <option value="service">service</option>
            </select>
            <input
              value={newAssetPorts}
              onChange={(e) => setNewAssetPorts(e.target.value)}
              placeholder="Ports"
              className="w-24 h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <button
              type="submit"
              disabled={!newAssetHost.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] text-[#F4F4F5] cursor-pointer"
            >
              + Add asset
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#1A1A20] text-[11px] text-[#6E6E77]">
                  <th className="py-2 px-3 font-medium">Host</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Ports</th>
                  <th className="py-2 px-3 font-medium">Source</th>
                  <th className="py-2 px-3 font-medium">Last synced</th>
                  <th className="py-2 px-3 font-medium text-right">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1A20]">
                {assets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-[#131317]/60">
                    <td className="py-2 px-3 font-mono text-[#F4F4F5]">{asset.host}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#A1A1AA]">{asset.kind}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                      {asset.ports}
                    </td>
                    <td className="py-2 px-3 text-[#71717A]">{asset.source}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#6E6E77] tabular-nums">
                      {asset.lastSyncedAt}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleAssetScope(asset.id)}
                        className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] font-mono text-[10.5px] cursor-pointer"
                        style={{ color: asset.inScope ? '#5FD08A' : '#71717A' }}
                      >
                        {asset.inScope ? 'In scope' : 'Out of scope'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subView === 'credentials' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleCredSubmit} className="flex flex-wrap items-center gap-2">
            <input
              value={credLabel}
              onChange={(e) => setCredLabel(e.target.value)}
              placeholder="Label"
              className="w-40 h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <input
              value={credUser}
              onChange={(e) => setCredUser(e.target.value)}
              placeholder="Username / Email"
              className="w-40 h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <input
              value={credSecret}
              onChange={(e) => setCredSecret(e.target.value)}
              placeholder="Token / Password"
              className="w-44 h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <input
              value={credScope}
              onChange={(e) => setCredScope(e.target.value)}
              placeholder="Scope host"
              className="w-32 h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <button
              type="submit"
              disabled={!credLabel.trim() || !credUser.trim() || !credSecret.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] text-[#F4F4F5] cursor-pointer"
            >
              + Add credential
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {credentials.map((cred) => {
              const revealed = Boolean(revealedCreds[cred.id]);
              return (
                <div key={cred.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <div className="text-[12.5px] font-medium text-[#F4F4F5]">{cred.label}</div>
                    <div className="font-mono text-[11px] text-[#71717A]">
                      {cred.username} · {cred.scope} · {cred.role}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-[#A1A1AA] max-w-[220px] truncate">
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
                      onClick={() => onDeleteCredential(cred.id)}
                      className="px-2 py-0.5 rounded-[4px] hover:bg-[#251214] text-[#F0736F] cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subView === 'retests' && (
        <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
          {retests.map((rt) => (
            <div key={rt.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                  {rt.findingTitle}
                </span>
                <span className="text-[11.5px] text-[#A1A1AA]">{rt.summary}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                <span
                  style={{
                    color: rt.status === 'passed' ? '#5FD08A' : '#F0736F',
                  }}
                >
                  {rt.status}
                </span>
                <span className="text-[#6E6E77] tabular-nums">{rt.ranAt}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
