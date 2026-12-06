import { FormEvent, useMemo, useState } from 'react';
import {
  HttpMethod,
  SecurityFinding,
  TestCredential,
  TrafficFlow,
} from '../../model/blackboxTypes';
import { formatTrafficFlowAsCurl } from '../../model/workbenchLogic';
import { SvgIcon } from '../../components/SvgIcon';

interface TrafficTabProps {
  flows: TrafficFlow[];
  findings: SecurityFinding[];
  credentials: TestCredential[];
  proxyRecording: boolean;
  proxyPort: number;
  onToggleRecording: () => void;
  onSimulateFlow: () => void;
  onReplayFlow: (flow: TrafficFlow) => void;
  onDispatchCustomRequest: (input: {
    method: HttpMethod;
    url: string;
    headers: Record<string, string>;
    body: string;
  }) => void;
  onDeleteHost: (host: string) => void;
  onPurgeAll: () => void;
  onLinkFlowsToFinding: (flowIds: string[], findingId: string) => void;
  onSendToChat: (prompt: string) => void;
}

function statusColor(status: number): string {
  if (status >= 500) return '#F0736F';
  if (status >= 400) return '#E8B34B';
  if (status >= 300) return '#60A5FA';
  return '#5FD08A';
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function parseHeaderLines(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function formatHeaderLines(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

export function TrafficTab({
  flows,
  findings,
  credentials,
  proxyRecording,
  proxyPort,
  onToggleRecording,
  onSimulateFlow,
  onReplayFlow,
  onDispatchCustomRequest,
  onDeleteHost,
  onPurgeAll,
  onLinkFlowsToFinding,
  onSendToChat,
}: TrafficTabProps) {
  const [hostFilter, setHostFilter] = useState('');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | HttpMethod>('all');
  const [bodyKeyword, setBodyKeyword] = useState('');
  const [pathFilter, setPathFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | '2xx' | '3xx' | '4xx' | '5xx'>('all');
  const [minBytes, setMinBytes] = useState('');
  const [maxBytes, setMaxBytes] = useState('');
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectedFlowId, setInspectedFlowId] = useState<string | null>(null);
  const [targetFindingId, setTargetFindingId] = useState<string>(findings[0]?.id ?? '');
  const [copiedCurlId, setCopiedCurlId] = useState<string | null>(null);

  // Request Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeMethod, setComposeMethod] = useState<HttpMethod>('GET');
  const [composeUrl, setComposeUrl] = useState('https://api.acme.com/v1/orders?id=1002');
  const [composeHeaders, setComposeHeaders] = useState('Accept: application/json');
  const [composeBody, setComposeBody] = useState('');
  const [injectCredId, setInjectCredId] = useState('');

  const uniqueHosts = useMemo(
    () => Array.from(new Set(flows.map((f) => f.host))),
    [flows],
  );

  const filteredFlows = useMemo(() => {
    const hq = hostFilter.trim().toLowerCase();
    const sq = search.trim().toLowerCase();
    const bq = bodyKeyword.trim().toLowerCase();
    const pq = pathFilter.trim().toLowerCase();
    const minB = minBytes ? Number(minBytes) : null;
    const maxB = maxBytes ? Number(maxBytes) : null;

    return flows.filter((f) => {
      if (hq && !f.host.toLowerCase().includes(hq)) return false;
      if (methodFilter !== 'all' && f.method !== methodFilter) return false;
      if (sq && !f.url.toLowerCase().includes(sq) && !f.method.toLowerCase().includes(sq)) {
        return false;
      }
      if (
        bq &&
        !f.responseBody.toLowerCase().includes(bq) &&
        !f.requestBody.toLowerCase().includes(bq)
      ) {
        return false;
      }
      if (pq && !f.path.toLowerCase().includes(pq)) return false;
      if (statusFilter === '2xx' && (f.status < 200 || f.status >= 300)) return false;
      if (statusFilter === '3xx' && (f.status < 300 || f.status >= 400)) return false;
      if (statusFilter === '4xx' && (f.status < 400 || f.status >= 500)) return false;
      if (statusFilter === '5xx' && f.status < 500) return false;
      if (minB !== null && !Number.isNaN(minB) && f.sizeBytes < minB) return false;
      if (maxB !== null && !Number.isNaN(maxB) && f.sizeBytes > maxB) return false;
      return true;
    });
  }, [
    flows,
    hostFilter,
    methodFilter,
    search,
    bodyKeyword,
    pathFilter,
    statusFilter,
    minBytes,
    maxBytes,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFlows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageSlice = filteredFlows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const inspectedFlow = useMemo(
    () => flows.find((f) => f.id === inspectedFlowId) ?? null,
    [flows, inspectedFlowId],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleInjectCredential = (credId: string) => {
    setInjectCredId(credId);
    const cred = credentials.find((c) => c.id === credId);
    if (!cred) return;
    const parsed = parseHeaderLines(composeHeaders);
    if (cred.secret.toLowerCase().startsWith('bearer ') || cred.secret.includes('.')) {
      parsed.Authorization = cred.secret.startsWith('Bearer ')
        ? cred.secret
        : `Bearer ${cred.secret} (${cred.role})`;
    } else {
      parsed.Authorization = `Bearer ${cred.username}:${cred.secret}`;
    }
    setComposeHeaders(formatHeaderLines(parsed));
  };

  const handleComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!composeUrl.trim()) return;
    onDispatchCustomRequest({
      method: composeMethod,
      url: composeUrl.trim(),
      headers: parseHeaderLines(composeHeaders),
      body: composeBody,
    });
  };

  const openEditorWithFlow = (flow: TrafficFlow) => {
    setComposeMethod(flow.method);
    setComposeUrl(flow.url);
    setComposeHeaders(formatHeaderLines(flow.requestHeaders));
    setComposeBody(flow.requestBody);
    setInjectCredId('');
    setComposerOpen(true);
  };

  const copyFlowCurl = async (flow: TrafficFlow) => {
    const cmd = formatTrafficFlowAsCurl(flow);
    try {
      await navigator.clipboard?.writeText(cmd);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
    setCopiedCurlId(flow.id);
    window.setTimeout(() => setCopiedCurlId((cur) => (cur === flow.id ? null : cur)), 1600);
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h3 className="text-[14px] font-semibold text-[#F4F4F5] m-0">Traffic</h3>
          <div className="text-[11.5px] text-[#6E6E77]">
            Global recording proxy · inspect, replay, and compose HTTP traffic
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleRecording}
            className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] font-mono text-[11px] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: proxyRecording ? '#5FD08A' : '#6E6E77' }}
            />
            <span style={{ color: proxyRecording ? '#5FD08A' : '#A1A1AA' }}>
              {proxyRecording ? 'Recording' : 'Paused'}
            </span>
            <span className="text-[#6E6E77]">:{proxyPort}</span>
          </button>
          <span className="font-mono text-[11px] text-[#6E6E77] tabular-nums">
            {flows.length} records
          </span>
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className={`h-7 px-2.5 rounded-[6px] border text-[11.5px] cursor-pointer whitespace-nowrap transition-colors ${
              composerOpen
                ? 'border-[#52525B] bg-[#1F1F26] text-[#F4F4F5]'
                : 'border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[#E4E4E7]'
            }`}
          >
            {composerOpen ? 'Hide composer' : '+ Compose request'}
          </button>
          <button
            type="button"
            onClick={onSimulateFlow}
            className="h-7 px-2.5 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] text-[11.5px] text-[#F4F4F5] cursor-pointer whitespace-nowrap"
          >
            + Simulate request
          </button>
        </div>
      </div>

      {/* Inline HTTP Request Composer */}
      {composerOpen && (
        <form
          onSubmit={handleComposerSubmit}
          className="rounded-[8px] border border-[#272730] bg-[#0B0B0E] p-3 flex flex-col gap-2.5 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#F4F4F5]">Request composer</span>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close request composer"
              className="w-6 h-6 rounded-[5px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer"
            >
              <SvgIcon name="close" size={11} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Compose HTTP method"
              value={composeMethod}
              onChange={(e) => setComposeMethod(e.target.value as HttpMethod)}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              value={composeUrl}
              onChange={(e) => setComposeUrl(e.target.value)}
              placeholder="https://api.acme.com/v1/orders?id=1002"
              aria-label="Compose URL"
              className="flex-1 min-w-[240px] h-7 px-2.5 rounded-[6px] border border-[#1A1A20] focus:border-[#52525B] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
            />
            <select
              aria-label="Inject credential"
              value={injectCredId}
              onChange={(e) => handleInjectCredential(e.target.value)}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11px] text-[#A1A1AA] outline-none max-w-[200px]"
            >
              <option value="">Inject credential...</option>
              {credentials.map((cred) => (
                <option key={cred.id} value={cred.id}>
                  {cred.label} ({cred.role})
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!composeUrl.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 disabled:opacity-40 text-[11.5px] font-medium text-[#09090B] cursor-pointer disabled:cursor-default whitespace-nowrap"
            >
              Send request
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#6E6E77]">Headers (Key: Value per line)</span>
              <textarea
                value={composeHeaders}
                onChange={(e) => setComposeHeaders(e.target.value)}
                rows={3}
                className="w-full p-2 rounded-[6px] border border-[#1A1A20] focus:border-[#52525B] bg-[#09090B] font-mono text-[11px] text-[#D4D4D8] outline-none resize-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#6E6E77]">Request body</span>
              <textarea
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                rows={3}
                placeholder='{"amount": 100}'
                className="w-full p-2 rounded-[6px] border border-[#1A1A20] focus:border-[#52525B] bg-[#09090B] font-mono text-[11px] text-[#D4D4D8] placeholder:text-[#52525B] outline-none resize-none"
              />
            </label>
          </div>
        </form>
      )}

      {/* Primary Filter Row */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <select
          value={hostFilter}
          onChange={(e) => setHostFilter(e.target.value)}
          className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
        >
          <option value="">All targets</option>
          {uniqueHosts.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <input
          value={hostFilter}
          onChange={(e) => setHostFilter(e.target.value)}
          placeholder="host..."
          className="w-36 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
        />
        <button
          type="button"
          disabled={!hostFilter.trim()}
          onClick={() => {
            onDeleteHost(hostFilter.trim());
            setHostFilter('');
          }}
          className="h-7 px-2.5 rounded-[6px] border border-[#272730] disabled:opacity-40 text-[11.5px] text-[#F0736F] hover:bg-[#251214] cursor-pointer disabled:cursor-default whitespace-nowrap"
        >
          Delete target
        </button>
        <button
          type="button"
          onClick={onPurgeAll}
          className="h-7 px-2.5 rounded-[6px] border border-[#272730] text-[11.5px] text-[#F0736F] hover:bg-[#251214] cursor-pointer whitespace-nowrap"
        >
          Purge all
        </button>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search URL / method..."
          className="flex-1 min-w-[160px] h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
        />
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'all' | HttpMethod)}
          className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#D4D4D8] outline-none"
        >
          <option value="all">All methods</option>
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="PATCH">PATCH</option>
          <option value="DELETE">DELETE</option>
        </select>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#A1A1AA] outline-none"
        >
          <option value={20}>20 / page</option>
          <option value={50}>50 / page</option>
        </select>
        <div className="flex items-center gap-1 font-mono text-[11px] text-[#6E6E77] tabular-nums">
          <span>
            {filteredFlows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filteredFlows.length)} / {filteredFlows.length}
          </span>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="w-6 h-6 rounded-[4px] border border-[#1A1A20] disabled:opacity-40 cursor-pointer"
          >
            ‹
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="w-6 h-6 rounded-[4px] border border-[#1A1A20] disabled:opacity-40 cursor-pointer"
          >
            ›
          </button>
        </div>
      </div>

      {/* Advanced Filters Strip */}
      <div className="rounded-[6px] border border-[#1A1A20] bg-[#0B0B0E] px-2.5 py-2 flex flex-wrap items-center gap-2 shrink-0">
        <span className="text-[11px] text-[#6E6E77] shrink-0">Advanced filters</span>
        <input
          value={bodyKeyword}
          onChange={(e) => setBodyKeyword(e.target.value)}
          placeholder="Response body keyword"
          className="w-44 h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
        />
        <input
          value={pathFilter}
          onChange={(e) => setPathFilter(e.target.value)}
          placeholder="Path (e.g. /api/user/...)"
          className="w-40 h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | '2xx' | '3xx' | '4xx' | '5xx')
          }
          className="h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] text-[11px] text-[#D4D4D8] outline-none"
        >
          <option value="all">All statuses</option>
          <option value="2xx">2xx OK</option>
          <option value="3xx">3xx Redirect</option>
          <option value="4xx">4xx Client</option>
          <option value="5xx">5xx Server</option>
        </select>
        <span className="text-[11px] text-[#6E6E77]">Size</span>
        <input
          value={minBytes}
          onChange={(e) => setMinBytes(e.target.value)}
          placeholder="Min (B)"
          className="w-20 h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] outline-none"
        />
        <span className="text-[#52525B]">–</span>
        <input
          value={maxBytes}
          onChange={(e) => setMaxBytes(e.target.value)}
          placeholder="Max (B)"
          className="w-20 h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] outline-none"
        />
      </div>

      {/* Selection Bar */}
      <div className="flex items-center gap-2.5 text-[11.5px] text-[#6E6E77] shrink-0">
        <span className="font-mono tabular-nums">{selectedIds.length} flows selected</span>
        {findings.length > 0 && (
          <>
            <select
              value={targetFindingId}
              onChange={(e) => setTargetFindingId(e.target.value)}
              className="h-6 px-2 rounded-[5px] border border-[#1A1A20] bg-[#09090B] text-[11px] text-[#A1A1AA] outline-none"
            >
              {findings.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id}: {f.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={selectedIds.length === 0 || !targetFindingId}
              onClick={() => {
                onLinkFlowsToFinding(selectedIds, targetFindingId);
                setSelectedIds([]);
              }}
              className="h-6 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] disabled:opacity-40 text-[11px] text-[#E4E4E7] cursor-pointer disabled:cursor-default whitespace-nowrap"
            >
              Link to finding
            </button>
          </>
        )}
      </div>

      {/* Traffic Table + Flow Inspector */}
      <div className="flex-1 min-h-[240px] flex flex-col gap-3">
        <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] overflow-auto flex-1 min-h-0">
          <table className="w-full border-collapse text-left min-w-[760px]">
            <thead>
              <tr className="border-b border-[#1A1A20] text-[11px] text-[#6E6E77]">
                <th className="py-2 px-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all visible flows"
                    checked={
                      pageSlice.length > 0 &&
                      pageSlice.every((f) => selectedIds.includes(f.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? pageSlice.map((f) => f.id) : [])
                    }
                  />
                </th>
                <th className="py-2 px-2.5 font-medium">Time</th>
                <th className="py-2 px-2.5 font-medium">Host</th>
                <th className="py-2 px-2.5 font-medium">Method</th>
                <th className="py-2 px-2.5 font-medium">URL</th>
                <th className="py-2 px-2.5 font-medium">Status</th>
                <th className="py-2 px-2.5 font-medium">Content-Type</th>
                <th className="py-2 px-2.5 font-medium text-right">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A20] font-mono text-[11.5px]">
              {pageSlice.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center font-sans text-[12px] text-[#6E6E77]">
                    No captured HTTP flows match the filters.
                  </td>
                </tr>
              ) : (
                pageSlice.map((flow) => {
                  const active = flow.id === inspectedFlowId;
                  return (
                    <tr
                      key={flow.id}
                      onClick={() => setInspectedFlowId(flow.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#18181F]' : 'hover:bg-[#131317]/70'
                      }`}
                    >
                      <td
                        className="py-2 px-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(flow.id)}
                          onChange={() => toggleSelect(flow.id)}
                          aria-label={`Select flow ${flow.url}`}
                        />
                      </td>
                      <td className="py-2 px-2.5 text-[#71717A] tabular-nums whitespace-nowrap">
                        {flow.timestamp}
                      </td>
                      <td className="py-2 px-2.5 text-[#D4D4D8] whitespace-nowrap">{flow.host}</td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-[#1A1A20] text-[10.5px] text-[#F4F4F5]">
                          {flow.method}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-[#A1A1AA] max-w-[300px] truncate">
                        {flow.url}
                      </td>
                      <td
                        className="py-2 px-2.5 tabular-nums whitespace-nowrap"
                        style={{ color: statusColor(flow.status) }}
                      >
                        {flow.status}
                      </td>
                      <td className="py-2 px-2.5 text-[#71717A] whitespace-nowrap">
                        {flow.contentType}
                      </td>
                      <td className="py-2 px-2.5 text-right text-[#D4D4D8] tabular-nums whitespace-nowrap">
                        {formatBytes(flow.sizeBytes)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Flow Inspector Drawer */}
        {inspectedFlow && (
          <div className="rounded-[8px] border border-[#272730] bg-[#0B0B0E] p-3 flex flex-col gap-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 font-mono text-[11.5px]">
                <span className="text-[#F4F4F5] font-medium">{inspectedFlow.method}</span>
                <span className="text-[#A1A1AA] truncate">{inspectedFlow.url}</span>
                <span style={{ color: statusColor(inspectedFlow.status) }}>
                  {inspectedFlow.status}
                </span>
                <span className="text-[#6E6E77] tabular-nums">{inspectedFlow.durationMs}ms</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onReplayFlow(inspectedFlow)}
                  className="h-6 px-2 rounded-[5px] bg-[#E4E4E7] hover:opacity-90 text-[11px] font-medium text-[#09090B] cursor-pointer whitespace-nowrap"
                >
                  Replay
                </button>
                <button
                  type="button"
                  onClick={() => openEditorWithFlow(inspectedFlow)}
                  className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#E4E4E7] cursor-pointer whitespace-nowrap"
                >
                  Edit &amp; Replay
                </button>
                <button
                  type="button"
                  onClick={() => copyFlowCurl(inspectedFlow)}
                  className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
                >
                  {copiedCurlId === inspectedFlow.id ? 'Copied cURL' : 'Copy cURL'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendToChat(
                      `Analyze HTTP flow ${inspectedFlow.method} ${inspectedFlow.url} (${inspectedFlow.status}):\nResponse: ${inspectedFlow.responseBody.slice(0, 300)}`,
                    )
                  }
                  className="h-6 px-2 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#F4F4F5] cursor-pointer whitespace-nowrap"
                >
                  Send to Chat
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedFlowId(null)}
                  aria-label="Close flow inspector"
                  className="w-6 h-6 rounded-[5px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer"
                >
                  <SvgIcon name="close" size={11} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono text-[11px]">
              <div className="rounded-[6px] border border-[#1A1A20] bg-[#09090B] p-2 max-h-32 overflow-y-auto">
                <div className="text-[#6E6E77] mb-1">Request</div>
                {Object.entries(inspectedFlow.requestHeaders).map(([k, v]) => (
                  <div key={k} className="text-[#A1A1AA] truncate">
                    {k}: {v}
                  </div>
                ))}
                {inspectedFlow.requestBody && (
                  <div className="mt-1.5 pt-1 border-t border-[#1A1A20] text-[#E4E4E7] whitespace-pre-wrap break-words">
                    {inspectedFlow.requestBody}
                  </div>
                )}
              </div>
              <div className="rounded-[6px] border border-[#1A1A20] bg-[#09090B] p-2 max-h-32 overflow-y-auto">
                <div className="text-[#6E6E77] mb-1">Response</div>
                {Object.entries(inspectedFlow.responseHeaders).map(([k, v]) => (
                  <div key={k} className="text-[#A1A1AA] truncate">
                    {k}: {v}
                  </div>
                ))}
                {inspectedFlow.responseBody && (
                  <div className="mt-1.5 pt-1 border-t border-[#1A1A20] text-[#7FE0A3] whitespace-pre-wrap break-words">
                    {inspectedFlow.responseBody}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
