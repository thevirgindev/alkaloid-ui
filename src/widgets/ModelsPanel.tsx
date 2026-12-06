import { FormEvent, useMemo, useState } from 'react';
import {
  ModelConnection,
  ModelDescriptor,
  ProviderId,
  ReasoningEffort,
} from '../model/types';
import { getConnectionStatusMeta, getModelAccentColor } from '../model/workbenchLogic';
import { ConnectionStatusIndicator } from '../components/ConnectionStatusIndicator';
import { ProviderGlyph } from '../components/ProviderGlyph';
import { SvgIcon } from '../components/SvgIcon';

interface ModelsPanelProps {
  selectedModel: string;
  models: ModelDescriptor[];
  connections: ModelConnection[];
  reasoningEffort: ReasoningEffort;
  onSelectModel: (modelId: string) => void;
  onChangeReasoningEffort: (effort: ReasoningEffort) => void;
  onUpdateConnection: (id: ProviderId, patch: Partial<ModelConnection>) => void;
  onTestConnection: (id: ProviderId) => void;
  onAddCustomModel: (model: ModelDescriptor) => void;
  onRemoveCustomModel: (modelId: string) => void;
  onOpenSettingsConnections?: () => void;
  onClose: () => void;
}

const EFFORT_OPTIONS: Array<{ id: ReasoningEffort; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

export function ModelsPanel({
  selectedModel,
  models,
  connections,
  reasoningEffort,
  onSelectModel,
  onChangeReasoningEffort,
  onUpdateConnection,
  onTestConnection,
  onAddCustomModel,
  onRemoveCustomModel,
  onOpenSettingsConnections,
  onClose,
}: ModelsPanelProps) {
  const [tab, setTab] = useState<'models' | 'connections'>('models');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [editingConnId, setEditingConnId] = useState<ProviderId | null>(null);
  const [endpointDraft, setEndpointDraft] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [addingModel, setAddingModel] = useState(false);
  const [newModelName, setNewModelName] = useState('');
  const [newModelProvider, setNewModelProvider] = useState<ProviderId>('ollama');
  const [newModelContext, setNewModelContext] = useState('128K');

  const connMap = useMemo(() => {
    const map = new Map<ProviderId, ModelConnection>();
    for (const c of connections) map.set(c.id, c);
    return map;
  }, [connections]);

  const connectedCount = useMemo(
    () => connections.filter((c) => c.enabled && c.status === 'connected').length,
    [connections],
  );

  const groupedModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return connections
      .map((conn) => {
        const providerMatches = conn.name.toLowerCase().includes(q);
        const list = models.filter((m) => {
          if (m.providerId !== conn.id) return false;
          if (!q) return true;
          return (
            providerMatches ||
            m.name.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q)
          );
        });
        return { conn, models: list };
      })
      .filter((group) => group.models.length > 0 || (!q && !group.conn.enabled));
  }, [connections, models, query]);

  const flatVisibleModels = useMemo(
    () => groupedModels.flatMap((g) => g.models),
    [groupedModels],
  );

  const safeActiveIndex =
    flatVisibleModels.length > 0
      ? Math.min(activeIndex, flatVisibleModels.length - 1)
      : -1;

  const startEditingConnection = (conn: ModelConnection) => {
    if (editingConnId === conn.id) {
      setEditingConnId(null);
      return;
    }
    setEditingConnId(conn.id);
    setEndpointDraft(conn.endpoint);
    setKeyDraft(conn.apiKeyHint);
  };

  const openConnectForProvider = (conn: ModelConnection) => {
    setTab('connections');
    setEditingConnId(conn.id);
    setEndpointDraft(conn.endpoint);
    setKeyDraft(conn.apiKeyHint);
  };

  const handleSaveConnection = (id: ProviderId) => {
    const cleanEndpoint = endpointDraft.trim();
    onUpdateConnection(id, {
      ...(cleanEndpoint ? { endpoint: cleanEndpoint } : {}),
      apiKeyHint: keyDraft.trim(),
      enabled: true,
    });
    setEditingConnId(null);
  };

  const handleCreateCustomModel = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newModelName.trim();
    if (!trimmed) return;
    const providerConn = connMap.get(newModelProvider);
    onAddCustomModel({
      id: trimmed,
      name: trimmed,
      providerId: newModelProvider,
      contextWindow: newModelContext.trim() || '128K',
      capabilities: [newModelProvider === 'ollama' ? 'Local' : 'Custom', 'Tools'],
      description: `Configured via ${providerConn?.name ?? newModelProvider}`,
      reasoningSupport: true,
      isCustom: true,
    });
    onSelectModel(trimmed);
    setNewModelName('');
    setAddingModel(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Model and connection selector"
      className="absolute bottom-full right-0 mb-2 w-[min(372px,100%)] max-w-full rounded-[11px] border border-[#272730] bg-[#131317] shadow-2xl z-30 flex flex-col overflow-hidden"
    >
      {/* T3 Code-inspired top search + compact switcher */}
      <div className="w-full px-2.5 py-2 border-b border-[#1A1A20] bg-[#0D0D10]/85 flex flex-wrap items-center gap-1.5">
        <div className="relative flex-1 min-w-0 flex items-center">
          <SvgIcon
            name="search"
            size={11}
            className="absolute left-2 text-[#6E6E77] pointer-events-none"
          />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              if (tab !== 'models') setTab('models');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
                return;
              }
              if (tab !== 'models' || flatVisibleModels.length === 0) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % flatVisibleModels.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex(
                  (prev) => (prev - 1 + flatVisibleModels.length) % flatVisibleModels.length,
                );
              } else if (e.key === 'Enter' && safeActiveIndex >= 0) {
                e.preventDefault();
                const picked = flatVisibleModels[safeActiveIndex];
                if (picked) {
                  onSelectModel(picked.name);
                  onClose();
                }
              }
            }}
            placeholder="Search models..."
            aria-label="Search models"
            className="w-full h-7 pl-6.5 pr-2 rounded-[6px] border border-[#22222A] focus:border-[#52525B] bg-[#09090B] text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
          />
        </div>

        <div className="flex items-center rounded-[6px] border border-[#1A1A20] bg-[#09090B] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('models')}
            className={`px-2 py-0.5 rounded-[4px] text-[10.5px] cursor-pointer transition-colors ${
              tab === 'models'
                ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            Models
          </button>
          <button
            type="button"
            onClick={() => setTab('connections')}
            className={`px-2 py-0.5 rounded-[4px] text-[10.5px] cursor-pointer transition-colors flex items-center gap-1 ${
              tab === 'connections'
                ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            <span>Connections</span>
            <span className="font-mono text-[9.5px] text-[#6E6E77] tabular-nums">
              {connectedCount}/{connections.length}
            </span>
          </button>
        </div>
      </div>

      {tab === 'models' ? (
        <div className="flex flex-col">
          <div className="max-h-64 overflow-y-auto px-1.5 py-1.5 flex flex-col gap-2">
            {groupedModels.length === 0 ? (
              <div className="px-3 py-5 text-center text-[11.5px] text-[#6E6E77]">
                No matching models
              </div>
            ) : (
              groupedModels.map(({ conn, models: groupModels }) => {
                const statusMeta = getConnectionStatusMeta(
                  conn.status,
                  conn.enabled,
                  conn.latencyMs,
                );
                const isConnected = statusMeta.effective === 'connected';

                return (
                  <div key={conn.id} className="flex flex-col gap-0.5">
                    {/* T3 Code provider section header */}
                    <div className="px-2 py-0.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          style={{
                            color: isConnected ? getModelAccentColor(conn.id) : '#52525B',
                          }}
                          className="inline-flex items-center shrink-0"
                        >
                          <ProviderGlyph providerId={conn.id} size={11} />
                        </span>
                        <span className="text-[11px] font-medium text-[#8E8E98] truncate">
                          {conn.name}
                        </span>
                      </div>

                      {isConnected ? (
                        <button
                          type="button"
                          onClick={() => openConnectForProvider(conn)}
                          className="font-mono text-[10px] text-[#52525B] hover:text-[#A1A1AA] tabular-nums cursor-pointer transition-colors shrink-0"
                        >
                          {statusMeta.label}
                        </button>
                      ) : statusMeta.effective === 'checking' ? (
                        <span className="font-mono text-[10px] text-[#E8B34B] shrink-0">
                          Checking...
                        </span>
                      ) : statusMeta.effective === 'error' ? (
                        <button
                          type="button"
                          onClick={() => onTestConnection(conn.id)}
                          className="font-mono text-[10px] text-[#F0736F] hover:underline cursor-pointer shrink-0"
                        >
                          Retry
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openConnectForProvider(conn)}
                          className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors shrink-0"
                        >
                          Connect
                        </button>
                      )}
                    </div>

                    {groupModels.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openConnectForProvider(conn)}
                        className="mx-1 px-2 py-1.5 rounded-[6px] hover:bg-[#1A1A20] text-left flex items-center justify-between gap-2 text-[11px] text-[#6E6E77] hover:text-[#A1A1AA] cursor-pointer transition-colors"
                      >
                        <span className="truncate">Add key &amp; configure {conn.name}</span>
                        <span className="font-mono text-[10px] text-[#52525B] shrink-0">
                          Configure
                        </span>
                      </button>
                    ) : (
                      groupModels.map((m) => {
                        const isSelected = selectedModel === m.name;
                        const flatIdx = flatVisibleModels.findIndex((item) => item.id === m.id);
                        const isKeyboardActive = flatIdx >= 0 && flatIdx === safeActiveIndex && query.trim().length > 0;
                        return (
                          <div
                            key={m.id}
                            className={`group/modelrow mx-0.5 px-2 py-1.5 rounded-[6px] flex items-center justify-between gap-2 transition-colors ${
                              isSelected
                                ? 'bg-[#1F1F26]'
                                : isKeyboardActive
                                  ? 'bg-[#1A1A20]'
                                  : 'hover:bg-[#18181E]'
                            } ${!isConnected ? 'opacity-70' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectModel(m.name);
                                onClose();
                              }}
                              className="flex-1 min-w-0 text-left flex flex-col gap-0.5 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-mono text-[12px] truncate ${
                                    isSelected ? 'font-medium' : ''
                                  }`}
                                  style={{ color: getModelAccentColor(m.providerId, m.name) }}
                                >
                                  {m.name}
                                </span>
                                <span className="font-mono text-[10px] text-[#52525B] shrink-0">
                                  {m.contextWindow}
                                </span>
                              </div>
                              <span className="text-[10.5px] text-[#6E6E77] truncate">
                                {m.description}
                              </span>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {m.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveCustomModel(m.id)}
                                  className="hidden group-hover/modelrow:inline text-[10px] text-[#6E6E77] hover:text-[#F09A9E] cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                              {isSelected && (
                                <SvgIcon name="check" size={12} className="text-[#F4F4F5]" />
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* T3 Code-style compact Reasoning + Custom model footer */}
          {addingModel ? (
            <form
              onSubmit={handleCreateCustomModel}
              className="p-2.5 border-t border-[#1A1A20] bg-[#0D0D10]/85 flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={newModelName}
                  onChange={(e) => setNewModelName(e.target.value)}
                  placeholder="Model ID (e.g. deepseek-r1:14b)"
                  aria-label="Custom model ID"
                  className="flex-1 min-w-0 h-7 px-2 rounded-[5px] border border-[#272730] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                />
                <input
                  type="text"
                  value={newModelContext}
                  onChange={(e) => setNewModelContext(e.target.value)}
                  placeholder="128K"
                  aria-label="Custom model context window"
                  className="w-14 h-7 px-1.5 rounded-[5px] border border-[#272730] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] text-center outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-1.5">
                <select
                  value={newModelProvider}
                  onChange={(e) => setNewModelProvider(e.target.value as ProviderId)}
                  aria-label="Custom model provider"
                  className="h-7 px-2 rounded-[5px] border border-[#272730] bg-[#09090B] text-[11px] text-[#E4E4E7] outline-none"
                >
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAddingModel(false)}
                    className="h-7 px-2 rounded-[5px] text-[11px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newModelName.trim()}
                    className="h-7 px-2.5 rounded-[5px] bg-[#E4E4E7] text-[#09090B] disabled:opacity-40 text-[11px] font-medium cursor-pointer disabled:cursor-default"
                  >
                    Add
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="px-2.5 py-1.5 border-t border-[#1A1A20] bg-[#0D0D10]/85 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] text-[#6E6E77]">Effort</span>
                <div className="flex items-center rounded-[5px] border border-[#1A1A20] bg-[#09090B] p-0.5">
                  {EFFORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeReasoningEffort(opt.id)}
                      className={`px-1.5 py-0.5 rounded-[4px] text-[10px] cursor-pointer transition-colors ${
                        reasoningEffort === opt.id
                          ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                          : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAddingModel(true)}
                  className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[10.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                >
                  + Custom
                </button>
                {onOpenSettingsConnections && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettingsConnections();
                    }}
                    className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[10.5px] text-[#6E6E77] hover:text-[#E4E4E7] cursor-pointer transition-colors"
                  >
                    Settings
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="max-h-64 overflow-y-auto divide-y divide-[#18181E]">
            {connections.map((conn) => {
              const isEditing = editingConnId === conn.id;
              const statusMeta = getConnectionStatusMeta(
                conn.status,
                conn.enabled,
                conn.latencyMs,
              );
              return (
                <div key={conn.id} className="px-3 py-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <ConnectionStatusIndicator
                        status={conn.status}
                        enabled={conn.enabled}
                        latencyMs={conn.latencyMs}
                        showLabel={false}
                        compact
                      />
                      <ProviderGlyph
                        providerId={conn.id}
                        size={12}
                        className={conn.enabled ? 'text-[#E4E4E7]' : 'text-[#52525B]'}
                      />
                      <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {conn.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTestConnection(conn.id)}
                        disabled={conn.status === 'checking'}
                        className="h-6 px-2 rounded-[5px] border border-[#22222A] bg-[#0D0D10] hover:bg-[#1A1A20] disabled:opacity-50 text-[10.5px] text-[#E4E4E7] cursor-pointer transition-colors"
                      >
                        {conn.status === 'checking' ? '...' : 'Test'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditingConnection(conn)}
                        className="h-6 px-2 rounded-[5px] hover:bg-[#1A1A20] text-[10.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                      >
                        {isEditing ? 'Close' : 'Key'}
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={conn.enabled}
                        aria-label={`Toggle ${conn.name} connection`}
                        onClick={() =>
                          onUpdateConnection(conn.id, {
                            enabled: !conn.enabled,
                            status: !conn.enabled ? 'connected' : 'disconnected',
                            latencyMs: !conn.enabled ? (conn.latencyMs ?? 45) : null,
                          })
                        }
                        className={`w-7 h-4 rounded-full p-0.5 cursor-pointer transition-colors ${
                          conn.enabled ? 'bg-[#E4E4E7]' : 'bg-[#272730]'
                        }`}
                      >
                        <span
                          className={`block w-3 h-3 rounded-full bg-[#09090B] transition-transform ${
                            conn.enabled ? 'translate-x-3' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="pl-6 flex items-center justify-between gap-2 min-w-0">
                    <span className="font-mono text-[10px] text-[#6E6E77] truncate">
                      {conn.protocol} · {conn.endpoint}
                      {conn.apiKeyHint ? ` · ${conn.apiKeyHint}` : ''}
                    </span>
                    <span
                      className={`font-mono text-[10px] tabular-nums shrink-0 ${
                        statusMeta.effective === 'error'
                          ? 'text-[#F09A9E]'
                          : statusMeta.effective === 'checking'
                            ? 'text-[#E8B34B]'
                            : statusMeta.effective === 'connected'
                              ? 'text-[#A1A1AA]'
                              : 'text-[#52525B]'
                      }`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  {isEditing && (
                    <div className="mt-1 p-2.5 rounded-[7px] border border-[#1A1A20] bg-[#09090B] flex flex-col gap-2">
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-[#6E6E77]">Endpoint URL</span>
                        <input
                          type="text"
                          value={endpointDraft}
                          onChange={(e) => setEndpointDraft(e.target.value)}
                          className="h-7 px-2 rounded-[5px] border border-[#22222A] bg-[#0D0D10] font-mono text-[10.5px] text-[#F4F4F5] outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#6E6E77]">API Key / Auth Token</span>
                          {keyDraft && (
                            <button
                              type="button"
                              onClick={() => setKeyDraft('')}
                              className="text-[10px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={keyDraft}
                          onChange={(e) => setKeyDraft(e.target.value)}
                          placeholder="Paste API key or leave blank for local"
                          className="h-7 px-2 rounded-[5px] border border-[#22222A] bg-[#0D0D10] font-mono text-[10.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                        />
                      </label>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingConnId(null)}
                          className="h-6 px-2 rounded-[4px] text-[10.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveConnection(conn.id)}
                          className="h-6 px-2.5 rounded-[4px] bg-[#E4E4E7] text-[#09090B] text-[10.5px] font-medium cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="px-3 py-2 border-t border-[#1A1A20] bg-[#0D0D10]/85 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px] text-[#6E6E77] tabular-nums">
              {connectedCount}/{connections.length} active
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={connections.length === 0 || connections.some((c) => c.status === 'checking')}
                onClick={() => {
                  const enabledList = connections.filter((c) => c.enabled);
                  const targets = enabledList.length > 0 ? enabledList : connections;
                  for (const c of targets) onTestConnection(c.id);
                }}
                className="px-2 py-0.5 rounded-[5px] border border-[#22222A] bg-[#131317] hover:bg-[#1A1A20] disabled:opacity-50 text-[10.5px] text-[#E4E4E7] cursor-pointer transition-colors"
              >
                {connections.some((c) => c.status === 'checking') ? 'Testing...' : 'Test all'}
              </button>
              {onOpenSettingsConnections && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettingsConnections();
                  }}
                  className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                >
                  Open Connections
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
