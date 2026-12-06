import { AlkaloidAsciiArt } from '../components/AlkaloidAsciiArt';

interface EmptyStateProps {
  onNewThread: () => void;
}

export function EmptyState({ onNewThread }: EmptyStateProps) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#0D0D10] px-6">
      <div className="flex flex-col items-center gap-3">
        <AlkaloidAsciiArt />
        <p className="text-[13px] text-[#6E6E77] m-0 pt-1">
          Select a session from the sidebar or start a new one.
        </p>
        <button
          type="button"
          onClick={onNewThread}
          className="mt-1 px-3 py-1.5 rounded-[7px] bg-[#E4E4E7] hover:opacity-90 cursor-pointer text-[12.5px] font-medium text-[#09090B] transition-opacity"
        >
          New session
        </button>
      </div>
    </div>
  );
}
