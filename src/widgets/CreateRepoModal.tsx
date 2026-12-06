import { useEffect, useState } from 'react';
import { RepoConfig } from '../model/types';
import { SvgIcon } from '../components/SvgIcon';
import { sanitizeBranchName } from '../model/workbenchLogic';

interface CreateRepoModalProps {
  existingNames: string[];
  onCreate: (repo: RepoConfig) => void;
  onClose: () => void;
}

const BRANCH_PRESETS = ['main', 'master', 'develop'] as const;

export function CreateRepoModal({
  existingNames,
  onCreate,
  onClose,
}: CreateRepoModalProps) {
  const [name, setName] = useState('');
  const [cwd, setCwd] = useState('');
  const [cwdEdited, setCwdEdited] = useState(false);
  const [defaultBranch, setDefaultBranch] = useState('main');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const cleanedName = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '');

  const duplicate = Boolean(cleanedName && existingNames.includes(cleanedName));
  const autoCwd = cleanedName ? `/workspace/${cleanedName}` : '';
  const resolvedCwd = (cwdEdited ? cwd : autoCwd).trim();
  const resolvedBranch = sanitizeBranchName(defaultBranch) || 'main';
  const canSubmit = Boolean(cleanedName && !duplicate && resolvedCwd);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onCreate({
      name: cleanedName,
      cwd: resolvedCwd,
      defaultBranch: resolvedBranch,
    });
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center px-4"
    >
      <form
        onSubmit={handleSubmit}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-[12px] border border-[#272730] bg-[#0D0D10] overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3 border-b border-[#1A1A20] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <SvgIcon name="repo-add" size={14} className="text-[#A1A1AA] shrink-0" />
            <h2 className="text-[13.5px] font-semibold text-[#F4F4F5] m-0">
              Add repository
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-6 h-6 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#6E6E77] hover:text-[#F4F4F5] transition-colors shrink-0"
          >
            <SvgIcon name="close" size={12} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="create-repo-name" className="text-[11.5px] font-medium text-[#A1A1AA]">
                Name
              </label>
              {cleanedName && cleanedName !== name.trim() && (
                <span className="font-mono text-[10.5px] text-[#6E6E77]">
                  {cleanedName}
                </span>
              )}
            </div>
            <input
              id="create-repo-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="alkaloid-core"
              className="h-8 px-2.5 rounded-[7px] border border-[#22222A] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#52525B] transition-colors"
            />
            {duplicate && (
              <span className="text-[11px] text-[#F0736F]">
                Repository &ldquo;{cleanedName}&rdquo; already exists.
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="create-repo-cwd" className="text-[11.5px] font-medium text-[#A1A1AA]">
                Path
              </label>
              {cwdEdited && autoCwd && (
                <button
                  type="button"
                  onClick={() => {
                    setCwdEdited(false);
                    setCwd('');
                  }}
                  className="text-[10.5px] text-[#6E6E77] hover:text-[#E4E4E7] cursor-pointer transition-colors"
                >
                  Reset
                </button>
              )}
            </div>
            <input
              id="create-repo-cwd"
              value={cwdEdited ? cwd : autoCwd}
              onChange={(e) => {
                setCwdEdited(true);
                setCwd(e.target.value);
              }}
              placeholder="/workspace/alkaloid-core"
              className="h-8 px-2.5 rounded-[7px] border border-[#22222A] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#52525B] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="create-repo-branch" className="text-[11.5px] font-medium text-[#A1A1AA]">
                Default branch
              </label>
              <div className="flex items-center gap-1">
                {BRANCH_PRESETS.map((preset) => {
                  const active = resolvedBranch === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDefaultBranch(preset)}
                      className={`h-5 px-1.5 rounded-[4px] font-mono text-[10px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1F1F26] text-[#F4F4F5]'
                          : 'text-[#6E6E77] hover:text-[#A1A1AA] hover:bg-[#131317]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id="create-repo-branch"
              value={defaultBranch}
              onChange={(e) => setDefaultBranch(e.target.value)}
              placeholder="main"
              className="h-8 px-2.5 rounded-[7px] border border-[#22222A] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#52525B] outline-none focus:border-[#52525B] transition-colors"
            />
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-[#1A1A20] bg-[#0B0B0E] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-2.5 rounded-[6px] border border-[#22222A] bg-[#131317] hover:bg-[#1A1A20] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className={`h-7 px-3 rounded-[6px] text-[12px] font-medium transition-colors ${
              canSubmit
                ? 'bg-[#F4F4F5] text-[#09090B] cursor-pointer hover:bg-[#E4E4E7]'
                : 'bg-[#1A1A20] text-[#52525B] cursor-default'
            }`}
          >
            Add repository
          </button>
        </div>
      </form>
    </div>
  );
}
