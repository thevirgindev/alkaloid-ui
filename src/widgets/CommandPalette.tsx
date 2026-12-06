import { useEffect, useRef } from 'react';
import { PaletteAction } from '../model/types';

interface CommandPaletteProps {
  query: string;
  onQueryChange: (query: string) => void;
  actions: PaletteAction[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onExecute: (index: number) => void;
  onClose: () => void;
}

function actionTitle(action: PaletteAction): string {
  switch (action.type) {
    case 'switch-thread':
      return `Switch session: ${action.label}`;
    case 'open-blackbox':
      return 'Open Blackbox environment';
    case 'toggle-panel':
      return 'Toggle right panel';
    case 'toggle-sidebar':
      return 'Toggle sidebar';
    case 'focus-composer':
      return 'Focus composer';
    case 'new-thread':
      return 'New session';
    case 'new-repo':
      return 'New repository';
    case 'export-markdown':
      return 'Export session as Markdown';
    case 'open-settings':
      return 'Open settings';
    case 'toggle-token-meter':
      return 'Toggle stream token meter';
    case 'stage-all-diffs':
      return 'Stage or unstage all diff files';
    case 'show-shortcuts':
      return 'Keyboard shortcuts';
  }
}

function actionSubtitle(action: PaletteAction): string {
  switch (action.type) {
    case 'switch-thread':
      return action.detail;
    case 'open-blackbox':
      return 'Ctrl+Shift+E';
    case 'toggle-panel':
      return 'Ctrl+J';
    case 'toggle-sidebar':
      return 'Ctrl+B';
    case 'focus-composer':
      return 'Tab';
    case 'new-thread':
      return 'Create a new session';
    case 'new-repo':
      return 'Add workspace repository';
    case 'export-markdown':
      return '.md';
    case 'open-settings':
      return 'Preferences';
    case 'toggle-token-meter':
      return 'Header';
    case 'stage-all-diffs':
      return 'Git';
    case 'show-shortcuts':
      return 'Ctrl+/';
  }
}

export function CommandPalette({
  query,
  onQueryChange,
  actions,
  selectedIndex,
  onSelectIndex,
  onExecute,
  onClose,
}: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 bg-black/65 flex justify-center pt-24 px-4"
    >
      <div
        role="dialog"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] max-h-[420px] h-fit rounded-[12px] border border-[#272730] bg-[#0D0D10] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="w-full px-3.5 py-2.5 border-b border-[#1A1A20] bg-[#131317]">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (actions.length > 0) {
                  onSelectIndex((selectedIndex + 1) % actions.length);
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (actions.length > 0) {
                  onSelectIndex((selectedIndex - 1 + actions.length) % actions.length);
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (actions.length > 0) {
                  onExecute(selectedIndex);
                }
              }
            }}
            placeholder="Search sessions or commands..."
            className="w-full bg-transparent outline-none text-[13px] text-[#F4F4F5] placeholder:text-[#6E6E77]"
          />
        </div>

        <div className="w-full max-h-[340px] overflow-y-auto py-1 flex flex-col">
          {actions.length === 0 ? (
            <div className="px-4 py-3 text-[13px] text-[#6E6E77]">No matching commands</div>
          ) : (
            actions.map((action, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={`${action.type}-${idx}`}
                  type="button"
                  onMouseEnter={() => onSelectIndex(idx)}
                  onClick={() => onExecute(idx)}
                  className={`relative w-full h-[34px] px-3.5 flex items-center justify-between gap-3 cursor-pointer text-left transition-colors ${
                    isSelected ? 'bg-[#1A1A20]' : 'hover:bg-[#131317]'
                  }`}
                >
                  <span
                    className={`flex-1 min-w-0 text-[13px] truncate ${
                      isSelected ? 'font-medium text-[#F4F4F5]' : 'font-normal text-[#A1A1AA]'
                    }`}
                  >
                    {actionTitle(action)}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-[#6E6E77]">
                    {actionSubtitle(action)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
