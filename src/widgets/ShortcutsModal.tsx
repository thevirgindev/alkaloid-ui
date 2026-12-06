import { SvgIcon } from '../components/SvgIcon';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; label: string }>;
}> = [
  {
    title: 'Navigation & Layout',
    items: [
      { keys: ['Ctrl', 'K'], label: 'Open command palette & session search' },
      { keys: ['Ctrl', 'Shift', 'E'], label: 'Toggle Blackbox environment' },
      { keys: ['Ctrl', 'B'], label: 'Toggle left sessions sidebar' },
      { keys: ['Ctrl', 'J'], label: 'Toggle right workspace inspector' },
      { keys: ['Ctrl', '/'], label: 'Show keyboard shortcuts' },
    ],
  },
  {
    title: 'Composer & Stream',
    items: [
      { keys: ['Enter'], label: 'Send message or apply suggestion' },
      { keys: ['Shift', 'Enter'], label: 'Insert newline in composer' },
      { keys: ['@'], label: 'Reference workspace file chip' },
      { keys: ['/'], label: 'Trigger slash command (/plan, /build, /run, /diff)' },
    ],
  },
  {
    title: 'Terminal & Diff',
    items: [
      { keys: ['↑', '↓'], label: 'Cycle previous terminal commands' },
      { keys: ['Ctrl', 'C'], label: 'Interrupt active shell command' },
      { keys: ['Esc'], label: 'Dismiss active popover or modal' },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center px-4"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] max-h-[82vh] overflow-y-auto rounded-[12px] border border-[#272730] bg-[#0D0D10] p-4 flex flex-col gap-4 shadow-2xl"
      >
        <div className="w-full flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#F4F4F5] m-0">Keyboard shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="w-6 h-6 rounded-[6px] hover:bg-[#1A1A20] cursor-pointer flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
          >
            <SvgIcon name="close" size={14} />
          </button>
        </div>

        <div className="flex flex-col gap-3.5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[#6E6E77]">{group.title}</span>
              <div className="rounded-[8px] border border-[#1A1A20] bg-[#09090B] divide-y divide-[#1A1A20]">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <span className="text-[12px] text-[#D4D4D8]">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded-[4px] border border-[#272730] bg-[#131317] font-mono text-[10.5px] text-[#A1A1AA]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
