import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveCommentTarget,
  CommitRecord,
  DiffHunk,
  RightTab,
  StreamEntry,
  ToolCallItem,
  WorkspaceSummary,
} from '../model/types';
import { getWorkspaceFilePreview, getWorkspaceFiles } from '../model/sampleData';
import {
  GitFileBadge,
  WorkspaceTreeNode,
  buildWorkspaceTree,
  collectDirectoryPaths,
  countTreeFiles,
  detectFileLanguage,
  filterTreeNodes,
  sanitizeBranchName,
  sanitizeRepoFilePath,
} from '../model/workbenchLogic';
import { DiffPanel } from './DiffPanel';
import { TerminalPane } from './TerminalPane';
import { IconName, SvgIcon } from '../components/SvgIcon';
import { highlightCodeLine } from '../components/codeHighlight';

interface RightPanelProps {
  width: number;
  activeTab: RightTab;
  workspace: WorkspaceSummary;
  entries: StreamEntry[];
  diffHunks: DiffHunk[];
  commits: CommitRecord[];
  activeComment: ActiveCommentTarget | null;
  attachedFiles: string[];
  inspectedFile: string | null;
  customFiles: Record<string, Record<string, string>>;
  onSelectInspectedFile: (file: string | null) => void;
  onSelectTab: (tab: RightTab) => void;
  onAttachFile: (file: string) => void;
  onClearAttachedFiles?: () => void;
  onSwitchBranch: (branch: string) => void;
  onCreateBranch: (branch: string) => void;
  onDeleteBranch: (branch: string) => void;
  onSaveFileContent: (filePath: string, nextContent: string, previousContent: string) => void;
  onCreateFile: (filePath: string) => void;
  onOpenComment: (target: ActiveCommentTarget) => void;
  onSubmitComment: (body: string) => void;
  onCancelComment: () => void;
  onDeleteComment: (hunkId: string, commentId: string) => void;
  onAttachComments: () => void;
  onRefreshDiff: () => void;
  onToggleStageFile: (hunkId: string) => void;
  onDiscardHunk: (hunkId: string) => void;
  onToggleStageAll: () => void;
  onCommitStaged: (message: string) => void;
  wideDiff?: boolean;
  onToggleWideDiff?: () => void;
  focusedDiffFile?: string | null;
}

const TABS: Array<{ tab: RightTab; label: string; icon: IconName }> = [
  { tab: 'tools', label: 'Workspace', icon: 'workspace' },
  { tab: 'diff', label: 'Diff', icon: 'diff' },
  { tab: 'terminal', label: 'Terminal', icon: 'terminal' },
];

export function RightPanel({
  width,
  activeTab,
  workspace,
  entries,
  diffHunks,
  commits,
  activeComment,
  attachedFiles,
  inspectedFile,
  customFiles,
  onSelectInspectedFile,
  onSelectTab,
  onAttachFile,
  onClearAttachedFiles,
  onSwitchBranch,
  onCreateBranch,
  onDeleteBranch,
  onSaveFileContent,
  onCreateFile,
  onOpenComment,
  onSubmitComment,
  onCancelComment,
  onDeleteComment,
  onAttachComments,
  onRefreshDiff,
  onToggleStageFile,
  onDiscardHunk,
  onToggleStageAll,
  onCommitStaged,
  wideDiff = false,
  onToggleWideDiff,
  focusedDiffFile,
}: RightPanelProps) {
  const [internalFocusedFilePath, setInternalFocusedFilePath] = useState<string | null>(null);
  const [prevFocusedProp, setPrevFocusedProp] = useState<string | null | undefined>(focusedDiffFile);
  const [diffViewMode, setDiffViewMode] = useState<'working' | 'compare'>('working');

  if (focusedDiffFile !== prevFocusedProp) {
    setPrevFocusedProp(focusedDiffFile);
    setInternalFocusedFilePath(focusedDiffFile ?? null);
    if (focusedDiffFile) {
      setDiffViewMode('working');
    }
  }

  const focusedFilePath = internalFocusedFilePath;
  const setFocusedFilePath = setInternalFocusedFilePath;
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [newBranchInput, setNewBranchInput] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [collapsedDirs, setCollapsedDirs] = useState<Record<string, boolean>>({});
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [editingFilePath, setEditingFilePath] = useState<string | null>(null);
  const [editorDraft, setEditorDraft] = useState('');
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileInput, setNewFileInput] = useState('');
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const fileFilterInputRef = useRef<HTMLInputElement>(null);

  const isNarrow = width < 360;
  const isVeryNarrow = width < 310;

  useEffect(() => {
    if (!branchMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBranchMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [branchMenuOpen]);

  let addedCount = 0;
  let deletedCount = 0;
  for (const hunk of diffHunks) {
    for (const line of hunk.lines) {
      if (line.kind === 'add') addedCount += 1;
      if (line.kind === 'delete') deletedCount += 1;
    }
  }

  const sessionTools: ToolCallItem[] = [];
  for (const entry of entries) {
    if (entry.kind === 'tool-call') {
      sessionTools.push(entry.item);
    }
  }

  const repoFiles = useMemo(() => {
    const baseFiles = getWorkspaceFiles(workspace.repo, customFiles);
    const merged = new Set(baseFiles);
    for (const hunk of diffHunks) {
      merged.add(hunk.filePath);
    }
    return Array.from(merged);
  }, [workspace.repo, customFiles, diffHunks]);

  const gitStateByPath = useMemo(() => {
    const map = new Map<string, GitFileBadge>();
    for (const hunk of diffHunks) {
      const existing = map.get(hunk.filePath);
      const next: GitFileBadge = hunk.staged ? 'S' : 'M';
      if (existing === 'M') continue;
      map.set(hunk.filePath, next);
    }
    return map;
  }, [diffHunks]);

  const fullTree = useMemo(
    () => buildWorkspaceTree(repoFiles, gitStateByPath),
    [repoFiles, gitStateByPath],
  );

  const allDirPaths = useMemo(() => collectDirectoryPaths(fullTree), [fullTree]);
  const allDirsCollapsed =
    allDirPaths.length > 0 &&
    allDirPaths.every((dir) => Boolean(collapsedDirs[`${workspace.repo}:${dir}`]));

  const isFiltering = fileFilter.trim().length > 0;
  const visibleTree = useMemo(
    () => filterTreeNodes(fullTree, fileFilter),
    [fullTree, fileFilter],
  );
  const visibleFileCount = useMemo(() => countTreeFiles(visibleTree), [visibleTree]);

  const previewSource = inspectedFile
    ? getWorkspaceFilePreview(inspectedFile, workspace.repo, customFiles)
    : '';
  const previewAttached = inspectedFile ? attachedFiles.includes(inspectedFile) : false;
  const isEditingCurrentFile = Boolean(inspectedFile && editingFilePath === inspectedFile);

  const clearFocusedFilePath = useCallback(() => {
    setFocusedFilePath(null);
  }, [setFocusedFilePath]);

  const handleBranchCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeBranchName(newBranchInput);
    if (!cleaned) return;
    if (workspace.branches.includes(cleaned)) {
      onSwitchBranch(cleaned);
    } else {
      onCreateBranch(cleaned);
    }
    setNewBranchInput('');
    setBranchMenuOpen(false);
  };

  const handleNewFileSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRepoFilePath(newFileInput);
    if (!cleaned) return;
    onCreateFile(cleaned);
    setNewFileInput('');
    setCreatingFile(false);
    setEditingFilePath(cleaned);
    setEditorDraft(getWorkspaceFilePreview(cleaned, workspace.repo, customFiles));
    onSelectInspectedFile(cleaned);
  };

  const toggleDir = (dirPath: string) => {
    const key = `${workspace.repo}:${dirPath}`;
    setCollapsedDirs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAllDirs = () => {
    const nextState = !allDirsCollapsed;
    setCollapsedDirs((prev) => {
      const updated = { ...prev };
      for (const dir of allDirPaths) {
        updated[`${workspace.repo}:${dir}`] = nextState;
      }
      return updated;
    });
  };

  const renderTreeNodes = (nodes: WorkspaceTreeNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.kind === 'dir') {
        const key = `${workspace.repo}:${node.path}`;
        const isCollapsed = !isFiltering && Boolean(collapsedDirs[key]);
        return (
          <div key={node.path} className="flex flex-col">
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${6 + depth * 12}px` }}
              className="w-full h-[26px] pr-1.5 rounded-[5px] hover:bg-[#131317] flex items-center justify-between gap-2 cursor-pointer text-left transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <SvgIcon
                  name="chevron-right"
                  size={10}
                  className={`text-[#6E6E77] transition-transform duration-150 ${
                    isCollapsed ? '' : 'rotate-90'
                  }`}
                />
                <span className="font-mono text-[11.5px] text-[#D4D4D8] truncate">
                  {node.name}/
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {node.gitState && isCollapsed && (
                  <span
                    title={
                      node.gitState === 'S'
                        ? 'Contains staged changes'
                        : 'Contains modified files'
                    }
                    className={`font-mono text-[10px] font-medium ${
                      node.gitState === 'S' ? 'text-[#7FE0A3]' : 'text-[#E8B34B]'
                    }`}
                  >
                    {node.gitState}
                  </span>
                )}
                <span className="font-mono text-[10px] text-[#52525B] tabular-nums">
                  {node.fileCount}
                </span>
              </div>
            </button>
            {!isCollapsed && (
              <div className="flex flex-col">{renderTreeNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const isAttached = attachedFiles.includes(node.path);
      return (
        <div
          key={node.path}
          style={{ paddingLeft: `${18 + depth * 12}px` }}
          className="group/tree-file w-full h-[26px] pr-1 rounded-[5px] hover:bg-[#131317] flex items-center justify-between gap-2 transition-colors"
        >
          <button
            type="button"
            onClick={() => {
              setEditingFilePath(null);
              onSelectInspectedFile(node.path);
            }}
            title={`Inspect ${node.path}`}
            className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
          >
            <span
              className={`font-mono text-[11.5px] truncate transition-colors ${
                node.gitState === 'S'
                  ? 'text-[#D6F5E1] group-hover/tree-file:text-[#F4F4F5]'
                  : node.gitState === 'M'
                    ? 'text-[#F4E3BC] group-hover/tree-file:text-[#F4F4F5]'
                    : 'text-[#A1A1AA] group-hover/tree-file:text-[#F4F4F5]'
              }`}
            >
              {node.name}
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {node.gitState && (
              <span
                title={node.gitState === 'S' ? 'Staged' : 'Modified'}
                className={`font-mono text-[10.5px] font-medium ${
                  node.gitState === 'S' ? 'text-[#7FE0A3]' : 'text-[#E8B34B]'
                }`}
              >
                {node.gitState}
              </span>
            )}
            <button
              type="button"
              onClick={() => onAttachFile(node.path)}
              title={isAttached ? 'Remove from prompt' : 'Attach @file to prompt'}
              aria-label={isAttached ? `Detach ${node.path}` : `Attach ${node.path}`}
              className="w-5 h-5 rounded-[4px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer shrink-0 transition-colors"
            >
              <SvgIcon
                name={isAttached ? 'check' : 'attach'}
                size={11}
                className={isAttached ? 'text-[#E4E4E7]' : undefined}
              />
            </button>
          </div>
        </div>
      );
    });

  return (
    <aside
      style={{ width }}
      className="h-full shrink-0 flex min-w-0 rounded-[12px] border border-[#1A1A20] bg-[#0D0D10] overflow-hidden"
    >
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Flat underline tabs */}
        <div
          className={`w-full h-[40px] shrink-0 border-b border-[#1A1A20] flex items-center justify-between gap-1.5 ${
            isNarrow ? 'px-2.5' : 'px-3.5'
          }`}
        >
          <div
            className={`h-full flex-1 min-w-0 flex items-stretch overflow-x-auto no-scrollbar ${
              isVeryNarrow ? 'gap-2.5' : isNarrow ? 'gap-3' : 'gap-4'
            }`}
          >
            {TABS.map(({ tab, label, icon }) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onSelectTab(tab)}
                  className={`relative h-full flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isNarrow ? 'text-[11.5px]' : 'text-[12px]'
                  } ${
                    isActive
                      ? 'text-[#F4F4F5] font-medium'
                      : 'text-[#6E6E77] hover:text-[#A1A1AA]'
                  }`}
                >
                  <SvgIcon name={icon} size={12} />
                  <span>{label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F4F4F5] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {activeTab === 'diff' && onToggleWideDiff && (
            <button
              type="button"
              onClick={onToggleWideDiff}
              aria-pressed={wideDiff}
              aria-label={wideDiff ? 'Restore standard inspector width' : 'Widen Diff pane'}
              title={wideDiff ? 'Restore standard inspector width' : 'Widen Diff pane'}
              className={`h-6 rounded-[5px] text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 flex items-center justify-center ${
                isVeryNarrow ? 'w-6 px-0' : 'px-2'
              } ${
                wideDiff
                  ? 'bg-[#1A1A20] text-[#F4F4F5]'
                  : 'text-[#6E6E77] hover:text-[#E4E4E7] hover:bg-[#131317]'
              }`}
            >
              {isVeryNarrow ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path
                    d="M4.2 3L1.8 6l2.4 3M7.8 3l2.4 3-2.4 3"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : isNarrow ? (
                wideDiff ? 'Std' : 'Wide'
              ) : (
                wideDiff ? 'Standard' : 'Wide diff'
              )}
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 w-full">
          {activeTab === 'tools' && inspectedFile && (
            <div className="w-full h-full flex flex-col bg-[#0D0D10]">
              <div className="w-full h-9 shrink-0 px-2.5 border-b border-[#1A1A20] bg-[#09090B]/60 flex items-center justify-between gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingFilePath(null);
                    onSelectInspectedFile(null);
                  }}
                  className="px-1.5 py-1 -ml-1 rounded-[5px] hover:bg-[#1A1A20] flex items-center gap-1 text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors shrink-0"
                >
                  <SvgIcon name="chevron-right" size={11} className="rotate-180" />
                  <span>Files</span>
                </button>
                <span
                  title={inspectedFile}
                  className="font-mono text-[11px] text-[#E4E4E7] truncate min-w-0 flex-1"
                >
                  {inspectedFile}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {isEditingCurrentFile ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingFilePath(null)}
                        className="h-6 px-2 rounded-[5px] hover:bg-[#1A1A20] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveFileContent(inspectedFile, editorDraft, previewSource);
                          setEditingFilePath(null);
                        }}
                        className="h-6 px-2 rounded-[5px] bg-[#E4E4E7] hover:opacity-90 text-[11px] font-medium text-[#09090B] cursor-pointer"
                      >
                        Save
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditorDraft(previewSource);
                          setEditingFilePath(inspectedFile);
                        }}
                        title="Edit file and generate diff"
                        className="h-6 px-2 rounded-[5px] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onAttachFile(inspectedFile)}
                        title={previewAttached ? 'Attached to prompt' : 'Attach @file'}
                        className="h-6 px-2 rounded-[5px] bg-[#131317] hover:bg-[#1A1A20] flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                      >
                        <SvgIcon
                          name={previewAttached ? 'check' : 'attach'}
                          size={11}
                          className={previewAttached ? 'text-[#E4E4E7]' : undefined}
                        />
                        <span>{previewAttached ? (isVeryNarrow ? 'Added' : 'Attached') : '@file'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(previewSource).catch(() => {});
                          setCopiedPreview(true);
                          window.setTimeout(() => setCopiedPreview(false), 1400);
                        }}
                        title="Copy file contents"
                        aria-label="Copy file contents"
                        className="w-6 h-6 rounded-[5px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                      >
                        <SvgIcon
                          name={copiedPreview ? 'check' : 'copy'}
                          size={11}
                          className={copiedPreview ? 'text-[#E4E4E7]' : undefined}
                        />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="px-3 py-1 border-b border-[#1A1A20] bg-[#0D0D10] flex items-center justify-between font-mono text-[10.5px] text-[#6E6E77]">
                <span>{detectFileLanguage(inspectedFile)}</span>
                <span className="tabular-nums">
                  {(isEditingCurrentFile ? editorDraft : previewSource).split('\n').length} lines
                </span>
              </div>

              {isEditingCurrentFile ? (
                <textarea
                  autoFocus
                  value={editorDraft}
                  onChange={(e) => setEditorDraft(e.target.value)}
                  aria-label={`Edit ${inspectedFile}`}
                  className="flex-1 min-h-0 w-full p-3 bg-[#09090B] font-mono text-[11.5px] leading-[1.5] text-[#F4F4F5] outline-none resize-none"
                />
              ) : (
                <div className="flex-1 min-h-0 overflow-auto py-2">
                  {previewSource.split('\n').map((line, idx) => (
                    <div
                      key={idx}
                      className="px-3 flex items-start gap-3 font-mono text-[11.5px] leading-[1.5] hover:bg-[#131317]"
                    >
                      <span className="w-6 shrink-0 text-right text-[#52525B] select-none tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="flex-1 whitespace-pre select-text">
                        {highlightCodeLine(line)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'tools' && !inspectedFile && (
            <div
              className={`w-full h-full overflow-y-auto flex flex-col gap-4 ${
                isNarrow ? 'px-2.5 py-2.5' : 'px-3.5 py-3'
              }`}
            >
              {/* Section 1: Minimal Repo & Branch Header */}
              <div className="w-full pb-2.5 border-b border-[#18181E] flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1 min-w-0 flex-1">
                  <SvgIcon
                    name="workspace"
                    size={12}
                    className="text-[#71717A] shrink-0 mr-0.5"
                  />
                  <span
                    className="font-medium text-[12px] text-[#E4E4E7] truncate min-w-0 max-w-[92px] shrink"
                    title={workspace.repo}
                  >
                    {workspace.repo}
                  </span>
                  <span
                    className="text-[#3F3F46] text-[11px] shrink-0 select-none"
                    aria-hidden="true"
                  >
                    /
                  </span>

                  <div ref={branchMenuRef} className="relative min-w-0 flex-1 flex items-center">
                    <button
                      type="button"
                      aria-label="Active session branch"
                      onClick={() => setBranchMenuOpen((open) => !open)}
                      title={workspace.branch}
                      className="max-w-full min-w-0 h-6 px-1.5 rounded-[5px] hover:bg-[#15151B] inline-flex items-center gap-1 cursor-pointer transition-colors text-[#A1A1AA] hover:text-[#F4F4F5] overflow-hidden"
                    >
                      <span className="font-mono text-[11.5px] truncate min-w-0">
                        {workspace.branch}
                      </span>
                      <SvgIcon
                        name="chevron-down"
                        size={9}
                        className="text-[#52525B] shrink-0"
                      />
                    </button>

                    {branchMenuOpen && (
                      <div className="absolute top-full left-0 mt-1.5 w-56 rounded-[8px] border border-[#272732] bg-[#121217] pt-1 shadow-2xl z-50 overflow-hidden">
                        <div className="px-2 py-1 text-[10px] font-medium text-[#71717A] uppercase tracking-wider">
                          Switch branch
                        </div>
                        <div className="max-h-40 overflow-y-auto py-0.5 no-scrollbar">
                          {workspace.branches.map((branchName) => {
                            const active = branchName === workspace.branch;
                            const canDelete =
                              !active &&
                              branchName !== 'main' &&
                              workspace.branches.length > 1;
                            return (
                              <div
                                key={branchName}
                                className="group/rb flex items-center justify-between gap-1 px-1.5 hover:bg-[#1A1A22] transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSwitchBranch(branchName);
                                    setBranchMenuOpen(false);
                                  }}
                                  className="flex-1 min-w-0 px-1.5 py-1 flex items-center justify-between gap-2 text-left cursor-pointer"
                                >
                                  <span
                                    className="font-mono text-[11px] truncate"
                                    style={{ color: active ? '#F4F4F5' : '#A1A1AA' }}
                                  >
                                    {branchName}
                                  </span>
                                  {active && (
                                    <SvgIcon
                                      name="check"
                                      size={10}
                                      className="text-[#E4E4E7] shrink-0"
                                    />
                                  )}
                                </button>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteBranch(branchName)}
                                    title={`Delete branch ${branchName}`}
                                    aria-label={`Delete branch ${branchName}`}
                                    className="w-4 h-4 rounded-[3px] opacity-0 group-hover/rb:opacity-100 hover:bg-[#251214] text-[#6E6E77] hover:text-[#F09A9E] flex items-center justify-center cursor-pointer text-[10px] shrink-0"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <form
                          onSubmit={handleBranchCreateSubmit}
                          className="p-1.5 border-t border-[#1E1E26] bg-[#0E0E12] flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={newBranchInput}
                            onChange={(e) => setNewBranchInput(e.target.value)}
                            placeholder="New branch..."
                            aria-label="New branch name"
                            className="flex-1 min-w-0 h-6 px-2 rounded-[5px] border border-[#272732] bg-[#16161D] text-[11px] font-mono text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none focus:border-[#71717A]"
                          />
                          <button
                            type="submit"
                            disabled={!newBranchInput.trim()}
                            className="h-6 px-2 rounded-[5px] bg-[#22222C] hover:bg-[#2C2C38] disabled:opacity-40 text-[11px] font-medium text-[#F4F4F5] cursor-pointer disabled:cursor-default transition-colors shrink-0"
                          >
                            Create
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>

                {(addedCount > 0 || deletedCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDiffViewMode('working');
                      onSelectTab('diff');
                    }}
                    title="Open Diff"
                    className="h-6 px-1.5 rounded-[5px] hover:bg-[#15151B] font-mono text-[11px] tabular-nums flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                  >
                    <span className="text-[#5FD08A]">+{addedCount}</span>
                    <span className="text-[#F0736F]">-{deletedCount}</span>
                  </button>
                )}
              </div>

              {/* Section 2: Collapsible Workspace Tree + Search Filter + Create File */}
              <div className="flex flex-col gap-2 pb-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-medium text-[#71717A] truncate">
                      Workspace files
                    </span>
                    <span className="font-mono text-[10.5px] text-[#52525B] tabular-nums shrink-0">
                      {isFiltering ? `${visibleFileCount}/${repoFiles.length}` : repoFiles.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {attachedFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onClearAttachedFiles) {
                            onClearAttachedFiles();
                          } else {
                            for (const file of attachedFiles) onAttachFile(file);
                          }
                        }}
                        title="Detach all @file prompt attachments"
                        className="px-1 py-0.5 rounded-[4px] hover:bg-[#15151B] text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Detach ({attachedFiles.length})
                      </button>
                    )}
                    {allDirPaths.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleAllDirs}
                        className="px-1 py-0.5 rounded-[4px] hover:bg-[#15151B] text-[10.5px] text-[#6E6E77] hover:text-[#D4D4D8] cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {allDirsCollapsed ? 'Expand all' : 'Collapse all'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCreatingFile((v) => !v)}
                      className="px-1 py-0.5 rounded-[4px] hover:bg-[#15151B] text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors whitespace-nowrap"
                    >
                      + New file
                    </button>
                  </div>
                </div>

                {creatingFile && (
                  <form
                    onSubmit={handleNewFileSubmit}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      autoFocus
                      type="text"
                      value={newFileInput}
                      onChange={(e) => setNewFileInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setCreatingFile(false);
                          setNewFileInput('');
                        }
                      }}
                      placeholder="src/new_module.rs"
                      aria-label="New file path"
                      className="flex-1 min-w-0 h-7 px-2 rounded-[6px] border border-[#272730] bg-[#09090B] font-mono text-[11px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!sanitizeRepoFilePath(newFileInput)}
                      className="h-7 px-2 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11px] text-[#F4F4F5] cursor-pointer disabled:cursor-default"
                    >
                      Add
                    </button>
                  </form>
                )}

                <div
                  onClick={() => fileFilterInputRef.current?.focus()}
                  className={`group/file-filter h-7 px-1.5 -mx-1.5 rounded-[6px] cursor-text flex items-center gap-1.5 transition-colors ${
                    fileFilter
                      ? 'bg-[#131317]'
                      : 'hover:bg-[#131317] focus-within:bg-[#131317]'
                  }`}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 14 14"
                    fill="none"
                    aria-hidden="true"
                    className={`shrink-0 transition-colors ${
                      fileFilter
                        ? 'text-[#A1A1AA]'
                        : 'text-[#6E6E77] group-hover/file-filter:text-[#A1A1AA] group-focus-within/file-filter:text-[#A1A1AA]'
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
                    ref={fileFilterInputRef}
                    type="text"
                    value={fileFilter}
                    onChange={(e) => setFileFilter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && fileFilter) {
                        e.stopPropagation();
                        setFileFilter('');
                      }
                    }}
                    placeholder="Filter files"
                    aria-label="Filter workspace files"
                    className="flex-1 min-w-0 bg-transparent text-[11.5px] text-[#E4E4E7] placeholder:text-[#6E6E77] focus:placeholder:text-[#52525B] focus:outline-none"
                  />
                  {fileFilter && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFileFilter('');
                        fileFilterInputRef.current?.focus();
                      }}
                      title="Clear file filter"
                      aria-label="Clear file filter"
                      className="w-4 h-4 rounded-[4px] hover:bg-[#1A1A20] flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                    >
                      <SvgIcon name="close" size={9} />
                    </button>
                  )}
                </div>

                {visibleTree.length > 0 ? (
                  <div className="flex flex-col gap-0.5 -mx-1.5">
                    {renderTreeNodes(visibleTree)}
                  </div>
                ) : (
                  <div className="py-3 px-2 rounded-[6px] bg-[#131317]/40 flex items-center justify-between gap-2 text-[11.5px] text-[#6E6E77]">
                    <span className="truncate">No files match &ldquo;{fileFilter}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => setFileFilter('')}
                      className="text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {/* Section 4: Live Session Activity (shown when active) */}
              {sessionTools.length > 0 && (
                <div className="flex flex-col gap-1.5 pb-2">
                  <span className="text-[11.5px] text-[#6E6E77]">Session activity</span>
                  <div className="flex flex-col gap-0.5">
                    {sessionTools.slice(-6).reverse().map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          if (tool.toolName === 'bash') {
                            onSelectTab('terminal');
                          } else {
                            setEditingFilePath(null);
                            onSelectInspectedFile(tool.targetPath);
                          }
                        }}
                        className="w-full h-7 px-1.5 -mx-1.5 rounded-[6px] hover:bg-[#131317] flex items-center justify-between gap-2 cursor-pointer text-left transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="font-mono text-[11px] text-[#A1A1AA] shrink-0">
                            {tool.toolName}
                          </span>
                          <span className="font-mono text-[11px] text-[#6E6E77] truncate">
                            {tool.targetPath}
                          </span>
                        </div>
                        <span
                          className="font-mono text-[10.5px] shrink-0"
                          style={{
                            color:
                              tool.status === 'running'
                                ? '#E8B34B'
                                : tool.status === 'error'
                                  ? '#F0736F'
                                  : '#52525B',
                          }}
                        >
                          {tool.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'diff' && (
            <DiffPanel
              repo={workspace.repo}
              currentBranch={workspace.branch}
              branches={workspace.branches}
              hunks={diffHunks}
              commits={commits}
              activeComment={activeComment}
              focusedFilePath={focusedFilePath}
              onClearFocusedFile={clearFocusedFilePath}
              viewMode={diffViewMode}
              onChangeViewMode={setDiffViewMode}
              onOpenComment={onOpenComment}
              onSubmitComment={onSubmitComment}
              onCancelComment={onCancelComment}
              onDeleteComment={onDeleteComment}
              onAttachComments={onAttachComments}
              onRefresh={onRefreshDiff}
              onToggleStageFile={onToggleStageFile}
              onDiscardHunk={onDiscardHunk}
              onToggleStageAll={onToggleStageAll}
              onCommitStaged={onCommitStaged}
            />
          )}

          {activeTab === 'terminal' && <TerminalPane />}
        </div>
      </div>
    </aside>
  );
}
