import { useEffect, useRef, useState } from 'react';
import {
  AgentMode,
  ApprovalMode,
  BackendStatus,
  ComposerSuggestion,
  MODEL_CATALOG,
  ModelConnection,
  ModelDescriptor,
  PendingPermission,
  PermissionDecision,
  ProviderId,
  ReasoningEffort,
  approvalModeLabel,
} from '../model/types';
import { getWorkspaceFiles } from '../model/sampleData';
import { getModelAccentColor } from '../model/workbenchLogic';
import { IconName, SvgIcon } from '../components/SvgIcon';
import { ProviderGlyph } from '../components/ProviderGlyph';
import { ModelsPanel } from './ModelsPanel';
import { PermissionCard } from './PermissionCard';

interface ComposerProps {
  text: string;
  onTextChange: (value: string) => void;
  chips: string[];
  repo?: string;
  customFiles?: Record<string, Record<string, string>>;
  mode: AgentMode;
  model: string;
  approvalMode: ApprovalMode;
  backendStatus: BackendStatus;
  pendingPermission: PendingPermission | null;
  isStreaming: boolean;
  suggestions: ComposerSuggestion[];
  selectedSuggestion: number;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onSend: () => void;
  onStop: () => void;
  onToggleChip: (file: string) => void;
  onRemoveChip: (chip: string) => void;
  onClearChips?: () => void;
  onInspectFile: (file: string) => void;
  onSetMode: (mode: AgentMode) => void;
  onSelectModel: (model: string) => void;
  onSelectApproval: (mode: ApprovalMode) => void;
  onPermissionDecide: (id: string, decision: PermissionDecision) => void;
  onRetryBackend: () => void;
  onApplySuggestion: (index: number) => void;
  onNavigateSuggestion: (delta: number) => void;
  models?: ModelDescriptor[];
  connections?: ModelConnection[];
  reasoningEffort?: ReasoningEffort;
  onChangeReasoningEffort?: (effort: ReasoningEffort) => void;
  onUpdateConnection?: (id: ProviderId, patch: Partial<ModelConnection>) => void;
  onTestConnection?: (id: ProviderId) => void;
  onAddCustomModel?: (model: ModelDescriptor) => void;
  onRemoveCustomModel?: (modelId: string) => void;
  onOpenModelSettings?: () => void;
}

const APPROVAL_OPTIONS: Array<{ mode: ApprovalMode; detail: string; icon: IconName }> = [
  { mode: 'supervised', detail: 'Confirm bash commands', icon: 'shield-supervised' },
  { mode: 'auto-accept-edits', detail: 'Auto-edit files, confirm bash', icon: 'shield-edits' },
  { mode: 'full-access', detail: 'Unrestricted execution', icon: 'shield-full' },
];

function getApprovalIconMeta(mode: ApprovalMode): { icon: IconName; color: string } {
  switch (mode) {
    case 'supervised':
      return { icon: 'shield-supervised', color: '#A1A1AA' };
    case 'auto-accept-edits':
      return { icon: 'shield-edits', color: '#E8B34B' };
    case 'full-access':
      return { icon: 'shield-full', color: '#5FD08A' };
  }
}

export function Composer({
  text,
  onTextChange,
  chips,
  repo = 'alkaloid',
  customFiles,
  mode,
  model,
  approvalMode,
  backendStatus,
  pendingPermission,
  isStreaming,
  suggestions,
  selectedSuggestion,
  textareaRef,
  onSend,
  onStop,
  onToggleChip,
  onRemoveChip,
  onClearChips,
  onInspectFile,
  onSetMode,
  onSelectModel,
  onSelectApproval,
  onPermissionDecide,
  onRetryBackend,
  onApplySuggestion,
  onNavigateSuggestion,
  models = MODEL_CATALOG,
  connections = [],
  reasoningEffort = 'medium',
  onChangeReasoningEffort,
  onUpdateConnection,
  onTestConnection,
  onAddCustomModel,
  onRemoveCustomModel,
  onOpenModelSettings,
}: ComposerProps) {
  const [focused, setFocused] = useState(false);
  const [openMenu, setOpenMenu] = useState<'attach' | 'mode' | 'model' | 'approval' | null>(null);
  const [fileFilter, setFileFilter] = useState('');
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!text) {
      el.style.height = '22px';
      return;
    }
    el.style.height = '22px';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text, textareaRef]);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  const canSend = text.trim().length > 0 || chips.length > 0;
  const filteredFiles = getWorkspaceFiles(repo, customFiles).filter((f) =>
    f.toLowerCase().includes(fileFilter.trim().toLowerCase()),
  );

  return (
    <div className="w-full shrink-0 px-3 sm:px-6 pb-3 sm:pb-4 pt-1 flex flex-col items-center gap-2">
      {backendStatus.status === 'disconnected' && (
        <div className="w-full max-w-[740px] px-3 py-2 rounded-[8px] border border-[#F0736F] bg-[#251214] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F0736F] shrink-0" />
            <span className="text-[11.5px] text-[#F09A9E] truncate">
              Backend disconnected: {backendStatus.reason}
            </span>
          </div>
          <button
            type="button"
            onClick={onRetryBackend}
            className="px-2 py-1 rounded-[6px] border border-[#F0736F] bg-[#131317] hover:bg-[#1A1A20] cursor-pointer text-[11.5px] font-medium text-[#F4F4F5]"
          >
            Retry
          </button>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="w-full max-w-[740px] rounded-[10px] border border-[#272730] bg-[#131317] py-1 flex flex-col shadow-2xl">
          {suggestions.map((item, idx) => {
            const selected = idx === selectedSuggestion;
            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() => onApplySuggestion(idx)}
                className={`w-full h-[30px] px-3 flex items-center justify-between gap-3 cursor-pointer text-left transition-colors ${
                  selected ? 'bg-[#1A1A20]' : 'hover:bg-[#16161C]'
                }`}
              >
                <span className="font-mono text-[11.5px] text-[#F4F4F5] truncate">
                  {item.label}
                </span>
                <span className="text-[11.5px] text-[#6E6E77] truncate">{item.detail}</span>
              </button>
            );
          })}
        </div>
      )}

      <div
        ref={menuContainerRef}
        className="relative w-full min-w-0 max-w-[740px] rounded-[12px] border bg-[#131317] flex flex-col transition-colors"
        style={{ borderColor: focused ? '#272730' : '#1A1A20' }}
      >
        {pendingPermission && (
          <PermissionCard
            permission={pendingPermission}
            onDecide={onPermissionDecide}
            docked
          />
        )}

        {chips.length > 0 && (
          <div className="w-full px-3.5 pt-2.5 flex flex-wrap items-center gap-1.5">
            {chips.map((chip) => (
              <div
                key={chip}
                className="inline-flex items-center rounded-[6px] bg-[#1A1A20] border border-[#272730] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onInspectFile(chip)}
                  title={`Inspect ${chip}`}
                  className="pl-2 pr-1.5 py-0.5 hover:bg-[#22222A] cursor-pointer font-mono text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
                >
                  @{chip}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveChip(chip)}
                  title="Remove attachment"
                  aria-label={`Remove ${chip}`}
                  className="pr-1.5 pl-0.5 py-0.5 hover:bg-[#22222A] cursor-pointer text-[11px] text-[#6E6E77] hover:text-[#F0736F] transition-colors"
                >
                  ×
                </button>
              </div>
            ))}
            {chips.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  if (onClearChips) {
                    onClearChips();
                  } else {
                    for (const c of chips) onRemoveChip(c);
                  }
                }}
                className="px-1.5 py-0.5 rounded-[5px] hover:bg-[#1A1A20] text-[10.5px] text-[#6E6E77] hover:text-[#A1A1AA] cursor-pointer transition-colors"
              >
                Clear all
              </button>
            )}
          </div>
        )}

        <div className="w-full px-3.5 pt-3 pb-1">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (suggestions.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onNavigateSuggestion(1);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onNavigateSuggestion(-1);
                  return;
                }
                if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                  e.preventDefault();
                  onApplySuggestion(selectedSuggestion);
                  return;
                }
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (!isStreaming && canSend) {
                  onSend();
                }
              }
            }}
            placeholder="Ask anything, @ files, / commands"
            style={{ height: '22px' }}
            className="w-full block bg-transparent resize-none outline-none text-[13.5px] leading-[22px] text-[#F4F4F5] placeholder:text-[#6E6E77] overflow-y-auto"
          />
        </div>

        <div className="w-full px-2.5 py-2 flex items-center justify-between gap-1.5 min-w-0">
          {/* Left: interactive file attach popover + mode + approval */}
          <div className="flex items-center gap-0.5 sm:gap-1 relative shrink-0">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFileFilter('');
                  setOpenMenu(openMenu === 'attach' ? null : 'attach');
                }}
                title="Attach workspace file"
                className={`w-[26px] h-[26px] rounded-[6px] hover:bg-[#1C1C22] cursor-pointer flex items-center justify-center transition-colors ${
                  openMenu === 'attach' ? 'bg-[#1C1C22] text-[#F4F4F5]' : 'text-[#6E6E77] hover:text-[#E4E4E7]'
                }`}
              >
                <SvgIcon name="attach" size={14} />
              </button>

              {openMenu === 'attach' && (
                <div className="absolute bottom-full left-0 mb-1.5 w-72 rounded-[10px] border border-[#272730] bg-[#16161B] py-1.5 shadow-2xl z-20 flex flex-col">
                  <div className="px-2.5 pb-1.5 border-b border-[#22222A]">
                    <input
                      autoFocus
                      value={fileFilter}
                      onChange={(e) => setFileFilter(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setOpenMenu(null);
                      }}
                      placeholder="Filter workspace files..."
                      className="w-full bg-[#0E0E12] border border-[#23232A] rounded-[6px] px-2 py-1 font-mono text-[11px] text-[#F4F4F5] placeholder:text-[#6E6E77] outline-none"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto py-1">
                    {filteredFiles.length === 0 ? (
                      <div className="px-3 py-2 text-[11.5px] text-[#6E6E77]">
                        No matching files
                      </div>
                    ) : (
                      filteredFiles.map((file) => {
                        const attached = chips.includes(file);
                        return (
                          <button
                            key={file}
                            type="button"
                            onClick={() => onToggleChip(file)}
                            className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                              attached ? 'bg-[#1F1F26]' : 'hover:bg-[#1F1F26]/70'
                            }`}
                          >
                            <span
                              className="font-mono text-[11px] truncate"
                              style={{ color: attached ? '#F4F4F5' : '#A1A1AA' }}
                            >
                              {file}
                            </span>
                            {attached && (
                              <span className="text-[10.5px] text-[#8E8E98] shrink-0">Added</span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'mode' ? null : 'mode')}
                className="h-[26px] px-1.5 sm:px-2 rounded-[6px] hover:bg-[#1C1C22] cursor-pointer flex items-center gap-1 text-[12px] transition-colors whitespace-nowrap"
                style={{ color: mode === 'plan' ? '#E8B34B' : '#A1A1AA' }}
              >
                <span>{mode === 'plan' ? 'Plan' : 'Build'}</span>
                <SvgIcon name="chevron-down" size={11} className="text-[#6E6E77]" />
              </button>
              {openMenu === 'mode' && (
                <div className="absolute bottom-full left-0 mb-1.5 w-32 rounded-[10px] border border-[#272730] bg-[#16161B] py-1 shadow-2xl z-20">
                  {(['plan', 'build'] as AgentMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onSetMode(m);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-3 py-1.5 flex items-center justify-between text-left text-[12px] cursor-pointer transition-colors ${
                        mode === m
                          ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                          : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#1F1F26]/60'
                      }`}
                    >
                      <span>{m === 'plan' ? 'Plan' : 'Build'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative shrink-0">
              {(() => {
                const approvalMeta = getApprovalIconMeta(approvalMode);
                return (
                  <button
                    type="button"
                    onClick={() => setOpenMenu(openMenu === 'approval' ? null : 'approval')}
                    title={`${approvalModeLabel(approvalMode)} — ${
                      APPROVAL_OPTIONS.find((o) => o.mode === approvalMode)?.detail ?? ''
                    }`}
                    aria-label={`Approval mode: ${approvalModeLabel(approvalMode)}`}
                    className={`h-[26px] px-1.5 rounded-[6px] hover:bg-[#1C1C22] cursor-pointer flex items-center gap-1 transition-colors ${
                      openMenu === 'approval' ? 'bg-[#1C1C22]' : ''
                    }`}
                  >
                    <span style={{ color: approvalMeta.color }} className="inline-flex items-center">
                      <SvgIcon name={approvalMeta.icon} size={13} />
                    </span>
                    <SvgIcon name="chevron-down" size={10} className="text-[#6E6E77] shrink-0" />
                  </button>
                );
              })()}
              {openMenu === 'approval' && (
                <div className="absolute bottom-full left-0 mb-1.5 w-56 rounded-[10px] border border-[#272730] bg-[#16161B] py-1 shadow-2xl z-20">
                  {APPROVAL_OPTIONS.map(({ mode: am, detail, icon }) => {
                    const iconMeta = getApprovalIconMeta(am);
                    return (
                      <button
                        key={am}
                        type="button"
                        onClick={() => {
                          onSelectApproval(am);
                          setOpenMenu(null);
                        }}
                        className={`w-full px-3 py-1.5 flex items-start gap-2.5 text-left cursor-pointer transition-colors ${
                          approvalMode === am
                            ? 'bg-[#1F1F26] text-[#F4F4F5]'
                            : 'text-[#A1A1AA] hover:text-[#E4E4E7] hover:bg-[#1F1F26]/60'
                        }`}
                      >
                        <span
                          style={{ color: iconMeta.color }}
                          className="mt-0.5 inline-flex items-center shrink-0"
                        >
                          <SvgIcon name={icon} size={13} />
                        </span>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span
                            className={`text-[12px] ${
                              approvalMode === am ? 'font-medium text-[#F4F4F5]' : ''
                            }`}
                          >
                            {approvalModeLabel(am)}
                          </span>
                          <span className="text-[10.5px] text-[#6E6E77]">{detail}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: draft stats + clean text model selector + circular send */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 relative flex-1 min-w-0">
            {text.trim().length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <span className="font-mono text-[10.5px] text-[#52525B] tabular-nums">
                  {text.split('\n').length}L · {text.length}c
                </span>
                {text.length >= 24 && (
                  <button
                    type="button"
                    onClick={() => onTextChange('')}
                    title="Clear draft"
                    className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1C1C22] text-[10.5px] text-[#6E6E77] hover:text-[#A1A1AA] cursor-pointer transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'model' ? null : 'model')}
                title={`Model: ${model}`}
                className={`h-[26px] px-2 rounded-[6px] hover:bg-[#1C1C22] cursor-pointer flex items-center gap-1 text-[12px] transition-colors whitespace-nowrap shrink-0 ${
                  openMenu === 'model' ? 'bg-[#1C1C22]' : ''
                }`}
              >
                {(() => {
                  const activeModelMeta = models.find((m) => m.name === model);
                  const activeConn = activeModelMeta
                    ? connections.find((c) => c.id === activeModelMeta.providerId)
                    : undefined;
                  const hasIssue =
                    activeConn && (!activeConn.enabled || activeConn.status === 'error');
                  const modelColor =
                    hasIssue && activeConn.status === 'error'
                      ? '#F0736F'
                      : hasIssue
                        ? '#71717A'
                        : getModelAccentColor(activeModelMeta?.providerId, model);

                  let effectiveProviderId: ProviderId = activeModelMeta?.providerId ?? 'anthropic';
                  if (!activeModelMeta) {
                    const lower = model.toLowerCase();
                    if (lower.includes('deepseek')) effectiveProviderId = 'deepseek';
                    else if (lower.includes('claude') || lower.includes('sonnet') || lower.includes('opus')) effectiveProviderId = 'anthropic';
                    else if (lower.includes('gpt') || lower.includes('codex') || lower.includes('o1') || lower.includes('o3')) effectiveProviderId = 'openai';
                    else if (lower.includes('gemini')) effectiveProviderId = 'google';
                    else if (lower.includes('qwen') || lower.includes('llama') || lower.includes('mistral')) effectiveProviderId = 'ollama';
                  }

                  return (
                    <span className="inline-flex items-center gap-1.5 shrink-0" style={{ color: modelColor }}>
                      <ProviderGlyph providerId={effectiveProviderId} size={12} className="shrink-0" />
                      <span className="font-mono text-[12px] font-medium whitespace-nowrap">
                        {model}
                      </span>
                    </span>
                  );
                })()}
                <SvgIcon name="chevron-down" size={10} className="text-[#6E6E77] shrink-0" />
              </button>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                title="Stop generation"
                className="w-7 h-7 rounded-full bg-[#1E1E24] hover:bg-[#272730] cursor-pointer flex items-center justify-center text-[#F0736F] transition-colors shrink-0"
              >
                <SvgIcon name="stop" size={11} />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={onSend}
                title="Send message"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shrink-0 ${
                  canSend
                    ? 'bg-[#E4E4E7] text-[#09090B] cursor-pointer hover:opacity-90'
                    : 'bg-[#222228] text-[#6E6E77] cursor-default'
                }`}
              >
                <SvgIcon name="send" size={13} />
              </button>
            )}
          </div>
        </div>

        {openMenu === 'model' && (
          <ModelsPanel
            selectedModel={model}
            models={models}
            connections={connections}
            reasoningEffort={reasoningEffort}
            onSelectModel={onSelectModel}
            onChangeReasoningEffort={onChangeReasoningEffort ?? (() => {})}
            onUpdateConnection={onUpdateConnection ?? (() => {})}
            onTestConnection={onTestConnection ?? (() => {})}
            onAddCustomModel={onAddCustomModel ?? (() => {})}
            onRemoveCustomModel={onRemoveCustomModel ?? (() => {})}
            onOpenSettingsConnections={onOpenModelSettings}
            onClose={() => setOpenMenu(null)}
          />
        )}
      </div>
    </div>
  );
}
