import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AgentMode,
  ApprovalMode,
  BackendStatus,
  ComposerSuggestion,
  ModelConnection,
  ModelDescriptor,
  PendingPermission,
  PermissionDecision,
  ProviderId,
  ReasoningEffort,
  StreamEntry,
  ThreadRow,
  ToolCallItem,
  formatTokens,
} from '../model/types';
import { SvgIcon } from '../components/SvgIcon';
import { AlkaloidAsciiArt } from '../components/AlkaloidAsciiArt';
import { Composer } from '../widgets/Composer';
import { EmptyState } from '../widgets/EmptyState';
import { MessageBlock, ThinkingIndicator, ThoughtBlock } from '../widgets/MessageBlock';
import { PermissionCard } from '../widgets/PermissionCard';
import { ToolCallBlock } from '../widgets/ToolCallBlock';
import { orderStreamEntriesByTurn } from '../model/workbenchLogic';

interface ConversationStreamProps {
  thread: ThreadRow | null;
  entries: StreamEntry[];
  isThinking: boolean;
  thinkingPhase: number;
  pulseHigh: boolean;
  backendStatus: BackendStatus;
  composerText: string;
  onComposerTextChange: (value: string) => void;
  composerChips: string[];
  customFiles?: Record<string, Record<string, string>>;
  agentMode: AgentMode;
  approvalMode: ApprovalMode;
  sidebarOpen: boolean;
  rightPanelOpen: boolean;
  showTokenUsage?: boolean;
  showTimestamps?: boolean;
  streamDensity?: 'comfortable' | 'compact';
  suggestions: ComposerSuggestion[];
  selectedSuggestion: number;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onToggleSidebar: () => void;
  onToggleRightPanel: () => void;
  onToggleThought: (id: string) => void;
  onPermissionDecide: (id: string, decision: PermissionDecision) => void;
  onSend: () => void;
  onStop: () => void;
  onToggleChip: (file: string) => void;
  onRemoveChip: (chip: string) => void;
  onClearChips?: () => void;
  onInspectFile: (file: string) => void;
  onSetMode: (mode: AgentMode) => void;
  onSelectModel: (model: string) => void;
  onSelectApproval: (mode: ApprovalMode) => void;
  onRetryBackend: () => void;
  onApplySuggestion: (index: number) => void;
  onNavigateSuggestion: (delta: number) => void;
  onNewThread: () => void;
  onExportMarkdown?: () => void;
  onExportText?: () => void;
  onEditUserMessage?: (messageId: string, nextBody: string) => void;
  onUndoUserMessage?: (messageId: string) => void;
  onForkFromMessage?: (messageId: string) => void;
  onRetryLast?: () => void;
  onOpenFileDiff?: (filePath: string) => void;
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

type GroupedStreamItem =
  | { kind: 'single'; entry: StreamEntry }
  | { kind: 'tool-group'; id: string; items: ToolCallItem[] };

function groupStreamEntries(entries: StreamEntry[]): GroupedStreamItem[] {
  const result: GroupedStreamItem[] = [];
  for (const entry of entries) {
    if (entry.kind === 'tool-call') {
      const prev = result[result.length - 1];
      if (prev && prev.kind === 'tool-group') {
        prev.items.push(entry.item);
      } else {
        result.push({
          kind: 'tool-group',
          id: `tg-${entry.item.id}`,
          items: [entry.item],
        });
      }
    } else {
      result.push({ kind: 'single', entry });
    }
  }
  return result;
}

function ContextRing({ used, max }: { used: number; max: number }) {
  const ratio = Math.min(1, Math.max(0, used / Math.max(1, max)));
  const r = 5.5;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - ratio);

  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0 -rotate-90">
      <circle cx="7" cy="7" r={r} fill="none" stroke="#272730" strokeWidth="1.5" />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        stroke={ratio > 0.8 ? '#E8B34B' : '#A1A1AA'}
        strokeWidth="1.5"
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ConversationStream({
  thread,
  entries,
  isThinking,
  thinkingPhase,
  pulseHigh,
  backendStatus,
  composerText,
  onComposerTextChange,
  composerChips,
  customFiles,
  agentMode,
  approvalMode,
  sidebarOpen,
  rightPanelOpen,
  showTokenUsage = true,
  showTimestamps = true,
  streamDensity = 'comfortable',
  suggestions,
  selectedSuggestion,
  textareaRef,
  onToggleSidebar,
  onToggleRightPanel,
  onToggleThought,
  onPermissionDecide,
  onSend,
  onStop,
  onToggleChip,
  onRemoveChip,
  onClearChips,
  onInspectFile,
  onSetMode,
  onSelectModel,
  onSelectApproval,
  onRetryBackend,
  onApplySuggestion,
  onNavigateSuggestion,
  onNewThread,
  onExportMarkdown,
  onExportText,
  onEditUserMessage,
  onUndoUserMessage,
  onForkFromMessage,
  onRetryLast,
  onOpenFileDiff,
  models,
  connections,
  reasoningEffort,
  onChangeReasoningEffort,
  onUpdateConnection,
  onTestConnection,
  onAddCustomModel,
  onRemoveCustomModel,
  onOpenModelSettings,
}: ConversationStreamProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const tokenMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [tokenPopoverOpen, setTokenPopoverOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportedFormat, setExportedFormat] = useState<'md' | 'txt' | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const updateScrollBottomState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 48);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      setShowScrollBottom(false);
    });
  }, [entries.length, isThinking, thread?.id]);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    const innerEl = contentRef.current;
    if (!scrollEl && !innerEl) return;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      updateScrollBottomState();
    });
    if (scrollEl) observer.observe(scrollEl);
    if (innerEl) observer.observe(innerEl);
    return () => observer.disconnect();
  }, [updateScrollBottomState, thread?.id]);

  useEffect(() => {
    if (!tokenPopoverOpen && !exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (tokenPopoverOpen && tokenMenuRef.current && !tokenMenuRef.current.contains(target)) {
        setTokenPopoverOpen(false);
      }
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTokenPopoverOpen(false);
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [tokenPopoverOpen, exportMenuOpen]);

  if (!thread) {
    return (
      <main className="flex-1 min-w-0 h-full rounded-[12px] border border-[#1A1A20] bg-[#0D0D10] flex flex-col overflow-hidden">
        {(!sidebarOpen || !rightPanelOpen) && (
          <header className="w-full h-[44px] shrink-0 px-3.5 flex items-center justify-between">
            <div>
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  title="Expand sidebar (Ctrl+B)"
                  className="w-7 h-7 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors"
                >
                  <SvgIcon name="sidebar-left" size={14} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onToggleRightPanel}
              title={rightPanelOpen ? 'Hide inspector (Ctrl+J)' : 'Show inspector (Ctrl+J)'}
              className="w-7 h-7 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors"
            >
              <SvgIcon name="panel-right" size={14} />
            </button>
          </header>
        )}
        <EmptyState onNewThread={onNewThread} />
      </main>
    );
  }

  const pendingEntry = [...entries]
    .reverse()
    .find((entry) => entry.kind === 'permission' && entry.permission.decision === null);
  const pendingPermission: PendingPermission | null =
    pendingEntry && pendingEntry.kind === 'permission' ? pendingEntry.permission : null;
  const visibleEntries = entries.filter(
    (entry) => !(entry.kind === 'permission' && entry.permission.decision === null),
  );
  const orderedEntries = orderStreamEntriesByTurn(visibleEntries);
  const groupedEntries = groupStreamEntries(orderedEntries);
  const lastAgentEntry = [...orderedEntries]
    .reverse()
    .find((entry) => entry.kind === 'message' && entry.message.role === 'agent');
  const lastAgentMessageId =
    lastAgentEntry?.kind === 'message' ? lastAgentEntry.message.id : undefined;
  const tokenPercent = Math.min(
    100,
    Math.round((thread.tokenCount / Math.max(1, thread.maxTokens)) * 100),
  );

  const triggerExport = (format: 'md' | 'txt') => {
    if (format === 'md') {
      onExportMarkdown?.();
    } else {
      onExportText?.();
    }
    setExportMenuOpen(false);
    setExportedFormat(format);
    window.setTimeout(() => setExportedFormat(null), 1600);
  };

  return (
    <main className="flex-1 min-w-0 h-full rounded-[12px] border border-[#1A1A20] bg-[#0D0D10] flex flex-col overflow-hidden relative">
      <header className="w-full h-[44px] shrink-0 px-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Expand sidebar (Ctrl+B)"
              className="w-7 h-7 -ml-1 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors shrink-0"
            >
              <SvgIcon name="sidebar-left" size={14} />
            </button>
          )}
          <span className="text-[13px] text-[#A1A1AA] shrink-0">{thread.repo}</span>
          <span className="text-[13px] text-[#52525B] shrink-0">/</span>
          <span className="text-[13px] font-medium text-[#F4F4F5] truncate">
            {thread.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {entries.length > 0 && (onExportMarkdown || onExportText) && (
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setTokenPopoverOpen(false);
                  setExportMenuOpen((open) => !open);
                }}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                aria-label="Export conversation"
                title={
                  exportedFormat
                    ? `Exported .${exportedFormat}`
                    : 'Export conversation (.md or .txt)'
                }
                className={`w-7 h-7 rounded-[6px] cursor-pointer flex items-center justify-center transition-colors ${
                  exportMenuOpen
                    ? 'bg-[#1A1A20] text-[#F4F4F5]'
                    : 'text-[#6E6E77] hover:bg-[#1A1A20] hover:text-[#E4E4E7]'
                }`}
              >
                <SvgIcon
                  name={exportedFormat ? 'check' : 'export'}
                  size={13}
                  className={exportedFormat ? 'text-[#7FE0A3]' : undefined}
                />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Export conversation format"
                  className="absolute top-full right-0 mt-1 w-48 rounded-[9px] border border-[#272730] bg-[#131317] p-1 shadow-2xl z-30 flex flex-col gap-0.5"
                >
                  {onExportMarkdown && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => triggerExport('md')}
                      className="w-full px-2.5 py-1.5 rounded-[6px] hover:bg-[#1A1A20] text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="text-[12px] text-[#E4E4E7]">Markdown</span>
                      <span className="font-mono text-[10.5px] text-[#6E6E77]">.md</span>
                    </button>
                  )}
                  {onExportText && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => triggerExport('txt')}
                      className="w-full px-2.5 py-1.5 rounded-[6px] hover:bg-[#1A1A20] text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="text-[12px] text-[#E4E4E7]">Plain text</span>
                      <span className="font-mono text-[10.5px] text-[#6E6E77]">.txt</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {showTokenUsage && (
            <div ref={tokenMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen(false);
                  setTokenPopoverOpen((open) => !open);
                }}
                title={`${thread.tokenCount.toLocaleString()} / ${thread.maxTokens.toLocaleString()} tokens`}
                aria-label="Context token usage"
                className="h-7 px-1.5 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center gap-1.5 text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors shrink-0"
              >
                <ContextRing used={thread.tokenCount} max={thread.maxTokens} />
                <span className="font-mono text-[11.5px] tabular-nums">
                  {formatTokens(thread.tokenCount)}
                </span>
              </button>

              {tokenPopoverOpen && (
                <div className="absolute top-full right-0 mt-1 w-64 rounded-[10px] border border-[#272730] bg-[#131317] p-3 shadow-2xl z-30 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3 text-[11.5px]">
                    <span className="text-[#6E6E77] whitespace-nowrap">Model</span>
                    <span className="font-mono text-[#F4F4F5] truncate">{thread.model}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[11.5px]">
                    <span className="text-[#6E6E77] whitespace-nowrap">Context window</span>
                    <span className="font-mono text-[#E4E4E7] tabular-nums whitespace-nowrap">
                      {thread.tokenCount.toLocaleString()} / {formatTokens(thread.maxTokens)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#1A1A20] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${tokenPercent}%`,
                        backgroundColor: tokenPercent > 80 ? '#E8B34B' : '#7FE0A3',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums">
                    {tokenPercent}% used
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleRightPanel}
            title={rightPanelOpen ? 'Hide inspector (Ctrl+J)' : 'Show inspector (Ctrl+J)'}
            className={`w-7 h-7 rounded-[6px] cursor-pointer flex items-center justify-center transition-colors ${
              rightPanelOpen
                ? 'text-[#A1A1AA] hover:bg-[#1A1A20] hover:text-[#F4F4F5]'
                : 'text-[#6E6E77] hover:bg-[#1A1A20] hover:text-[#F4F4F5]'
            }`}
          >
            <SvgIcon name="panel-right" size={14} />
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 w-full flex flex-col">
        <div
          ref={scrollRef}
          onScroll={updateScrollBottomState}
          className="flex-1 min-h-0 w-full overflow-y-auto px-4 sm:px-6 pt-4 pb-3 flex flex-col items-center"
        >
          <div
            ref={contentRef}
            className={`w-full max-w-[740px] flex-1 flex flex-col ${
              streamDensity === 'compact' ? 'gap-2' : 'gap-4'
            } ${
              groupedEntries.length === 0 && !isThinking ? 'justify-center items-center' : ''
            }`}
          >
            {groupedEntries.length === 0 && !isThinking && (
              <div className="w-full min-w-0 flex flex-col items-center gap-3">
                <AlkaloidAsciiArt />
                <div className="flex items-center gap-2 font-mono text-[11.5px] text-[#6E6E77] max-w-full truncate">
                  <span className="text-[#A1A1AA] truncate">{thread.repo}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{thread.branch}</span>
                </div>
              </div>
            )}

            {groupedEntries.map((group) => {
              if (group.kind === 'tool-group') {
                return (
                  <div key={group.id} className="w-full flex flex-col gap-1">
                    {group.items.map((item) => (
                      <ToolCallBlock
                        key={item.id}
                        item={item}
                        pulseHigh={pulseHigh}
                        onOpenDiff={onOpenFileDiff}
                      />
                    ))}
                  </div>
                );
              }
              const entry = group.entry;
              if (entry.kind === 'message') {
                return (
                  <MessageBlock
                    key={entry.message.id}
                    message={entry.message}
                    isLastAgent={entry.message.id === lastAgentMessageId}
                    showTimestamps={showTimestamps}
                    onEditUserMessage={onEditUserMessage}
                    onUndoUserMessage={onUndoUserMessage}
                    onForkFromMessage={onForkFromMessage}
                    onRetry={onRetryLast}
                  />
                );
              }
              if (entry.kind === 'thought') {
                return (
                  <ThoughtBlock
                    key={entry.thought.id}
                    thought={entry.thought}
                    onToggle={onToggleThought}
                  />
                );
              }
              if (entry.kind === 'permission') {
                return (
                  <PermissionCard
                    key={entry.permission.id}
                    permission={entry.permission}
                    onDecide={onPermissionDecide}
                  />
                );
              }
              return null;
            })}

            {isThinking && <ThinkingIndicator phase={thinkingPhase} />}
          </div>
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              const el = scrollRef.current;
              if (!el) return;
              el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            }}
            title="Scroll to bottom"
            aria-label="Scroll to bottom"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 h-7 px-3 rounded-[8px] border border-[#272730] bg-[#131317]/95 backdrop-blur-sm hover:bg-[#1A1A20] text-[11.5px] font-medium text-[#E4E4E7] flex items-center gap-1.5 cursor-pointer shadow-xl transition-colors z-20"
          >
            <SvgIcon name="arrow-down" size={12} className="text-[#A1A1AA]" />
            <span>Scroll to bottom</span>
          </button>
        )}
      </div>

      <Composer
        text={composerText}
        onTextChange={onComposerTextChange}
        chips={composerChips}
        repo={thread.repo}
        customFiles={customFiles}
        mode={agentMode}
        model={thread.model}
        approvalMode={approvalMode}
        backendStatus={backendStatus}
        pendingPermission={pendingPermission}
        isStreaming={isThinking}
        suggestions={suggestions}
        selectedSuggestion={selectedSuggestion}
        textareaRef={textareaRef}
        onSend={onSend}
        onStop={onStop}
        onToggleChip={onToggleChip}
        onRemoveChip={onRemoveChip}
        onClearChips={onClearChips}
        onInspectFile={onInspectFile}
        onSetMode={onSetMode}
        onSelectModel={onSelectModel}
        onSelectApproval={onSelectApproval}
        onPermissionDecide={onPermissionDecide}
        onRetryBackend={onRetryBackend}
        onApplySuggestion={onApplySuggestion}
        onNavigateSuggestion={onNavigateSuggestion}
        models={models}
        connections={connections}
        reasoningEffort={reasoningEffort}
        onChangeReasoningEffort={onChangeReasoningEffort}
        onUpdateConnection={onUpdateConnection}
        onTestConnection={onTestConnection}
        onAddCustomModel={onAddCustomModel}
        onRemoveCustomModel={onRemoveCustomModel}
        onOpenModelSettings={onOpenModelSettings}
      />
    </main>
  );
}
