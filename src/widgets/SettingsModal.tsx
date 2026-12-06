import { FormEvent, KeyboardEvent, useState } from 'react';
import {
  AgentMode,
  AllowRule,
  ApprovalMode,
  MODEL_CATALOG,
  ModelConnection,
  ModelDescriptor,
  ProviderId,
  ReasoningEffort,
  RepoConfig,
  approvalModeLabel,
} from '../model/types';
import { SvgIcon } from '../components/SvgIcon';
import { ProviderGlyph } from '../components/ProviderGlyph';
import { ConnectionStatusIndicator } from '../components/ConnectionStatusIndicator';
import {
  SettingActionRow,
  SettingToggleRow,
  SettingsGroup,
} from './settingsPrimitives';

export type SettingsSection =
  | 'workspace'
  | 'connections'
  | 'appearance'
  | 'permissions'
  | 'advanced';

interface SettingsModalProps {
  initialSection?: SettingsSection;
  defaultModel: string;
  models?: ModelDescriptor[];
  connections?: ModelConnection[];
  reasoningEffort?: ReasoningEffort;
  agentMode: AgentMode;
  approvalMode: ApprovalMode;
  cwd: string;
  repos: RepoConfig[];
  activeRepo: string;
  allowRules: AllowRule[];
  sessionCount?: number;
  customFileCount?: number;
  sidebarWidth?: number;
  rightPanelWidth?: number;
  showTokenUsage: boolean;
  autoOpenDiffOnEdit: boolean;
  autoFocusTerminalOnRun: boolean;
  showTimestamps: boolean;
  autoExpandTools: boolean;
  autoStageAgentEdits: boolean;
  streamDensity: 'comfortable' | 'compact';
  onSelectDefaultModel: (model: string) => void;
  onChangeReasoningEffort?: (effort: ReasoningEffort) => void;
  onUpdateConnection?: (id: ProviderId, patch: Partial<ModelConnection>) => void;
  onTestConnection?: (id: ProviderId) => void;
  onAddCustomModel?: (model: ModelDescriptor) => void;
  onRemoveCustomModel?: (modelId: string) => void;
  onSelectAgentMode: (mode: AgentMode) => void;
  onSelectApproval: (mode: ApprovalMode) => void;
  onChangeCwd: (cwd: string) => void;
  onSelectActiveRepo: (repo: string) => void;
  onOpenCreateRepo: () => void;
  onAddRule: (toolName: string, pattern: string) => void;
  onRevokeRule: (ruleId: string) => void;
  onClearRules: () => void;
  onToggleShowTokenUsage: () => void;
  onToggleAutoOpenDiffOnEdit: () => void;
  onToggleAutoFocusTerminalOnRun: () => void;
  onToggleShowTimestamps: () => void;
  onToggleAutoExpandTools: () => void;
  onToggleAutoStageAgentEdits: () => void;
  onChangeStreamDensity: (density: 'comfortable' | 'compact') => void;
  onResetLayout: () => void;
  onOpenShortcuts: () => void;
  onExportSettings: () => void;
  onExportBackup: () => void;
  onResetSettings: () => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: 'workspace' | 'build' | 'panel-right' | 'plan' | 'terminal';
}> = [
  { id: 'workspace', label: 'Workspace', icon: 'workspace' },
  { id: 'connections', label: 'Connections', icon: 'build' },
  { id: 'appearance', label: 'Appearance', icon: 'panel-right' },
  { id: 'permissions', label: 'Permissions', icon: 'plan' },
  { id: 'advanced', label: 'Advanced', icon: 'terminal' },
];

const APPROVAL_MODES: Array<{ mode: ApprovalMode; detail: string }> = [
  {
    mode: 'supervised',
    detail: 'Ask before running bash commands or unmatched tools.',
  },
  {
    mode: 'auto-accept-edits',
    detail: 'Edit files automatically; confirm before running bash commands.',
  },
  {
    mode: 'full-access',
    detail: 'Run all tools and commands without prompting.',
  },
];

const RULE_TOOLS = ['bash', 'read_file', 'edit_file'] as const;

export function SettingsModal({
  initialSection = 'workspace',
  defaultModel,
  models = MODEL_CATALOG,
  connections = [],
  reasoningEffort = 'medium',
  agentMode,
  approvalMode,
  cwd,
  repos,
  activeRepo,
  allowRules,
  showTokenUsage,
  autoOpenDiffOnEdit,
  autoFocusTerminalOnRun,
  showTimestamps,
  autoExpandTools,
  autoStageAgentEdits,
  streamDensity,
  onSelectDefaultModel,
  onChangeReasoningEffort,
  onUpdateConnection,
  onTestConnection,
  onAddCustomModel,
  onRemoveCustomModel,
  onSelectAgentMode,
  onSelectApproval,
  onChangeCwd,
  onSelectActiveRepo,
  onOpenCreateRepo,
  onAddRule,
  onRevokeRule,
  onClearRules,
  onToggleShowTokenUsage,
  onToggleAutoOpenDiffOnEdit,
  onToggleAutoFocusTerminalOnRun,
  onToggleShowTimestamps,
  onToggleAutoExpandTools,
  onToggleAutoStageAgentEdits,
  onChangeStreamDensity,
  onResetLayout,
  onOpenShortcuts,
  onExportSettings,
  onExportBackup,
  onResetSettings,
  onResetWorkspace,
  onClose,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [editingCwd, setEditingCwd] = useState(false);
  const [cwdDraft, setCwdDraft] = useState(cwd);
  const [ruleTool, setRuleTool] = useState<(typeof RULE_TOOLS)[number]>('bash');
  const [rulePattern, setRulePattern] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [exportedSettings, setExportedSettings] = useState(false);
  const [exportedBackup, setExportedBackup] = useState(false);
  const [resetSettingsDone, setResetSettingsDone] = useState(false);
  const [editingConnId, setEditingConnId] = useState<ProviderId | null>(null);
  const [connEndpointDraft, setConnEndpointDraft] = useState('');
  const [connKeyDraft, setConnKeyDraft] = useState('');
  const [customModelId, setCustomModelId] = useState('');
  const [customModelProvider, setCustomModelProvider] = useState<ProviderId>('ollama');
  const [customModelCtx, setCustomModelCtx] = useState('128K');
  const [modelProviderFilter, setModelProviderFilter] = useState<'all' | ProviderId>('all');

  const commitCwd = () => {
    const trimmed = cwdDraft.trim();
    if (trimmed) {
      onChangeCwd(trimmed);
    } else {
      setCwdDraft(cwd);
    }
    setEditingCwd(false);
  };

  const handleRuleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = rulePattern.trim();
    if (!cleaned) return;
    onAddRule(ruleTool, cleaned);
    setRulePattern('');
  };

  const handleNavKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + delta + SECTIONS.length) % SECTIONS.length;
    const next = SECTIONS[nextIndex];
    if (next) {
      setSection(next.id);
    }
  };

  const triggerExportSettings = () => {
    onExportSettings();
    setExportedSettings(true);
    window.setTimeout(() => setExportedSettings(false), 1800);
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center px-3 sm:px-4 py-4 sm:py-6"
    >
      <div
        role="dialog"
        aria-label="Settings"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[780px] h-[590px] max-h-[88vh] rounded-[12px] border border-[#272730] bg-[#0D0D10] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-full h-11 shrink-0 px-4 border-b border-[#1A1A20] flex items-center justify-between gap-3">
          <h2 className="text-[13.5px] font-semibold text-[#F4F4F5] m-0">Settings</h2>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={triggerExportSettings}
              className="sm:hidden h-7 px-2 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] font-medium text-[#E4E4E7] whitespace-nowrap cursor-pointer transition-colors"
            >
              {exportedSettings ? 'Exported' : 'Export'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-7 h-7 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors shrink-0"
            >
              <SvgIcon name="close" size={13} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col sm:grid sm:grid-cols-[188px_minmax(0,1fr)]">
          {/* Mobile category tabs */}
          <nav
            aria-label="Settings categories mobile"
            className="sm:hidden shrink-0 px-3 py-2 border-b border-[#1A1A20] bg-[#09090B]/65 flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {SECTIONS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={`mob-${item.id}`}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`h-7 px-2.5 rounded-[6px] text-[11.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#18181E] text-[#F4F4F5] font-medium'
                      : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#131317]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Desktop sidebar */}
          <aside className="hidden sm:flex min-h-0 p-2.5 border-r border-[#1A1A20] bg-[#09090B]/65 flex-col justify-between gap-3">
            <nav aria-label="Settings categories" className="flex flex-col gap-0.5">
              {SECTIONS.map((item, idx) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setSection(item.id)}
                    onKeyDown={(e) => handleNavKeyDown(e, idx)}
                    className={`w-full h-8 px-2.5 rounded-[7px] flex items-center gap-2 text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#18181E] text-[#F4F4F5]'
                        : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#131317]'
                    }`}
                  >
                    <SvgIcon
                      name={item.icon}
                      size={13}
                      className={`shrink-0 ${active ? 'text-[#F4F4F5]' : 'text-[#6E6E77]'}`}
                    />
                    <span
                      className={`text-[12.5px] whitespace-nowrap ${
                        active ? 'font-medium text-[#F4F4F5]' : 'font-normal'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-[#1A1A20]">
              <button
                type="button"
                onClick={triggerExportSettings}
                className="w-full h-8 px-2.5 rounded-[7px] hover:bg-[#131317] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  aria-hidden="true"
                  className="text-[#6E6E77] shrink-0"
                >
                  <path
                    d="M6 1.75v5.5m0 0L3.75 5m2.25 2.25L8.25 5M2.25 9.75h7.5"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{exportedSettings ? 'Settings exported' : 'Export Settings'}</span>
              </button>
            </div>
          </aside>

          {/* Content pane */}
          <div className="min-w-0 flex-1 overflow-y-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
            {section === 'workspace' && (
              <>
                <h3 className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">Workspace</h3>

                <SettingsGroup title="Session Defaults">
                  <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-[160px] flex-1 flex flex-col gap-0.5">
                      <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                        Working directory
                      </span>
                      {editingCwd ? (
                        <input
                          autoFocus
                          value={cwdDraft}
                          aria-label="Workspace root directory"
                          onChange={(e) => setCwdDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCwd();
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setCwdDraft(cwd);
                              setEditingCwd(false);
                            }
                          }}
                          className="h-7 px-2 rounded-[5px] border border-[#272730] bg-[#131317] font-mono text-[11.5px] text-[#F4F4F5] outline-none"
                        />
                      ) : (
                        <span className="font-mono text-[11.5px] text-[#6E6E77] truncate">
                          {cwd}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {editingCwd && (
                        <button
                          type="button"
                          onClick={() => {
                            setCwdDraft(cwd);
                            setEditingCwd(false);
                          }}
                          className="h-7 px-2.5 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer text-[11.5px] text-[#8E8E98] hover:text-[#E4E4E7]"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (editingCwd) {
                            commitCwd();
                          } else {
                            setCwdDraft(cwd);
                            setEditingCwd(true);
                          }
                        }}
                        className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] cursor-pointer text-[11.5px] font-medium text-[#E4E4E7]"
                      >
                        {editingCwd ? 'Save' : 'Edit'}
                      </button>
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-[160px] flex-1 flex flex-col gap-0.5">
                      <span className="text-[12.5px] font-medium text-[#F4F4F5]">Default model</span>
                      <span className="text-[11.5px] text-[#6E6E77]">
                        Model selected when starting a new session.
                      </span>
                    </div>
                    <select
                      aria-label="Default model"
                      value={defaultModel}
                      onChange={(e) => onSelectDefaultModel(e.target.value)}
                      className="h-7.5 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] font-mono text-[11.5px] text-[#F4F4F5] outline-none cursor-pointer shrink-0 max-w-full"
                    >
                      {models.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-[160px] flex-1 flex flex-col gap-0.5">
                      <span className="text-[12.5px] font-medium text-[#F4F4F5]">Default mode</span>
                      <span className="text-[11.5px] text-[#6E6E77]">
                        Build applies edits; Plan proposes changes without writing files.
                      </span>
                    </div>
                    <div className="flex items-center rounded-[6px] border border-[#1A1A20] bg-[#131317] p-0.5 shrink-0">
                      {(['build', 'plan'] as AgentMode[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onSelectAgentMode(opt)}
                          className={`h-6.5 px-2.5 rounded-[4px] text-[11.5px] capitalize cursor-pointer transition-colors ${
                            agentMode === opt
                              ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                              : 'text-[#8E8E98] hover:text-[#E4E4E7]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </SettingsGroup>

                <SettingsGroup
                  title="Repositories"
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreateRepo();
                      }}
                      className="text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                    >
                      + Add repository
                    </button>
                  }
                >
                  {repos.map((repo) => {
                    const isActive = repo.name === activeRepo;
                    return (
                      <div
                        key={repo.name}
                        className="px-3.5 py-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"
                      >
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <span className="text-[12.5px] font-medium text-[#E4E4E7] truncate">
                            {repo.name}
                          </span>
                          <span className="font-mono text-[11px] text-[#6E6E77] truncate">
                            {repo.cwd} · {repo.defaultBranch}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isActive}
                          onClick={() => onSelectActiveRepo(repo.name)}
                          className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium transition-colors shrink-0 whitespace-nowrap ${
                            isActive
                              ? 'bg-[#18181E] text-[#E4E4E7] cursor-default'
                              : 'bg-[#131317] hover:bg-[#1A1A20] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer'
                          }`}
                        >
                          {isActive ? 'Default' : 'Set default'}
                        </button>
                      </div>
                    );
                  })}
                </SettingsGroup>

                <SettingsGroup title="Inspector Automation">
                  <SettingToggleRow
                    title="Auto-open Diff on edit"
                    description="Switch to the Diff tab when a turn modifies workspace files."
                    checked={autoOpenDiffOnEdit}
                    onToggle={onToggleAutoOpenDiffOnEdit}
                  />
                  <SettingToggleRow
                    title="Focus Terminal on /run"
                    description="Switch to the Terminal tab when executing a /run command."
                    checked={autoFocusTerminalOnRun}
                    onToggle={onToggleAutoFocusTerminalOnRun}
                  />
                </SettingsGroup>
              </>
            )}

            {section === 'connections' && (
              <>
                <h3 className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">Connections</h3>

                <SettingsGroup
                  title="Providers"
                  action={
                    <button
                      type="button"
                      disabled={
                        connections.length === 0 || connections.some((c) => c.status === 'checking')
                      }
                      onClick={() => {
                        const enabledList = connections.filter((c) => c.enabled);
                        const targets = enabledList.length > 0 ? enabledList : connections;
                        for (const c of targets) {
                          onTestConnection?.(c.id);
                        }
                      }}
                      className="text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-50 cursor-pointer disabled:cursor-default transition-colors"
                    >
                      {connections.some((c) => c.status === 'checking') ? 'Testing...' : 'Test all'}
                    </button>
                  }
                >
                  {connections.map((conn) => {
                    const isEditing = editingConnId === conn.id;
                    const isChecking = conn.status === 'checking';
                    const detailLine = conn.apiKeyHint
                      ? conn.apiKeyHint
                      : conn.id === 'ollama'
                        ? conn.endpoint
                        : 'No API key';
                    return (
                      <div key={conn.id} className="px-3.5 py-2.5 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                          <div className="min-w-[190px] flex-1 flex items-center gap-2.5">
                            <ConnectionStatusIndicator
                              status={conn.status}
                              enabled={conn.enabled}
                              latencyMs={conn.latencyMs}
                              showLabel={false}
                            />
                            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <ProviderGlyph
                                  providerId={conn.id}
                                  size={12}
                                  className={`shrink-0 ${
                                    conn.enabled ? 'text-[#A1A1AA]' : 'text-[#52525B]'
                                  }`}
                                />
                                <span className="text-[12.5px] font-medium text-[#F4F4F5] shrink-0 whitespace-nowrap">
                                  {conn.name}
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-[#6E6E77] truncate">
                                {detailLine}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-auto">
                            <span
                              className={`text-[11px] ${
                                !conn.enabled
                                  ? 'text-[#52525B]'
                                  : conn.status === 'connected'
                                    ? 'text-[#8E8E98]'
                                    : conn.status === 'checking'
                                      ? 'text-[#E8B34B]'
                                      : conn.status === 'error'
                                        ? 'text-[#F09A9E]'
                                        : 'text-[#6E6E77]'
                              }`}
                            >
                              {!conn.enabled
                                ? 'Disabled'
                                : conn.status === 'connected'
                                  ? 'Connected'
                                  : conn.status === 'checking'
                                    ? 'Checking...'
                                    : conn.status === 'error'
                                      ? 'Error'
                                      : 'Offline'}
                            </span>
                            <button
                              type="button"
                              disabled={isChecking}
                              onClick={() => onTestConnection?.(conn.id)}
                              className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] disabled:opacity-60 text-[11.5px] text-[#E4E4E7] cursor-pointer disabled:cursor-default transition-colors"
                            >
                              {isChecking ? 'Testing...' : 'Test'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingConnId(null);
                                } else {
                                  setEditingConnId(conn.id);
                                  setConnEndpointDraft(conn.endpoint);
                                  setConnKeyDraft(conn.apiKeyHint);
                                }
                              }}
                              className="h-7 px-2.5 rounded-[6px] hover:bg-[#1A1A20] text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                            >
                              {isEditing ? 'Close' : 'API Key'}
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={conn.enabled}
                              aria-label={`Enable ${conn.name}`}
                              onClick={() =>
                                onUpdateConnection?.(conn.id, {
                                  enabled: !conn.enabled,
                                  status: !conn.enabled ? 'connected' : 'disconnected',
                                  latencyMs: !conn.enabled ? (conn.latencyMs ?? 48) : null,
                                })
                              }
                              className={`w-8 h-4.5 rounded-full p-0.5 cursor-pointer transition-colors ${
                                conn.enabled ? 'bg-[#E4E4E7]' : 'bg-[#272730]'
                              }`}
                            >
                              <span
                                className={`block w-3.5 h-3.5 rounded-full bg-[#09090B] transition-transform ${
                                  conn.enabled ? 'translate-x-3.5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="p-2.5 rounded-[7px] border border-[#1A1A20] bg-[#0D0D10] grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[10.5px] text-[#6E6E77]">Endpoint URL</span>
                              <input
                                type="text"
                                value={connEndpointDraft}
                                onChange={(e) => setConnEndpointDraft(e.target.value)}
                                className="h-7 px-2 rounded-[5px] border border-[#272730] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] outline-none"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] text-[#6E6E77]">API Key / Token</span>
                                {connKeyDraft && (
                                  <button
                                    type="button"
                                    onClick={() => setConnKeyDraft('')}
                                    className="text-[10.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                              <input
                                type="text"
                                value={connKeyDraft}
                                onChange={(e) => setConnKeyDraft(e.target.value)}
                                placeholder="Enter API key or leave blank for local"
                                className="h-7 px-2 rounded-[5px] border border-[#272730] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                              />
                            </label>
                            <div className="sm:col-span-2 flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingConnId(null)}
                                className="h-7 px-2.5 rounded-[5px] text-[11.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateConnection?.(conn.id, {
                                    ...(connEndpointDraft.trim()
                                      ? { endpoint: connEndpointDraft.trim() }
                                      : {}),
                                    apiKeyHint: connKeyDraft.trim(),
                                    enabled: true,
                                  });
                                  setEditingConnId(null);
                                }}
                                className="h-7 px-3 rounded-[5px] bg-[#E4E4E7] text-[#09090B] text-[11.5px] font-medium cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </SettingsGroup>

                <SettingsGroup
                  title="Models"
                  action={
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#6E6E77]">Reasoning</span>
                      <div className="flex items-center rounded-[5px] border border-[#1A1A20] bg-[#09090B] p-0.5">
                        {(['low', 'medium', 'high'] as ReasoningEffort[]).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => onChangeReasoningEffort?.(level)}
                            className={`h-5.5 px-2 rounded-[4px] text-[10.5px] capitalize cursor-pointer transition-colors ${
                              reasoningEffort === level
                                ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  }
                >
                  {connections.length > 0 && (
                    <div className="px-3 py-2 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setModelProviderFilter('all')}
                        className={`h-6 px-2 rounded-[5px] text-[11px] cursor-pointer transition-colors ${
                          modelProviderFilter === 'all'
                            ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                            : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#131317]'
                        }`}
                      >
                        All
                      </button>
                      {connections.map((c) => {
                        const active = modelProviderFilter === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setModelProviderFilter(c.id)}
                            className={`h-6 px-2 rounded-[5px] text-[11px] cursor-pointer transition-colors flex items-center gap-1.5 ${
                              active
                                ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                                : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#131317]'
                            }`}
                          >
                            <ProviderGlyph providerId={c.id} size={10} />
                            <span>{c.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {models
                    .filter(
                      (m) =>
                        modelProviderFilter === 'all' || m.providerId === modelProviderFilter,
                    )
                    .map((m) => {
                      const conn = connections.find((c) => c.id === m.providerId);
                      const isDefault = defaultModel === m.name;
                      const connEnabled = conn ? conn.enabled : true;
                      const connStatus = conn ? conn.status : 'disconnected';
                      return (
                        <div
                          key={m.id}
                          className="px-3.5 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
                        >
                          <div className="min-w-[160px] flex-1 flex items-center gap-2.5">
                            <ConnectionStatusIndicator
                              status={connStatus}
                              enabled={connEnabled}
                              latencyMs={conn?.latencyMs}
                              showLabel={false}
                            />
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono text-[12px] font-medium text-[#F4F4F5] truncate">
                                {m.name}
                              </span>
                              <span className="font-mono text-[10.5px] text-[#6E6E77] shrink-0">
                                {conn?.name ?? m.providerId} · {m.contextWindow}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-auto">
                            {m.isCustom && (
                              <button
                                type="button"
                                onClick={() => onRemoveCustomModel?.(m.id)}
                                className="text-[11px] text-[#F0736F] hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isDefault}
                              onClick={() => onSelectDefaultModel(m.name)}
                              className={`h-6.5 px-2.5 rounded-[5px] text-[11px] font-medium transition-colors whitespace-nowrap ${
                                isDefault
                                  ? 'bg-[#18181E] text-[#E4E4E7] cursor-default'
                                  : 'bg-[#131317] hover:bg-[#1A1A20] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer'
                              }`}
                            >
                              {isDefault ? 'Default' : 'Set default'}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = customModelId.trim();
                      if (!trimmed || !onAddCustomModel) return;
                      onAddCustomModel({
                        id: trimmed,
                        name: trimmed,
                        providerId: customModelProvider,
                        contextWindow: customModelCtx.trim() || '128K',
                        capabilities: [customModelProvider === 'ollama' ? 'Local' : 'Custom', 'Tools'],
                        description: `Custom model on ${customModelProvider}`,
                        reasoningSupport: true,
                        isCustom: true,
                      });
                      setCustomModelId('');
                    }}
                    className="px-3.5 py-2.5 flex flex-wrap sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2"
                  >
                    <input
                      type="text"
                      value={customModelId}
                      onChange={(e) => setCustomModelId(e.target.value)}
                      placeholder="Add model ID (e.g. deepseek-r1:14b)"
                      aria-label="Register custom model ID"
                      className="flex-1 min-w-[170px] h-7.5 px-2.5 rounded-[6px] border border-[#1A1A20] focus:border-[#52525B] bg-[#0D0D10] font-mono text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                    />
                    <select
                      value={customModelProvider}
                      onChange={(e) => setCustomModelProvider(e.target.value as ProviderId)}
                      aria-label="Custom model provider"
                      className="h-7.5 px-2 rounded-[6px] border border-[#1A1A20] bg-[#0D0D10] text-[11.5px] text-[#E4E4E7] outline-none"
                    >
                      {connections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={customModelCtx}
                      onChange={(e) => setCustomModelCtx(e.target.value)}
                      aria-label="Context window"
                      className="w-16 h-7.5 px-2 rounded-[6px] border border-[#1A1A20] bg-[#0D0D10] font-mono text-[11.5px] text-[#F4F4F5] text-center outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!customModelId.trim()}
                      className="h-7.5 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] font-medium text-[#F4F4F5] cursor-pointer disabled:cursor-default whitespace-nowrap"
                    >
                      Add
                    </button>
                  </form>
                </SettingsGroup>
              </>
            )}

            {section === 'appearance' && (
              <>
                <h3 className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">Appearance</h3>

                <SettingsGroup title="Conversation Stream">
                  <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-[160px] flex-1 flex flex-col gap-0.5">
                      <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                        Message density
                      </span>
                      <span className="text-[11.5px] text-[#6E6E77]">
                        Adjust spacing between turns and tool call blocks.
                      </span>
                    </div>
                    <div className="flex items-center rounded-[6px] border border-[#1A1A20] bg-[#131317] p-0.5 shrink-0">
                      {(['comfortable', 'compact'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onChangeStreamDensity(opt)}
                          className={`h-6.5 px-2.5 rounded-[4px] text-[11.5px] capitalize cursor-pointer transition-colors ${
                            streamDensity === opt
                              ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                              : 'text-[#8E8E98] hover:text-[#E4E4E7]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <SettingToggleRow
                    title="Token usage in header"
                    description="Show the context window ring and token count above the stream."
                    checked={showTokenUsage}
                    onToggle={onToggleShowTokenUsage}
                  />
                  <SettingToggleRow
                    title="Message timestamps"
                    description="Show send and completion timestamps beside messages."
                    checked={showTimestamps}
                    onToggle={onToggleShowTimestamps}
                  />
                </SettingsGroup>

                <SettingsGroup title="Layout">
                  <SettingActionRow
                    title="Pane widths"
                    description="Restore default sidebar and inspector panel sizes."
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          onResetLayout();
                          onClose();
                        }}
                        className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#E4E4E7] cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Reset layout
                      </button>
                    }
                  />
                  <SettingActionRow
                    title="Keyboard shortcuts"
                    description="Inspect keybindings for navigation, panes, and composer."
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShortcuts();
                        }}
                        className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#E4E4E7] cursor-pointer transition-colors whitespace-nowrap"
                      >
                        View shortcuts
                      </button>
                    }
                  />
                </SettingsGroup>
              </>
            )}

            {section === 'permissions' && (
              <>
                <h3 className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">Permissions</h3>

                <SettingsGroup title="Approval Policy">
                  {APPROVAL_MODES.map(({ mode, detail }) => {
                    const active = approvalMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSelectApproval(mode)}
                        className={`w-full px-3.5 py-2.5 text-left cursor-pointer grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 transition-colors ${
                          active ? 'bg-[#18181E]/70' : 'hover:bg-[#131317]'
                        }`}
                      >
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                            {approvalModeLabel(mode)}
                          </span>
                          <span className="text-[11.5px] text-[#6E6E77] leading-snug">
                            {detail}
                          </span>
                        </div>
                        {active && (
                          <SvgIcon name="check" size={12} className="text-[#E4E4E7] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </SettingsGroup>

                <SettingsGroup
                  title="Allow Rules"
                  action={
                    allowRules.length > 1 ? (
                      <button
                        type="button"
                        onClick={onClearRules}
                        className="text-[11.5px] text-[#F0736F] hover:text-[#F09A9E] hover:underline cursor-pointer transition-colors"
                      >
                        Clear all
                      </button>
                    ) : undefined
                  }
                >
                  <form
                    onSubmit={handleRuleSubmit}
                    className="px-3.5 py-2.5 flex flex-wrap sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2"
                  >
                    <div className="flex items-center rounded-[6px] border border-[#1A1A20] bg-[#0D0D10] p-0.5 shrink-0">
                      {RULE_TOOLS.map((tool) => (
                        <button
                          key={tool}
                          type="button"
                          onClick={() => setRuleTool(tool)}
                          className={`h-6.5 px-2 rounded-[4px] font-mono text-[11px] cursor-pointer transition-colors ${
                            ruleTool === tool
                              ? 'bg-[#1A1A20] text-[#F4F4F5]'
                              : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                          }`}
                        >
                          {tool}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={rulePattern}
                      onChange={(e) => setRulePattern(e.target.value)}
                      placeholder="Pattern (e.g. cargo test or src/**)"
                      aria-label="Allow rule pattern"
                      className="flex-1 min-w-[160px] h-7.5 px-2.5 rounded-[6px] border border-[#1A1A20] focus:border-[#52525B] bg-[#0D0D10] font-mono text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!rulePattern.trim()}
                      className="h-7.5 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] font-medium text-[#F4F4F5] cursor-pointer disabled:cursor-default transition-colors shrink-0 whitespace-nowrap"
                    >
                      Add
                    </button>
                  </form>

                  {allowRules.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-[11.5px] text-[#6E6E77]">
                      No allow rules configured.
                    </div>
                  ) : (
                    allowRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="px-3.5 py-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[11px] text-[#8E8E98] shrink-0">
                            {rule.toolName}
                          </span>
                          <span className="font-mono text-[11.5px] text-[#E4E4E7] truncate">
                            {rule.pattern}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRevokeRule(rule.id)}
                          className="px-2 py-1 rounded-[5px] hover:bg-[#251214] text-[11px] text-[#F0736F] cursor-pointer transition-colors"
                        >
                          Revoke
                        </button>
                      </div>
                    ))
                  )}
                </SettingsGroup>
              </>
            )}

            {section === 'advanced' && (
              <>
                <h3 className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">Advanced</h3>

                <SettingsGroup title="Execution">
                  <SettingToggleRow
                    title="Expand tool calls"
                    description="Open newly executed read, edit, and bash blocks automatically."
                    checked={autoExpandTools}
                    onToggle={onToggleAutoExpandTools}
                  />
                  <SettingToggleRow
                    title="Auto-stage agent edits"
                    description="Stage generated diff hunks automatically after agent edits."
                    checked={autoStageAgentEdits}
                    onToggle={onToggleAutoStageAgentEdits}
                  />
                </SettingsGroup>

                <SettingsGroup title="Configuration & Data">
                  <SettingActionRow
                    title="Export Settings"
                    description="Download your configuration values as JSON without session history."
                    actions={
                      <button
                        type="button"
                        onClick={triggerExportSettings}
                        className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#F4F4F5] cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                      >
                        {exportedSettings ? 'Settings exported' : 'Export Settings'}
                      </button>
                    }
                  />
                  <SettingActionRow
                    title="Export workspace backup"
                    description="Download all sessions, custom files, repositories, and settings as JSON."
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          onExportBackup();
                          setExportedBackup(true);
                          window.setTimeout(() => setExportedBackup(false), 1800);
                        }}
                        className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#E4E4E7] cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                      >
                        {exportedBackup ? 'Backup exported' : 'Export JSON'}
                      </button>
                    }
                  />
                  <SettingActionRow
                    title="Reset configuration"
                    description="Restore default preferences, model, and allow rules without clearing sessions."
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCwd(false);
                          onResetSettings();
                          setResetSettingsDone(true);
                          window.setTimeout(() => setResetSettingsDone(false), 1800);
                        }}
                        className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#F4F4F5] cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                      >
                        {resetSettingsDone ? 'Defaults restored' : 'Reset to Defaults'}
                      </button>
                    }
                  />
                  <SettingActionRow
                    title="Erase local workspace"
                    description="Delete all saved sessions, custom files, repositories, and local preferences."
                    actions={
                      confirmReset ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="h-7.5 px-2.5 rounded-[6px] hover:bg-[#1A1A20] text-[11.5px] text-[#A1A1AA] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmReset(false);
                              onResetWorkspace();
                            }}
                            className="h-7.5 px-3 rounded-[6px] bg-[#251214] border border-[#F0736F]/40 hover:bg-[#33181b] text-[11.5px] font-medium text-[#F09A9E] cursor-pointer whitespace-nowrap"
                          >
                            Confirm erase
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="h-7.5 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#251214] hover:border-[#F0736F]/40 text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#F09A9E] cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                        >
                          Erase data
                        </button>
                      )
                    }
                  />
                </SettingsGroup>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
