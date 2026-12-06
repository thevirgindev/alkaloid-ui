import { useEffect, useMemo, useRef, useState } from 'react';
import { RepoConfig, SettledHighlightColor, SettledPreferences, ThreadRow } from '../model/types';
import {
  filterSettledThreads,
  filterThreads,
  normalizeSessionTag,
  resolveSettledRowStyle,
  suggestTagsFromSessions,
} from '../model/workbenchLogic';
import { ThreadRowWidget } from '../widgets/ThreadRowWidget';
import { SvgIcon } from '../components/SvgIcon';
import { WorkspaceCanvasMode } from '../model/blackboxTypes';

function useSessionTagSuggestions(params: {
  threads: ThreadRow[];
  existingGlobalTags: string[];
  targetRow: ThreadRow | null;
  globalDraft: string;
  rowDraft: string;
}) {
  const { threads, existingGlobalTags, targetRow, globalDraft, rowDraft } = params;

  const globalSuggestions = useMemo(
    () =>
      suggestTagsFromSessions(threads, {
        draft: globalDraft,
        excludeTags: existingGlobalTags,
        limit: 4,
      }),
    [threads, globalDraft, existingGlobalTags],
  );

  const rowSuggestions = useMemo(() => {
    if (!targetRow) return [];
    return suggestTagsFromSessions(threads, {
      draft: rowDraft,
      excludeTags: targetRow.tags ?? [],
      targetRow,
      limit: 5,
    });
  }, [threads, targetRow, rowDraft]);

  return { globalSuggestions, rowSuggestions };
}

interface ThreadListProps {
  width: number;
  threads: ThreadRow[];
  repos: RepoConfig[];
  repoBranches: Record<string, string[]>;
  selectedId: string | null;
  renamingId: string | null;
  settledPreferences: SettledPreferences;
  onChangeSettledPreferences: (patch: Partial<SettledPreferences>) => void;
  onToggleThreadTag?: (threadId: string, tag: string) => void;
  onUpdateSettledRow?: (
    threadId: string,
    patch: Partial<Pick<ThreadRow, 'settledHighlight' | 'settledDimTitle' | 'settledNote' | 'tags'>>,
  ) => void;
  onSelect: (id: string) => void;
  onToggleSidebar: () => void;
  onNewThread: (repo?: string) => void;
  onOpenCreateRepo: () => void;
  onOpenSearch: () => void;
  onStartRename: (id: string) => void;
  onCommitRename: (id: string, title: string) => void;
  onCancelRename: () => void;
  onDeleteThread: (id: string) => void;
  onDuplicateThread: (id: string) => void;
  onToggleSettled: (id: string) => void;
  onRestoreAllSettled: () => void;
  onClearSettled: () => void;
  onTogglePin: (id: string) => void;
  onSwitchBranch: (threadId: string, branch: string) => void;
  onCreateBranch: (threadId: string, repo: string, branchName: string) => void;
  onDeleteBranch: (repo: string, branchName: string) => void;
  onOpenSettings: () => void;
  activeWorkspaceView?: WorkspaceCanvasMode;
  pendingApprovalCount?: number;
  onToggleBlackbox?: () => void;
}

const SETTLED_HIGHLIGHT_STYLES: Record<
  SettledHighlightColor,
  {
    label: string;
    swatch: string;
    rowTint: string;
    selectedTint: string;
    titleAccent: string;
  }
> = {
  none: {
    label: 'None',
    swatch: '#3F3F46',
    rowTint: '',
    selectedTint: 'bg-[#1A1A20]',
    titleAccent: '',
  },
  amber: {
    label: 'Amber',
    swatch: '#E8B34B',
    rowTint: 'bg-[#E8B34B]/[0.07] hover:bg-[#E8B34B]/[0.12]',
    selectedTint: 'bg-[#E8B34B]/[0.15]',
    titleAccent: 'text-[#F6D58E]',
  },
  violet: {
    label: 'Violet',
    swatch: '#A78BFA',
    rowTint: 'bg-[#A78BFA]/[0.07] hover:bg-[#A78BFA]/[0.12]',
    selectedTint: 'bg-[#A78BFA]/[0.15]',
    titleAccent: 'text-[#DDD6FE]',
  },
  blue: {
    label: 'Blue',
    swatch: '#60A5FA',
    rowTint: 'bg-[#60A5FA]/[0.07] hover:bg-[#60A5FA]/[0.12]',
    selectedTint: 'bg-[#60A5FA]/[0.15]',
    titleAccent: 'text-[#B6D6FD]',
  },
  rose: {
    label: 'Rose',
    swatch: '#F0736F',
    rowTint: 'bg-[#F0736F]/[0.07] hover:bg-[#F0736F]/[0.12]',
    selectedTint: 'bg-[#F0736F]/[0.15]',
    titleAccent: 'text-[#F8B6B4]',
  },
};

export function ThreadList({
  width,
  threads,
  repos,
  repoBranches,
  selectedId,
  renamingId,
  settledPreferences,
  onChangeSettledPreferences,
  onToggleThreadTag,
  onUpdateSettledRow,
  onSelect,
  onToggleSidebar,
  onNewThread,
  onOpenCreateRepo,
  onOpenSearch,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onDeleteThread,
  onDuplicateThread,
  onToggleSettled,
  onRestoreAllSettled,
  onClearSettled,
  onTogglePin,
  onSwitchBranch,
  onCreateBranch,
  onDeleteBranch,
  onOpenSettings,
  activeWorkspaceView = 'chat',
  pendingApprovalCount = 0,
  onToggleBlackbox,
}: ThreadListProps) {
  const [settledExpanded, setSettledExpanded] = useState(false);
  const [settledMenuOpen, setSettledMenuOpen] = useState(false);
  const [rowSettingsId, setRowSettingsId] = useState<string | null>(null);
  const [confirmWipeSettled, setConfirmWipeSettled] = useState(false);
  const [newTagDraft, setNewTagDraft] = useState('');
  const [rowTagDraft, setRowTagDraft] = useState('');
  const [collapsedRepos, setCollapsedRepos] = useState<Record<string, boolean>>({});
  const [sessionFilter, setSessionFilter] = useState('');
  const filterInputRef = useRef<HTMLInputElement>(null);
  const settledSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settledMenuOpen && !rowSettingsId) return;
    const handleOutside = (e: MouseEvent) => {
      if (settledSectionRef.current && !settledSectionRef.current.contains(e.target as Node)) {
        setSettledMenuOpen(false);
        setRowSettingsId(null);
        setConfirmWipeSettled(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettledMenuOpen(false);
        setRowSettingsId(null);
        setConfirmWipeSettled(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [settledMenuOpen, rowSettingsId]);

  const visibleThreads = useMemo(
    () => filterThreads(threads, sessionFilter),
    [threads, sessionFilter],
  );

  const pinnedRows = useMemo(
    () => visibleThreads.filter((r) => r.state === 'pinned'),
    [visibleThreads],
  );
  const activeRows = useMemo(
    () =>
      visibleThreads.filter(
        (r) => r.state !== 'settled' && r.state !== 'snoozed' && r.state !== 'pinned',
      ),
    [visibleThreads],
  );
  const allSettledRows = useMemo(
    () => visibleThreads.filter((r) => r.state === 'settled' || r.state === 'snoozed'),
    [visibleThreads],
  );
  const settledRows = useMemo(
    () => filterSettledThreads(allSettledRows, settledPreferences),
    [allSettledRows, settledPreferences],
  );
  const activeSettingsRow = useMemo(
    () => (rowSettingsId ? allSettledRows.find((r) => r.id === rowSettingsId) ?? null : null),
    [allSettledRows, rowSettingsId],
  );
  const { globalSuggestions, rowSuggestions } = useSessionTagSuggestions({
    threads,
    existingGlobalTags: settledPreferences.tags,
    targetRow: activeSettingsRow,
    globalDraft: newTagDraft,
    rowDraft: rowTagDraft,
  });

  const repoGroups = useMemo(() => {
    const groups = new Map<string, ThreadRow[]>();
    for (const r of repos) {
      groups.set(r.name, []);
    }
    for (const row of activeRows) {
      const list = groups.get(row.repo);
      if (list) {
        list.push(row);
      } else {
        groups.set(row.repo, [row]);
      }
    }
    return Array.from(groups.entries());
  }, [activeRows, repos]);

  const toggleRepo = (repo: string) => {
    setCollapsedRepos((prev) => ({ ...prev, [repo]: !prev[repo] }));
  };

  return (
    <aside
      style={{ width }}
      className="h-full shrink-0 flex flex-col bg-[#09090B] min-w-0"
    >
      {/* Primary actions */}
      <div className="w-full px-2.5 pt-1 pb-2 flex flex-col gap-0.5">
        <div className="w-full flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-[7px] cursor-pointer hover:bg-[#131317] flex items-center justify-between gap-2 text-left transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <SvgIcon name="search" size={13} className="text-[#6E6E77] shrink-0" />
              <span className="text-[13px] text-[#A1A1AA] truncate">Search</span>
            </div>
            {width >= 225 && (
              <span className="font-mono text-[10.5px] text-[#6E6E77] shrink-0">Ctrl+K</span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Collapse sidebar (Ctrl+B)"
            className="w-8 h-8 shrink-0 rounded-[7px] cursor-pointer hover:bg-[#131317] flex items-center justify-center text-[#6E6E77] hover:text-[#E4E4E7] transition-colors"
          >
            <SvgIcon name="sidebar-left" size={14} />
          </button>
        </div>

        {onToggleBlackbox && (
          <button
            type="button"
            onClick={onToggleBlackbox}
            aria-pressed={activeWorkspaceView === 'blackbox'}
            className={`w-full h-8 px-2.5 rounded-[7px] cursor-pointer flex items-center justify-between gap-2 text-left transition-colors ${
              activeWorkspaceView === 'blackbox'
                ? 'bg-[#15151B] border border-[#272730] text-[#F4F4F5]'
                : 'border border-transparent hover:bg-[#131317] text-[#D4D4D8] hover:text-[#F4F4F5]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <svg
                width="13"
                height="13"
                viewBox="0 0 14 14"
                fill="none"
                aria-hidden="true"
                className={`shrink-0 ${
                  activeWorkspaceView === 'blackbox' ? 'text-[#5FD08A]' : 'text-[#8E8E98]'
                }`}
              >
                <path
                  d="M7 1.5L12 4.3v5.4L7 12.5 2 9.7V4.3L7 1.5z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M7 7l5-2.7M7 7v5.5M7 7L2 4.3"
                  stroke="currentColor"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                className={`text-[13px] truncate ${
                  activeWorkspaceView === 'blackbox' ? 'font-medium text-[#F4F4F5]' : ''
                }`}
              >
                Blackbox
              </span>
            </div>
            {pendingApprovalCount > 0 ? (
              <span className="font-mono text-[10.5px] font-medium text-[#E8B34B] tabular-nums shrink-0">
                {pendingApprovalCount}
              </span>
            ) : (
              width >= 225 && (
                <span className="font-mono text-[10.5px] text-[#52525B] shrink-0">
                  Ctrl+Shift+E
                </span>
              )
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => onNewThread()}
          className="w-full h-8 px-2.5 rounded-[7px] cursor-pointer hover:bg-[#131317] flex items-center gap-2 text-left transition-colors"
        >
          <SvgIcon name="new-session" size={13} className="text-[#A1A1AA]" />
          <span className="text-[13px] text-[#F4F4F5]">New session</span>
        </button>

        <div
          onClick={() => filterInputRef.current?.focus()}
          className={`group/filter w-full h-8 px-2.5 rounded-[7px] cursor-text flex items-center justify-between gap-2 transition-colors ${
            sessionFilter
              ? 'bg-[#131317]'
              : 'hover:bg-[#131317] focus-within:bg-[#131317]'
          }`}
        >
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <svg
              width="13"
              height="13"
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden="true"
              className={`shrink-0 transition-colors ${
                sessionFilter
                  ? 'text-[#A1A1AA]'
                  : 'text-[#6E6E77] group-hover/filter:text-[#A1A1AA] group-focus-within/filter:text-[#A1A1AA]'
              }`}
            >
              <path
                d="M2.25 4h9.5M4 7h6M5.75 10h2.5"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
            <input
              ref={filterInputRef}
              type="text"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && sessionFilter) {
                  e.stopPropagation();
                  setSessionFilter('');
                }
              }}
              placeholder="Filter sessions"
              aria-label="Filter sessions"
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[#F4F4F5] placeholder:text-[#A1A1AA] focus:placeholder:text-[#6E6E77] outline-none"
            />
          </div>
          {sessionFilter && (
            <div className="flex items-center gap-1 shrink-0">
              <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums">
                {visibleThreads.length}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSessionFilter('');
                  filterInputRef.current?.focus();
                }}
                title="Clear session filter"
                aria-label="Clear session filter"
                className="w-5 h-5 rounded-[5px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer transition-colors"
              >
                <SvgIcon name="close" size={9} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pinned + Repo-grouped session list */}
      <div className="flex-1 min-h-0 w-full overflow-y-auto px-2 py-1 flex flex-col gap-3">
        {sessionFilter.trim() && visibleThreads.length === 0 && (
          <div className="px-2.5 py-3 rounded-[7px] bg-[#131317]/60 flex items-center justify-between gap-2 text-[11.5px] text-[#6E6E77]">
            <span className="truncate">No matching sessions</span>
            <button
              type="button"
              onClick={() => setSessionFilter('')}
              className="text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {pinnedRows.length > 0 && (
          <div className="w-full flex flex-col gap-0.5">
            <div className="w-full h-6 px-2 flex items-center">
              <span className="text-[11px] font-medium text-[#6E6E77]">Pinned</span>
            </div>
            <div className="flex flex-col gap-0.5">
              {pinnedRows.map((row) => (
                <ThreadRowWidget
                  key={row.id}
                  row={row}
                  repoBranches={repoBranches[row.repo] ?? row.branches}
                  selected={activeWorkspaceView !== 'blackbox' && selectedId === row.id}
                  renaming={renamingId === row.id}
                  onSelect={onSelect}
                  onStartRename={onStartRename}
                  onCommitRename={onCommitRename}
                  onCancelRename={onCancelRename}
                  onDelete={onDeleteThread}
                  onDuplicate={onDuplicateThread}
                  onToggleSettled={onToggleSettled}
                  onTogglePin={onTogglePin}
                  onSwitchBranch={onSwitchBranch}
                  onCreateBranch={onCreateBranch}
                  onDeleteBranch={onDeleteBranch}
                />
              ))}
            </div>
          </div>
        )}

        <div className="w-full flex flex-col gap-2.5">
          {repoGroups.map(([repo, rows]) => {
            if (sessionFilter.trim() && rows.length === 0) return null;
            const collapsed = !sessionFilter.trim() && Boolean(collapsedRepos[repo]);
            const knownBranches = repoBranches[repo] ?? rows[0]?.branches ?? ['main'];
            return (
              <div key={repo} className="w-full flex flex-col gap-0.5">
                <div className="group/repo w-full h-6 px-1 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => toggleRepo(repo)}
                    className="w-fit max-w-full min-w-0 h-full px-1.5 rounded-[5px] hover:bg-[#131317] flex items-center gap-1.5 cursor-pointer text-left transition-colors"
                  >
                    <SvgIcon
                      name={collapsed ? 'chevron-right' : 'chevron-down'}
                      size={11}
                      className="text-[#6E6E77] shrink-0"
                    />
                    <span className="text-[11.5px] font-medium text-[#A1A1AA] truncate">
                      {repo}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNewThread(repo)}
                    title={`New session in ${repo}`}
                    className="w-5 h-5 rounded-[4px] opacity-0 group-hover/repo:opacity-100 hover:bg-[#131317] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer transition-opacity shrink-0"
                  >
                    <SvgIcon name="new-session" size={11} />
                  </button>
                </div>

                {!collapsed && rows.length > 0 && (
                  <div className="flex flex-col gap-0.5">
                    {rows.map((row) => (
                      <ThreadRowWidget
                        key={row.id}
                        row={row}
                        repoBranches={knownBranches}
                        selected={activeWorkspaceView !== 'blackbox' && selectedId === row.id}
                        renaming={renamingId === row.id}
                        onSelect={onSelect}
                        onStartRename={onStartRename}
                        onCommitRename={onCommitRename}
                        onCancelRename={onCancelRename}
                        onDelete={onDeleteThread}
                        onDuplicate={onDuplicateThread}
                        onToggleSettled={onToggleSettled}
                        onTogglePin={onTogglePin}
                        onSwitchBranch={onSwitchBranch}
                        onCreateBranch={onCreateBranch}
                        onDeleteBranch={onDeleteBranch}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onOpenCreateRepo}
            className="w-full h-8 px-2 rounded-[7px] hover:bg-[#131317] flex items-center gap-2 text-[12.5px] text-[#7A7A85] hover:text-[#F4F4F5] cursor-pointer transition-colors text-left"
          >
            <SvgIcon name="repo-add" size={13} className="text-[#6E6E77] shrink-0" />
            <span className="truncate">Add repository</span>
          </button>
        </div>
      </div>

      {/* Optimized Settled Archive Drawer + Independent Per-Row Settings */}
      {allSettledRows.length > 0 && (
        <div
          ref={settledSectionRef}
          className="relative w-full shrink-0 px-2 pt-2 pb-1 flex flex-col gap-1"
        >
          <div className="relative w-full h-7 px-1 rounded-[6px] flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setSettledExpanded((v) => !v)}
              className="flex-1 min-w-0 h-full px-1.5 rounded-[6px] hover:bg-[#131317] flex items-center gap-1.5 cursor-pointer text-[11.5px] text-[#6E6E77] hover:text-[#A1A1AA] transition-colors text-left"
            >
              <SvgIcon
                name={settledExpanded ? 'chevron-down' : 'chevron-right'}
                size={11}
                className="shrink-0"
              />
              <span className="font-medium">Settled</span>
              {settledPreferences.activeTagFilter && (
                <span className="font-mono text-[10.5px] text-[#8E8E98] truncate">
                  #{settledPreferences.activeTagFilter}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setRowSettingsId(null);
                setSettledMenuOpen((open) => !open);
                setConfirmWipeSettled(false);
              }}
              aria-label="Settled archive actions"
              aria-expanded={settledMenuOpen}
              title="Settled defaults & bulk actions"
              className={`w-6 h-6 rounded-[5px] flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                settledMenuOpen
                  ? 'bg-[#1A1A20] text-[#F4F4F5]'
                  : 'text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#131317]'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
                <circle cx="3" cy="7" r="1.1" />
                <circle cx="7" cy="7" r="1.1" />
                <circle cx="11" cy="7" r="1.1" />
              </svg>
            </button>

            {settledMenuOpen && (
              <div
                role="menu"
                aria-label="Settled archive defaults"
                className="absolute bottom-full right-0 mb-1.5 w-[236px] max-w-[calc(100vw-24px)] rounded-[10px] border border-[#272730] bg-[#131317] py-1.5 shadow-2xl z-30 flex flex-col"
              >
                <div className="px-1.5 flex flex-col gap-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onRestoreAllSettled();
                      setSettledExpanded(false);
                      setSettledMenuOpen(false);
                      setConfirmWipeSettled(false);
                    }}
                    className="w-full px-2 py-1.5 rounded-[6px] hover:bg-[#1A1A20] text-left text-[12px] text-[#E4E4E7] hover:text-[#F4F4F5] cursor-pointer transition-colors flex items-center justify-between"
                  >
                    <span>Restore all</span>
                    <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums">
                      {allSettledRows.length}
                    </span>
                  </button>

                  {confirmWipeSettled ? (
                    <div className="px-2 py-1.5 rounded-[6px] bg-[#251214] border border-[#F0736F]/30 flex items-center justify-between gap-2">
                      <span className="text-[11.5px] text-[#F09A9E]">Wipe all?</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmWipeSettled(false)}
                          className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[10.5px] text-[#A1A1AA] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClearSettled();
                            setConfirmWipeSettled(false);
                            setSettledMenuOpen(false);
                            setSettledExpanded(false);
                          }}
                          className="px-1.5 py-0.5 rounded-[4px] bg-[#F0736F]/20 hover:bg-[#F0736F]/30 text-[10.5px] font-medium text-[#F09A9E] cursor-pointer"
                        >
                          Wipe
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmWipeSettled(true)}
                      className="w-full px-2 py-1.5 rounded-[6px] hover:bg-[#251214] text-left text-[12px] text-[#F0736F] hover:text-[#F09A9E] cursor-pointer transition-colors"
                    >
                      Wipe it all
                    </button>
                  )}
                </div>

                <div className="my-1.5 border-t border-[#1A1A20]" />

                <div className="px-3 py-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#8E8E98]">Default highlight</span>
                    <div className="flex items-center gap-1">
                      {(Object.keys(SETTLED_HIGHLIGHT_STYLES) as SettledHighlightColor[]).map(
                        (colorKey) => {
                          const meta = SETTLED_HIGHLIGHT_STYLES[colorKey];
                          const active = settledPreferences.highlightColor === colorKey;
                          return (
                            <button
                              key={colorKey}
                              type="button"
                              aria-label={`Highlight ${meta.label}`}
                              aria-pressed={active}
                              title={`Default highlight: ${meta.label}`}
                              onClick={() => {
                                onChangeSettledPreferences({ highlightColor: colorKey });
                                if (!settledExpanded) setSettledExpanded(true);
                              }}
                              className={`w-4 h-4 rounded-[4px] flex items-center justify-center cursor-pointer transition-all ${
                                active
                                  ? 'ring-1 ring-[#F4F4F5] ring-offset-1 ring-offset-[#131317]'
                                  : 'opacity-75 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: meta.swatch }}
                            />
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#8E8E98]">Filter tags</span>
                      {settledPreferences.activeTagFilter && (
                        <button
                          type="button"
                          onClick={() => onChangeSettledPreferences({ activeTagFilter: null })}
                          className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const normalized = normalizeSessionTag(newTagDraft);
                        if (!normalized) return;
                        const nextTags = settledPreferences.tags.includes(normalized)
                          ? settledPreferences.tags
                          : [...settledPreferences.tags, normalized];
                        onChangeSettledPreferences({ tags: nextTags });
                        setNewTagDraft('');
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={newTagDraft}
                        onChange={(e) => setNewTagDraft(e.target.value)}
                        placeholder="New tag..."
                        aria-label="New settled tag"
                        className="flex-1 min-w-0 h-6 px-2 rounded-[5px] border border-[#272730] focus:border-[#52525B] bg-[#09090B] font-mono text-[10.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!normalizeSessionTag(newTagDraft)}
                        className="h-6 px-2 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[10.5px] font-medium text-[#F4F4F5] cursor-pointer disabled:cursor-default shrink-0"
                      >
                        Add
                      </button>
                    </form>

                    {globalSuggestions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] text-[#6E6E77] mr-0.5">Suggested:</span>
                        {globalSuggestions.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              const nextTags = settledPreferences.tags.includes(tag)
                                ? settledPreferences.tags
                                : [...settledPreferences.tags, tag];
                              onChangeSettledPreferences({ tags: nextTags });
                              setNewTagDraft('');
                            }}
                            className="h-[18px] px-1.5 rounded-[4px] border border-dashed border-[#272730] hover:border-[#52525B] bg-[#09090B] font-mono text-[9.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                          >
                            + #{tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeSettledPreferences({ activeTagFilter: null })}
                        className={`h-5 px-1.5 rounded-[4px] font-mono text-[10px] cursor-pointer transition-colors ${
                          settledPreferences.activeTagFilter === null
                            ? 'bg-[#1F1F26] text-[#F4F4F5]'
                            : 'text-[#6E6E77] hover:text-[#A1A1AA] hover:bg-[#09090B]'
                        }`}
                      >
                        All
                      </button>
                      {settledPreferences.tags.map((tag) => {
                        const isFiltered = settledPreferences.activeTagFilter === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              onChangeSettledPreferences({
                                activeTagFilter: isFiltered ? null : tag,
                              });
                              if (!settledExpanded) setSettledExpanded(true);
                            }}
                            className={`h-5 px-1.5 rounded-[4px] font-mono text-[10px] cursor-pointer transition-colors ${
                              isFiltered
                                ? 'bg-[#1F1F26] text-[#F4F4F5]'
                                : 'text-[#8E8E98] hover:text-[#E4E4E7] hover:bg-[#09090B]'
                            }`}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[#A1A1AA]">Dim titles</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settledPreferences.dimTitles}
                      aria-label="Dim settled titles"
                      onClick={() =>
                        onChangeSettledPreferences({ dimTitles: !settledPreferences.dimTitles })
                      }
                      className={`w-7 h-4 rounded-full p-0.5 cursor-pointer transition-colors ${
                        settledPreferences.dimTitles ? 'bg-[#E4E4E7]' : 'bg-[#272730]'
                      }`}
                    >
                      <span
                        className={`block w-3 h-3 rounded-full bg-[#09090B] transition-transform ${
                          settledPreferences.dimTitles ? 'translate-x-3' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[#A1A1AA]">Show repo &amp; branch</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settledPreferences.showBranchMeta}
                      aria-label="Show repo and branch in settled list"
                      onClick={() =>
                        onChangeSettledPreferences({
                          showBranchMeta: !settledPreferences.showBranchMeta,
                        })
                      }
                      className={`w-7 h-4 rounded-full p-0.5 cursor-pointer transition-colors ${
                        settledPreferences.showBranchMeta ? 'bg-[#E4E4E7]' : 'bg-[#272730]'
                      }`}
                    >
                      <span
                        className={`block w-3 h-3 rounded-full bg-[#09090B] transition-transform ${
                          settledPreferences.showBranchMeta ? 'translate-x-3' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[#A1A1AA]">Sort</span>
                    <div className="flex items-center rounded-[5px] border border-[#1A1A20] bg-[#09090B] p-0.5">
                      {(
                        [
                          { id: 'recent' as const, label: 'Recent' },
                          { id: 'title' as const, label: 'A–Z' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeSettledPreferences({ sortBy: opt.id })}
                          className={`px-2 py-0.5 rounded-[4px] text-[10.5px] cursor-pointer transition-colors ${
                            settledPreferences.sortBy === opt.id
                              ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                              : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Per-Row Settled Session Settings Popover */}
          {activeSettingsRow && (
            <div
              role="dialog"
              aria-label={`Settings for ${activeSettingsRow.title}`}
              className="absolute bottom-full left-2 right-2 mb-1.5 rounded-[10px] border border-[#272730] bg-[#131317] p-2.5 shadow-2xl z-30 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#1A1A20]">
                <div className="min-w-0 flex flex-col">
                  <span className="text-[11.5px] font-medium text-[#F4F4F5] truncate">
                    {activeSettingsRow.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#6E6E77] truncate">
                    {activeSettingsRow.repo} · {activeSettingsRow.branch}
                  </span>
                </div>
                {(activeSettingsRow.settledHighlight !== undefined ||
                  activeSettingsRow.settledDimTitle !== undefined ||
                  Boolean(activeSettingsRow.settledNote)) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettledRow?.(activeSettingsRow.id, {
                        settledHighlight: undefined,
                        settledDimTitle: undefined,
                        settledNote: undefined,
                      })
                    }
                    className="px-1.5 py-0.5 rounded-[4px] hover:bg-[#1A1A20] text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] text-[#8E8E98]">Highlight</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettledRow?.(activeSettingsRow.id, {
                        settledHighlight: undefined,
                      })
                    }
                    className={`px-1.5 py-0.5 rounded-[4px] text-[10px] cursor-pointer transition-colors ${
                      activeSettingsRow.settledHighlight === undefined
                        ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                        : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                    }`}
                  >
                    Default
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {(Object.keys(SETTLED_HIGHLIGHT_STYLES) as SettledHighlightColor[]).map(
                    (colorKey) => {
                      const meta = SETTLED_HIGHLIGHT_STYLES[colorKey];
                      const active = activeSettingsRow.settledHighlight === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          aria-label={`Row highlight ${meta.label}`}
                          aria-pressed={active}
                          title={meta.label}
                          onClick={() =>
                            onUpdateSettledRow?.(activeSettingsRow.id, {
                              settledHighlight: colorKey,
                            })
                          }
                          className={`w-5 h-5 rounded-[5px] flex items-center justify-center cursor-pointer transition-all ${
                            active
                              ? 'ring-1 ring-[#F4F4F5] ring-offset-1 ring-offset-[#131317]'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: meta.swatch }}
                        />
                      );
                    },
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#8E8E98]">Note</span>
                <input
                  type="text"
                  value={activeSettingsRow.settledNote ?? ''}
                  onChange={(e) =>
                    onUpdateSettledRow?.(activeSettingsRow.id, {
                      settledNote: e.target.value.slice(0, 48),
                    })
                  }
                  placeholder="Optional note (e.g. Merged)..."
                  aria-label={`Note for ${activeSettingsRow.title}`}
                  className="w-full h-6 px-2 rounded-[5px] border border-[#272730] focus:border-[#52525B] bg-[#09090B] text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] text-[#8E8E98]">Tags</span>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const normalized = normalizeSessionTag(rowTagDraft);
                    if (!normalized) return;
                    if (!settledPreferences.tags.includes(normalized)) {
                      onChangeSettledPreferences({
                        tags: [...settledPreferences.tags, normalized],
                      });
                    }
                    if (!(activeSettingsRow.tags ?? []).includes(normalized)) {
                      onToggleThreadTag?.(activeSettingsRow.id, normalized);
                    }
                    setRowTagDraft('');
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={rowTagDraft}
                    onChange={(e) => setRowTagDraft(e.target.value)}
                    placeholder="Tag this session..."
                    aria-label={`Add tag to ${activeSettingsRow.title}`}
                    className="flex-1 min-w-0 h-6 px-2 rounded-[5px] border border-[#272730] focus:border-[#52525B] bg-[#09090B] font-mono text-[10.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!normalizeSessionTag(rowTagDraft)}
                    className="h-6 px-2 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[10.5px] font-medium text-[#F4F4F5] cursor-pointer disabled:cursor-default shrink-0"
                  >
                    Add
                  </button>
                </form>

                {rowSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] text-[#6E6E77] mr-0.5">Suggested:</span>
                    {rowSuggestions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          if (!settledPreferences.tags.includes(tag)) {
                            onChangeSettledPreferences({
                              tags: [...settledPreferences.tags, tag],
                            });
                          }
                          if (!(activeSettingsRow.tags ?? []).includes(tag)) {
                            onToggleThreadTag?.(activeSettingsRow.id, tag);
                          }
                          setRowTagDraft('');
                        }}
                        className="h-[18px] px-1.5 rounded-[4px] border border-dashed border-[#272730] hover:border-[#52525B] bg-[#09090B] font-mono text-[9.5px] text-[#8E8E98] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                      >
                        + #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {settledPreferences.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {settledPreferences.tags.map((tag) => {
                      const assigned = (activeSettingsRow.tags ?? []).includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => onToggleThreadTag?.(activeSettingsRow.id, tag)}
                          className={`h-5 px-1.5 rounded-[4px] border font-mono text-[10px] cursor-pointer transition-colors ${
                            assigned
                              ? 'border-[#52525B] bg-[#1A1A20] text-[#E4E4E7]'
                              : 'border-[#1A1A20] bg-[#09090B] text-[#6E6E77] hover:text-[#A1A1AA]'
                          }`}
                        >
                          {assigned ? '✓ ' : '+ '}#{tag}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-[#8E8E98]">Title contrast</span>
                <div className="flex items-center rounded-[5px] border border-[#1A1A20] bg-[#09090B] p-0.5">
                  {(
                    [
                      { key: 'default', label: 'Default', val: undefined },
                      { key: 'dim', label: 'Dim', val: true },
                      { key: 'bright', label: 'Bright', val: false },
                    ] as const
                  ).map((opt) => {
                    const active = activeSettingsRow.settledDimTitle === opt.val;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          onUpdateSettledRow?.(activeSettingsRow.id, {
                            settledDimTitle: opt.val,
                          })
                        }
                        className={`px-1.5 py-0.5 rounded-[4px] text-[10px] cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                            : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#1A1A20] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onToggleSettled(activeSettingsRow.id);
                    setRowSettingsId(null);
                  }}
                  className="h-6 px-2 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#E4E4E7] cursor-pointer transition-colors"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteThread(activeSettingsRow.id);
                    setRowSettingsId(null);
                  }}
                  className="h-6 px-2 rounded-[5px] hover:bg-[#251214] text-[11px] text-[#F0736F] cursor-pointer transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          )}

          {settledExpanded && (
            <div className="max-h-52 overflow-y-auto flex flex-col gap-0.5 pr-0.5">
              {settledRows.length === 0 ? (
                <div className="px-2.5 py-2 rounded-[7px] bg-[#131317]/60 flex items-center justify-between gap-2 text-[11px] text-[#6E6E77]">
                  <span className="truncate">
                    No settled sessions tagged #{settledPreferences.activeTagFilter}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeSettledPreferences({ activeTagFilter: null })}
                    className="text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                  >
                    Show all
                  </button>
                </div>
              ) : (
                settledRows.map((row) => {
                  const isSelected = selectedId === row.id;
                  const resolved = resolveSettledRowStyle(row, settledPreferences);
                  const highlight = SETTLED_HIGHLIGHT_STYLES[resolved.highlightColor];
                  const rowTags = row.tags ?? [];
                  const trimmedNote = row.settledNote?.trim() ?? '';
                  const isRowMenuOpen = rowSettingsId === row.id;
                  const showMetaLine =
                    settledPreferences.showBranchMeta ||
                    rowTags.length > 0 ||
                    trimmedNote.length > 0;

                  return (
                    <div
                      key={row.id}
                      onClick={() => onSelect(row.id)}
                      className={`group/settled w-full px-2.5 py-1.5 rounded-[7px] cursor-pointer flex flex-col gap-0.5 transition-colors ${
                        isSelected
                          ? highlight.selectedTint
                          : highlight.rowTint || 'hover:bg-[#131317]'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-1.5 min-w-0">
                        <span
                          className={`min-w-0 flex-1 text-[12.5px] leading-[1.35] truncate ${
                            isSelected
                              ? highlight.titleAccent
                                ? `font-medium ${highlight.titleAccent}`
                                : 'font-medium text-[#F4F4F5]'
                              : highlight.titleAccent
                                ? `${highlight.titleAccent} ${
                                    resolved.dimTitle ? 'opacity-80' : ''
                                  }`
                                : resolved.dimTitle
                                  ? 'text-[#8E8E98] group-hover/settled:text-[#D4D4D8]'
                                  : 'text-[#D4D4D8] group-hover/settled:text-[#F4F4F5]'
                          }`}
                        >
                          {row.title}
                        </span>

                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span
                            className={`font-mono text-[10px] text-[#52525B] tabular-nums ${
                              isRowMenuOpen ? 'hidden' : 'group-hover/settled:hidden'
                            }`}
                          >
                            {row.updatedLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSettledMenuOpen(false);
                              setRowTagDraft('');
                              setRowSettingsId((cur) => (cur === row.id ? null : row.id));
                            }}
                            title={`Settings for ${row.title}`}
                            aria-label={`Session settings for ${row.title}`}
                            aria-expanded={isRowMenuOpen}
                            className={`w-5 h-5 rounded-[4px] items-center justify-center cursor-pointer transition-colors ${
                              isRowMenuOpen
                                ? 'flex bg-[#1A1A20] text-[#F4F4F5]'
                                : 'hidden group-hover/settled:flex text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20]'
                            }`}
                          >
                            <svg
                              width="11"
                              height="11"
                              viewBox="0 0 14 14"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <circle cx="3" cy="7" r="1.15" />
                              <circle cx="7" cy="7" r="1.15" />
                              <circle cx="11" cy="7" r="1.15" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleSettled(row.id)}
                            title="Restore to active sessions"
                            aria-label={`Restore ${row.title}`}
                            className={`${
                              isRowMenuOpen ? 'flex' : 'hidden group-hover/settled:flex'
                            } h-5 px-1.5 rounded-[4px] hover:bg-[#1A1A20] items-center justify-center text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors`}
                          >
                            Restore
                          </button>
                        </div>
                      </div>

                      {showMetaLine && (
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#52525B] truncate">
                          {settledPreferences.showBranchMeta && (
                            <span className="truncate">
                              {row.repo} · {row.branch}
                            </span>
                          )}
                          {trimmedNote && (
                            <span className="text-[#A1A1AA] truncate">
                              {settledPreferences.showBranchMeta ? '· ' : ''}
                              {trimmedNote}
                            </span>
                          )}
                          {rowTags.map((tag, idx) => (
                            <span key={tag} className="text-[#8E8E98] shrink-0">
                              {(settledPreferences.showBranchMeta ||
                                trimmedNote.length > 0 ||
                                idx > 0) && (
                                <span aria-hidden="true" className="text-[#3F3F46] mr-1.5">
                                  ·
                                </span>
                              )}
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Single Settings entry */}
      <div className="w-full shrink-0 px-2 pb-2 pt-1">
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full h-8 px-2.5 rounded-[7px] cursor-pointer hover:bg-[#131317] flex items-center gap-2 transition-colors"
        >
          <SvgIcon name="settings" size={14} className="text-[#6E6E77]" />
          <span className="text-[12.5px] text-[#A1A1AA]">Settings</span>
        </button>
      </div>
    </aside>
  );
}
