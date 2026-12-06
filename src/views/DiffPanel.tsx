import { useEffect, useMemo, useRef, useState } from 'react';
import { ActiveCommentTarget, CommitRecord, DiffHunk } from '../model/types';
import { buildBranchComparisonDiff } from '../model/sampleData';
import { SvgIcon } from '../components/SvgIcon';

interface DiffPanelProps {
  repo: string;
  currentBranch: string;
  branches: string[];
  hunks: DiffHunk[];
  commits: CommitRecord[];
  activeComment: ActiveCommentTarget | null;
  focusedFilePath?: string | null;
  onClearFocusedFile?: () => void;
  viewMode: 'working' | 'compare';
  onChangeViewMode: (mode: 'working' | 'compare') => void;
  onOpenComment: (target: ActiveCommentTarget) => void;
  onSubmitComment: (body: string) => void;
  onCancelComment: () => void;
  onDeleteComment: (hunkId: string, commentId: string) => void;
  onAttachComments: () => void;
  onRefresh: () => void;
  onToggleStageFile: (hunkId: string) => void;
  onDiscardHunk?: (hunkId: string) => void;
  onToggleStageAll: () => void;
  onCommitStaged: (message: string) => void;
}

export function DiffPanel({
  repo,
  currentBranch,
  branches,
  hunks,
  commits,
  activeComment,
  focusedFilePath,
  onClearFocusedFile,
  viewMode,
  onChangeViewMode,
  onOpenComment,
  onSubmitComment,
  onCancelComment,
  onDeleteComment,
  onAttachComments,
  onToggleStageFile,
  onDiscardHunk,
  onToggleStageAll,
  onCommitStaged,
}: DiffPanelProps) {
  const [commentDraft, setCommentDraft] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [selectedBaseBranch, setSelectedBaseBranch] = useState<string>('');
  const [baseMenuOpen, setBaseMenuOpen] = useState(false);
  const [hunkFilter, setHunkFilter] = useState<'all' | 'staged' | 'unstaged'>('all');
  const [collapsedHunkIds, setCollapsedHunkIds] = useState<Record<string, boolean>>({});
  const [commitsOpen, setCommitsOpen] = useState(false);
  const baseMenuRef = useRef<HTMLDivElement>(null);
  const hunkRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!focusedFilePath) return;
    const match = hunks.find((h) => h.filePath === focusedFilePath);
    if (match) {
      const el = hunkRefs.current[match.id];
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    onClearFocusedFile?.();
  }, [focusedFilePath, hunks, onClearFocusedFile]);

  useEffect(() => {
    if (!baseMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (baseMenuRef.current && !baseMenuRef.current.contains(e.target as Node)) {
        setBaseMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBaseMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [baseMenuOpen]);

  const otherBranches = useMemo(
    () => branches.filter((b) => b !== currentBranch),
    [branches, currentBranch],
  );

  const effectiveBaseBranch =
    selectedBaseBranch && otherBranches.includes(selectedBaseBranch)
      ? selectedBaseBranch
      : (otherBranches.includes('main') ? 'main' : otherBranches[0] ?? currentBranch);

  const comparedHunks = useMemo(
    () =>
      viewMode === 'compare'
        ? buildBranchComparisonDiff(repo, effectiveBaseBranch, currentBranch)
        : [],
    [viewMode, repo, effectiveBaseBranch, currentBranch],
  );

  const workingFilteredHunks = useMemo(() => {
    if (hunkFilter === 'staged') return hunks.filter((h) => Boolean(h.staged));
    if (hunkFilter === 'unstaged') return hunks.filter((h) => !h.staged);
    return hunks;
  }, [hunks, hunkFilter]);

  const activeHunks = viewMode === 'compare' ? comparedHunks : workingFilteredHunks;

  let addedCount = 0;
  let deletedCount = 0;
  let commentCount = 0;
  let stagedCount = 0;
  for (const hunk of hunks) {
    if (hunk.staged) stagedCount += 1;
  }
  for (const hunk of activeHunks) {
    commentCount += hunk.comments.length;
    for (const line of hunk.lines) {
      if (line.kind === 'add') addedCount += 1;
      if (line.kind === 'delete') deletedCount += 1;
    }
  }
  const allStaged = hunks.length > 0 && stagedCount === hunks.length;

  const submitComment = () => {
    const trimmed = commentDraft.trim();
    if (!trimmed) return;
    onSubmitComment(trimmed);
    setCommentDraft('');
  };

  const submitCommit = () => {
    const trimmed = commitMessage.trim();
    if (!trimmed || stagedCount === 0) return;
    onCommitStaged(trimmed);
    setCommitMessage('');
  };

  const recentBranchCommits = commits.filter(
    (c) => c.repo === repo && c.branch === currentBranch,
  );

  return (
    <div className="w-full h-full bg-[#0D0D10] flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="w-full shrink-0 border-b border-[#1A1A20] flex flex-col">
        <div className="w-full h-8 px-2.5 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-3 h-full min-w-0 shrink-0">
            <div className="flex items-stretch gap-3 h-full shrink-0">
              <button
                type="button"
                onClick={() => onChangeViewMode('working')}
                className={`relative h-full flex items-center text-[11px] cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'working'
                    ? 'text-[#F4F4F5] font-medium'
                    : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                }`}
              >
                <span>Working</span>
                {viewMode === 'working' && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7] rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('compare')}
                className={`relative h-full flex items-center text-[11px] cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'compare'
                    ? 'text-[#F4F4F5] font-medium'
                    : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                }`}
              >
                <span>Compare</span>
                {viewMode === 'compare' && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7] rounded-full"
                  />
                )}
              </button>
            </div>

            {activeHunks.length > 1 && (addedCount > 0 || deletedCount > 0) && (
              <div className="flex items-center gap-1 font-mono text-[10.5px] tabular-nums shrink-0">
                <span className="text-[#5FD08A]">+{addedCount}</span>
                <span className="text-[#F0736F]">-{deletedCount}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {viewMode === 'working' && (
              <>
                {hunks.length > 0 && (
                  <button
                    type="button"
                    onClick={onToggleStageAll}
                    className="h-6 px-1.5 rounded-[4px] hover:bg-[#14141A] cursor-pointer text-[11px] text-[#71717A] hover:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
                  >
                    {allStaged ? 'Unstage all' : 'Stage all'}
                  </button>
                )}
                {commentCount > 0 && (
                  <button
                    type="button"
                    onClick={onAttachComments}
                    className="h-6 px-2 rounded-[4px] bg-[#1E1E27] hover:bg-[#272732] cursor-pointer text-[11px] font-medium text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
                  >
                    Send to prompt
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {viewMode === 'compare' && (
          <div className="w-full px-2.5 py-1.5 border-t border-[#16161C] flex items-center justify-between gap-2 min-w-0">
            {otherBranches.length === 0 ? (
              <span className="font-mono text-[11px] text-[#6E6E77]">No other branches</span>
            ) : (
              <div className="w-full flex items-center gap-1.5 min-w-0">
                <span className="text-[10.5px] text-[#6E6E77] shrink-0">Base</span>
                <div ref={baseMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    aria-label="Base branch for comparison"
                    onClick={() => setBaseMenuOpen((open) => !open)}
                    className="h-6 px-2 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] flex items-center gap-1.5 font-mono text-[11px] text-[#E4E4E7] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span className="max-w-[140px] truncate">{effectiveBaseBranch}</span>
                    <SvgIcon name="chevron-down" size={10} className="text-[#6E6E77]" />
                  </button>
                  {baseMenuOpen && (
                    <div className="absolute top-full left-0 mt-1 w-48 rounded-[8px] border border-[#272730] bg-[#131317] py-1 shadow-2xl z-30">
                      {otherBranches.map((b) => {
                        const active = b === effectiveBaseBranch;
                        return (
                          <button
                            key={b}
                            type="button"
                            onClick={() => {
                              setSelectedBaseBranch(b);
                              setBaseMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-1 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#1F1F26] text-[#F4F4F5] font-medium'
                                : 'text-[#A1A1AA] hover:bg-[#1A1A20] hover:text-[#F4F4F5]'
                            }`}
                          >
                            <span className="font-mono text-[11px] truncate">{b}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <span className="font-mono text-[11px] text-[#52525B] shrink-0">→</span>
                <span
                  title={currentBranch}
                  className="font-mono text-[11px] text-[#E4E4E7] truncate min-w-0 flex-1"
                >
                  {currentBranch}
                </span>
              </div>
            )}
          </div>
        )}

        {viewMode === 'working' && stagedCount > 0 && hunks.length > 0 && (
          <div className="w-full h-7 px-2.5 border-t border-[#16161C] flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 h-full">
              {(
                [
                  { key: 'all' as const, label: 'All', count: hunks.length },
                  {
                    key: 'unstaged' as const,
                    label: 'Unstaged',
                    count: hunks.length - stagedCount,
                  },
                  { key: 'staged' as const, label: 'Staged', count: stagedCount },
                ] as const
              ).map(({ key, label, count }) => {
                const active = hunkFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHunkFilter(key)}
                    className={`relative h-full flex items-center gap-1 text-[11px] cursor-pointer transition-colors ${
                      active
                        ? 'text-[#F4F4F5] font-medium'
                        : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-[#A1A1AA]' : 'text-[#52525B]'
                      }`}
                    >
                      {count}
                    </span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7] rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[10px] text-[#52525B] tabular-nums shrink-0">
              {activeHunks.length} {activeHunks.length === 1 ? 'file' : 'files'}
            </span>
          </div>
        )}
      </div>

      {/* Inline Commit Bar when files are staged in Working mode */}
      {viewMode === 'working' && stagedCount > 0 && (
        <div className="w-full px-3 py-2 border-b border-[#1A1A20] bg-[#0D0D10] flex items-center gap-1.5 shrink-0">
          <input
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitCommit();
              }
            }}
            placeholder={`Commit ${stagedCount} staged file${stagedCount > 1 ? 's' : ''} on ${currentBranch}...`}
            className="flex-1 min-w-0 h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] text-[11.5px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#52525B]"
          />
          <button
            type="button"
            disabled={!commitMessage.trim()}
            onClick={submitCommit}
            className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium whitespace-nowrap transition-opacity ${
              commitMessage.trim()
                ? 'bg-[#E4E4E7] text-[#09090B] cursor-pointer hover:opacity-90'
                : 'bg-[#1A1A20] text-[#52525B] cursor-default'
            }`}
          >
            Commit
          </button>
        </div>
      )}

      {/* Diff Hunks or Empty State */}
      {activeHunks.length === 0 ? (
        <div className="flex-1 w-full flex flex-col items-center justify-center gap-1.5 px-4 text-center">
          <span className="text-[13px] text-[#A1A1AA]">
            {viewMode === 'compare'
              ? otherBranches.length === 0
                ? 'Create another branch to compare'
                : `No diff between ${effectiveBaseBranch} and ${currentBranch}`
              : hunks.length > 0 && hunkFilter !== 'all'
                ? `No ${hunkFilter} changes`
                : 'No unstaged changes'}
          </span>
          <span className="text-[11.5px] text-[#6E6E77]">
            {viewMode === 'compare'
              ? 'Switch or add branches from the workspace header'
              : hunks.length > 0 && hunkFilter !== 'all'
                ? 'Switch filter back to All to inspect remaining hunks'
                : 'Edits or staged changes in this session appear here'}
          </span>
          {hunks.length > 0 && hunkFilter !== 'all' && viewMode === 'working' && (
            <button
              type="button"
              onClick={() => setHunkFilter('all')}
              className="mt-1 px-2.5 py-1 rounded-[6px] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#E4E4E7] cursor-pointer"
            >
              Show all changes
            </button>
          )}
          {recentBranchCommits.length > 0 && viewMode === 'working' && (
            <div className="mt-3 w-full max-w-[300px] rounded-[8px] border border-[#1A1A20] bg-[#09090B] p-2.5 flex flex-col gap-1 text-left">
              <span className="text-[10.5px] text-[#6E6E77]">
                Recent commits on {currentBranch}
              </span>
              {recentBranchCommits.slice(-3).reverse().map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#D4D4D8] truncate">{c.message}</span>
                  <span className="font-mono text-[10px] text-[#52525B] shrink-0 tabular-nums">
                    {c.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full overflow-y-auto flex flex-col">
          {activeHunks.map((hunk) => {
            const isCollapsed = Boolean(collapsedHunkIds[hunk.id]);
            const hunkAdds = hunk.lines.filter((l) => l.kind === 'add').length;
            const hunkDels = hunk.lines.filter((l) => l.kind === 'delete').length;
            const pathParts = hunk.filePath.split('/').filter(Boolean);
            const fileName = pathParts[pathParts.length - 1] ?? hunk.filePath;
            const folderPrefix = pathParts.length > 1 ? `${pathParts[pathParts.length - 2]}/` : '';
            return (
              <div
                key={hunk.id}
                ref={(node) => {
                  hunkRefs.current[hunk.id] = node;
                }}
                className={`w-full border-b border-[#1A1A20] last:border-b-0 flex flex-col ${
                  isCollapsed ? 'shrink-0' : 'flex-1 min-h-[140px] overflow-hidden'
                }`}
              >
                <div className="group/hunk w-full h-8 shrink-0 px-2.5 bg-[#0F0F13] border-b border-[#18181E] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedHunkIds((prev) => ({ ...prev, [hunk.id]: !prev[hunk.id] }))
                    }
                    title={hunk.filePath}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <SvgIcon
                      name={isCollapsed ? 'chevron-right' : 'chevron-down'}
                      size={10}
                      className="text-[#52525B] shrink-0"
                    />
                    <span className="flex items-baseline min-w-0 font-mono text-[11.5px]">
                      {folderPrefix && (
                        <span className="text-[#6E6E77] shrink-0">{folderPrefix}</span>
                      )}
                      <span className="font-medium text-[#F4F4F5] truncate">{fileName}</span>
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums flex items-center gap-1 shrink-0 ml-1">
                      <span className="text-[#5FD08A]">+{hunkAdds}</span>
                      <span className="text-[#F0736F]">-{hunkDels}</span>
                    </span>
                  </button>
                  {viewMode === 'working' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleStageFile(hunk.id)}
                        className={`h-5 px-1.5 rounded-[4px] cursor-pointer font-mono text-[10px] shrink-0 transition-all ${
                          hunk.staged
                            ? 'text-[#5FD08A] hover:bg-[#181820] opacity-100'
                            : 'text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#181820] opacity-0 group-hover/hunk:opacity-100 focus-visible:opacity-100'
                        }`}
                      >
                        {hunk.staged ? 'Staged' : 'Stage'}
                      </button>
                      {onDiscardHunk && (
                        <button
                          type="button"
                          onClick={() => onDiscardHunk(hunk.id)}
                          title={`Discard changes in ${hunk.filePath}`}
                          aria-label={`Discard ${hunk.filePath}`}
                          className="w-5 h-5 rounded-[4px] hover:bg-[#251214] cursor-pointer flex items-center justify-center text-[#52525B] hover:text-[#F09A9E] shrink-0 opacity-0 group-hover/hunk:opacity-100 focus-visible:opacity-100 transition-all"
                        >
                          <SvgIcon name="close" size={10} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden bg-[#0D0D10] flex flex-col">
                    {hunk.lines.map((line, lineIdx) => {
                      const lineNum = line.newLine ?? line.oldLine ?? lineIdx + 1;
                      const lineNumStr = (line.newLine ?? line.oldLine)?.toString() ?? ' ';

                      const bg =
                        line.kind === 'add'
                          ? '#0F2217'
                          : line.kind === 'delete'
                            ? '#251214'
                            : '#0D0D10';
                      const fg =
                        line.kind === 'add'
                          ? '#7FE0A3'
                          : line.kind === 'delete'
                            ? '#F09A9E'
                            : '#A1A1AA';
                      const prefix = line.kind === 'add' ? '+' : line.kind === 'delete' ? '-' : ' ';

                      const isCommenting =
                        viewMode === 'working' &&
                        activeComment?.hunkId === hunk.id &&
                        activeComment.lineIndex === lineIdx;
                      const matchingComments =
                        viewMode === 'working'
                          ? hunk.comments.filter((c) => c.lineIndex === lineIdx)
                          : [];

                      return (
                        <div
                          key={`${hunk.id}-${lineIdx}`}
                          className="w-full flex flex-col min-w-0"
                        >
                          <div className="w-full flex items-stretch" style={{ backgroundColor: bg }}>
                            <button
                              type="button"
                              disabled={viewMode === 'compare'}
                              onClick={() => {
                                if (viewMode === 'compare') return;
                                setCommentDraft('');
                                onOpenComment({
                                  hunkId: hunk.id,
                                  lineIndex: lineIdx,
                                  lineNumber: lineNum,
                                });
                              }}
                              title={viewMode === 'working' ? 'Add inline review note' : undefined}
                              className={`w-8 shrink-0 pr-1.5 py-0.5 border-r border-[#1A1A20] font-mono text-[10.5px] text-[#52525B] text-right select-none tabular-nums ${
                                viewMode === 'working'
                                  ? 'cursor-pointer hover:bg-[#1A1A20] hover:text-[#8E8E98]'
                                  : 'cursor-default'
                              }`}
                            >
                              {lineNumStr}
                            </button>
                            <span
                              className="w-3.5 shrink-0 pl-1 py-0.5 font-mono text-[11px] select-none"
                              style={{ color: fg }}
                            >
                              {prefix}
                            </span>
                            <span
                              className="flex-1 min-w-0 pr-2.5 py-0.5 font-mono text-[11.5px] leading-[1.38] whitespace-pre-wrap break-words"
                              style={{ color: fg }}
                            >
                              {line.text}
                            </span>
                          </div>

                          {matchingComments.map((comment) => (
                            <div
                              key={comment.id}
                              className="group/comment w-full px-3 py-1.5 bg-[#131317] border-y border-[#1A1A20] flex items-center justify-between gap-2"
                            >
                              <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                <span className="shrink-0 font-mono text-[11px] text-[#6E6E77] tabular-nums">
                                  L{comment.lineNumber}
                                </span>
                                <span className="text-[11.5px] text-[#F4F4F5] break-words">
                                  {comment.body}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteComment(hunk.id, comment.id)}
                                title="Delete review note"
                                className="w-5 h-5 rounded-[4px] opacity-60 hover:opacity-100 hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F0736F] cursor-pointer shrink-0 transition-all"
                              >
                                <SvgIcon name="close" size={11} />
                              </button>
                            </div>
                          ))}

                          {isCommenting && (
                            <div className="w-full px-3 py-2 bg-[#131317] border-y border-[#272730] flex items-center gap-2">
                              <input
                                autoFocus
                                value={commentDraft}
                                onChange={(e) => setCommentDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    submitComment();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setCommentDraft('');
                                    onCancelComment();
                                  }
                                }}
                                placeholder={`Review note on L${lineNum}...`}
                                className="flex-1 min-w-0 rounded-[6px] border border-[#272730] bg-[#09090B] px-2 py-1 text-[11.5px] text-[#F4F4F5] outline-none focus:border-[#52525B]"
                              />
                              <button
                                type="button"
                                onClick={submitComment}
                                className="px-2 py-1 rounded-[6px] bg-[#E4E4E7] text-[#09090B] cursor-pointer text-[11.5px] font-medium"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCommentDraft('');
                                  onCancelComment();
                                }}
                                className="px-2 py-1 rounded-[6px] border border-[#272730] bg-[#0D0D10] text-[#A1A1AA] cursor-pointer text-[11.5px]"
                              >
                                Esc
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsible recent commits drawer in Working mode */}
      {viewMode === 'working' && recentBranchCommits.length > 0 && activeHunks.length > 0 && (
        <div className="w-full shrink-0 border-t border-[#1A1A20] bg-[#09090B]/60">
          <button
            type="button"
            onClick={() => setCommitsOpen((v) => !v)}
            className="w-full h-8 px-3 flex items-center justify-between gap-2 text-[11px] text-[#6E6E77] hover:text-[#A1A1AA] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-1.5">
              <SvgIcon
                name={commitsOpen ? 'chevron-down' : 'chevron-right'}
                size={10}
              />
              <span>Recent commits on {currentBranch}</span>
            </div>
            <span className="font-mono text-[10.5px] tabular-nums">
              {recentBranchCommits.length}
            </span>
          </button>
          {commitsOpen && (
            <div className="px-3 pb-2.5 max-h-28 overflow-y-auto flex flex-col gap-1">
              {[...recentBranchCommits].reverse().map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="text-[#D4D4D8] truncate">{c.message}</span>
                  <span className="font-mono text-[10px] text-[#52525B] shrink-0 tabular-nums">
                    {c.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
