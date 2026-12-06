import { useEffect, useRef, useState } from 'react';
import { ThreadRow } from '../model/types';
import { SvgIcon } from '../components/SvgIcon';
import { GitBranchGlyph } from '../components/HarnessIcons';

import { sanitizeBranchName } from '../model/workbenchLogic';

interface ThreadRowWidgetProps {
  row: ThreadRow;
  repoBranches: string[];
  selected: boolean;
  renaming: boolean;
  onSelect: (id: string) => void;
  onStartRename: (id: string) => void;
  onCommitRename: (id: string, title: string) => void;
  onCancelRename: () => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onToggleSettled: (id: string) => void;
  onTogglePin: (id: string) => void;
  onSwitchBranch: (threadId: string, branch: string) => void;
  onCreateBranch: (threadId: string, repo: string, branchName: string) => void;
  onDeleteBranch: (repo: string, branchName: string) => void;
}

function PinGlyph({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <path
        d="M10.5 2.5L13.5 5.5L11 8L11.5 11.5L8.5 8.5L4.5 12.5L3.5 11.5L7.5 7.5L4.5 4.5L8 5L10.5 2.5Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
        fill={filled ? 'currentColor' : 'none'}
      />
    </svg>
  );
}

function MoreDotsGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" className="shrink-0">
      <circle cx="3.5" cy="8" r="1.2" />
      <circle cx="8" cy="8" r="1.2" />
      <circle cx="12.5" cy="8" r="1.2" />
    </svg>
  );
}

export function ThreadRowWidget({
  row,
  repoBranches,
  selected,
  renaming,
  onSelect,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onDelete,
  onDuplicate,
  onToggleSettled,
  onTogglePin,
  onSwitchBranch,
  onCreateBranch,
  onDeleteBranch,
}: ThreadRowWidgetProps) {
  const [draft, setDraft] = useState(row.title);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [newBranchDraft, setNewBranchDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (renaming) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [renaming]);

  useEffect(() => {
    if (!branchMenuOpen && !actionMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (branchMenuOpen && branchMenuRef.current && !branchMenuRef.current.contains(target)) {
        setBranchMenuOpen(false);
      }
      if (actionMenuOpen && actionMenuRef.current && !actionMenuRef.current.contains(target)) {
        setActionMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBranchMenuOpen(false);
        setActionMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [branchMenuOpen, actionMenuOpen]);

  const isWorking = row.hasRunningTool || row.isThinking || row.state === 'working';
  const isSettled = row.state === 'settled' || row.state === 'snoozed';
  const isPinned = row.state === 'pinned';

  const branchChoices = Array.from(
    new Set([...(repoBranches ?? []), ...(row.branches ?? []), row.branch].filter(Boolean)),
  );

  const submitNewBranch = () => {
    const cleaned = sanitizeBranchName(newBranchDraft);
    if (!cleaned) return;
    onCreateBranch(row.id, row.repo, cleaned);
    setNewBranchDraft('');
    setBranchMenuOpen(false);
  };

  return (
    <div
      onClick={() => {
        if (!renaming) onSelect(row.id);
      }}
      onContextMenu={(e) => {
        if (renaming) return;
        e.preventDefault();
        setBranchMenuOpen(false);
        setActionMenuOpen((open) => !open);
      }}
      onDoubleClick={() => {
        setDraft(row.title);
        onStartRename(row.id);
      }}
      className={`group relative w-full px-2.5 py-[6px] flex flex-col gap-[3px] rounded-[7px] cursor-pointer transition-colors ${
        selected ? 'bg-[#1A1A20]' : 'hover:bg-[#131317]'
      }`}
    >
      {/* Line 1: Session title + timestamp or single quiet ⋯ menu */}
      <div className="w-full h-[18px] flex items-center justify-between gap-1.5 min-w-0">
        {renaming ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onCommitRename(row.id, draft);
              } else if (e.key === 'Escape') {
                onCancelRename();
              }
            }}
            onBlur={() => onCommitRename(row.id, draft)}
            className="w-full bg-[#09090B] border border-[#272730] rounded-[4px] px-1.5 py-0.5 text-[12.5px] text-[#F4F4F5] outline-none"
          />
        ) : (
          <>
            <div className="min-w-0 flex-1 flex items-center gap-1.5">
              {isPinned && (
                <span className="text-[#A1A1AA] shrink-0" title="Pinned session">
                  <PinGlyph filled />
                </span>
              )}
              <span
                className={`min-w-0 flex-1 text-[13px] leading-[18px] truncate ${
                  selected
                    ? 'font-medium text-[#F4F4F5]'
                    : isSettled
                      ? 'font-normal text-[#6E6E77]'
                      : 'font-normal text-[#D4D4D8]'
                }`}
              >
                {row.title}
              </span>
            </div>

            <div
              ref={actionMenuRef}
              className="relative shrink-0 flex items-center"
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              {isWorking ? (
                <span className="font-mono text-[10.5px] text-[#E8B34B]">working</span>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label="Session actions"
                    title="Session actions"
                    onClick={() => {
                      setBranchMenuOpen(false);
                      setActionMenuOpen((open) => !open);
                    }}
                    className={`w-5 h-5 rounded-[5px] hover:bg-[#272730] items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors ${
                      actionMenuOpen ? 'flex bg-[#272730] text-[#F4F4F5]' : 'hidden group-hover:flex'
                    }`}
                  >
                    <MoreDotsGlyph />
                  </button>
                  <span
                    className={`text-[11px] text-[#6E6E77] tabular-nums ${
                      actionMenuOpen ? 'hidden' : 'group-hover:hidden'
                    }`}
                  >
                    {row.updatedLabel}
                  </span>
                </>
              )}

              {actionMenuOpen && (
                <div className="absolute top-full right-0 mt-1 w-40 rounded-[9px] border border-[#272730] bg-[#131317] py-1 shadow-2xl z-40 flex flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      setActionMenuOpen(false);
                      setDraft(row.title);
                      onStartRename(row.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#1A1A20] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                  >
                    Rename
                  </button>

                  {!isSettled && (
                    <button
                      type="button"
                      onClick={() => {
                        setActionMenuOpen(false);
                        onTogglePin(row.id);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#1A1A20] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                    >
                      {isPinned ? 'Unpin session' : 'Pin to top'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActionMenuOpen(false);
                      onDuplicate(row.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#1A1A20] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                  >
                    Duplicate session
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(row.branch).catch(() => {});
                      setActionMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#1A1A20] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                  >
                    Copy branch name
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActionMenuOpen(false);
                      onToggleSettled(row.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#1A1A20] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                  >
                    {isSettled ? 'Restore session' : 'Mark settled'}
                  </button>

                  <div className="my-1 border-t border-[#1A1A20]" />

                  <button
                    type="button"
                    onClick={() => {
                      setActionMenuOpen(false);
                      onDelete(row.id);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#F0736F] hover:bg-[#251214] cursor-pointer transition-colors"
                  >
                    Delete session
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Line 2: Inline Branch Switcher */}
      {!renaming && (
        <div
          ref={branchMenuRef}
          className="relative flex items-center min-w-0"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setActionMenuOpen(false);
              setBranchMenuOpen((open) => !open);
            }}
            title={`Switch branch (${branchChoices.length} active)`}
            className={`max-w-full h-[16px] px-1 -ml-1 rounded-[4px] flex items-center gap-1.5 cursor-pointer transition-colors ${
              branchMenuOpen
                ? 'bg-[#272730] text-[#F4F4F5]'
                : 'text-[#6E6E77] hover:bg-[#1A1A20] hover:text-[#A1A1AA]'
            }`}
          >
            <GitBranchGlyph size={11} />
            <span className="font-mono text-[11px] leading-[16px] truncate">{row.branch}</span>
            <SvgIcon
              name="chevron-down"
              size={9}
              className={`transition-opacity shrink-0 ${
                branchMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-75'
              }`}
            />
          </button>

          {branchMenuOpen && (
            <div className="absolute top-full left-0 mt-1 w-52 rounded-[9px] border border-[#272730] bg-[#131317] py-1 shadow-2xl z-30 flex flex-col">
              <div className="px-2.5 py-1 flex items-center justify-between border-b border-[#1A1A20]">
                <span className="text-[10.5px] text-[#6E6E77] truncate">{row.repo} branches</span>
                <span className="font-mono text-[10px] text-[#52525B] tabular-nums">
                  {branchChoices.length}
                </span>
              </div>

              <div className="max-h-36 overflow-y-auto py-0.5">
                {branchChoices.map((branchName) => {
                  const active = branchName === row.branch;
                  const canDelete = !active && branchName !== 'main';
                  return (
                    <div
                      key={branchName}
                      className="group/branch-item w-full px-2.5 py-1 flex items-center justify-between gap-1.5 hover:bg-[#1A1A20] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSwitchBranch(row.id, branchName);
                          setBranchMenuOpen(false);
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span
                          className="font-mono text-[11px] truncate"
                          style={{ color: active ? '#F4F4F5' : '#A1A1AA' }}
                        >
                          {branchName}
                        </span>
                        {active && (
                          <SvgIcon name="check" size={11} className="text-[#E4E4E7] shrink-0" />
                        )}
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteBranch(row.repo, branchName)}
                          title={`Delete branch ${branchName}`}
                          aria-label={`Delete branch ${branchName}`}
                          className="w-4 h-4 rounded-[3px] opacity-0 group-hover/branch-item:opacity-100 hover:bg-[#251214] flex items-center justify-center text-[#6E6E77] hover:text-[#F09A9E] cursor-pointer shrink-0 transition-opacity"
                        >
                          <SvgIcon name="close" size={9} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="px-2 pt-1 mt-0.5 border-t border-[#1A1A20] flex items-center gap-1">
                <input
                  value={newBranchDraft}
                  onChange={(e) => setNewBranchDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitNewBranch();
                    }
                  }}
                  placeholder="New branch..."
                  className="flex-1 min-w-0 bg-[#09090B] border border-[#272730] rounded-[5px] px-2 py-1 font-mono text-[10.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#52525B]"
                />
                <button
                  type="button"
                  onClick={submitNewBranch}
                  title="Create and switch branch"
                  className="px-1.5 py-1 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[10.5px] text-[#E4E4E7] cursor-pointer shrink-0 transition-colors"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
