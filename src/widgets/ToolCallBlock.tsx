import { ToolCallItem } from '../model/types';
import { IconName, SvgIcon } from '../components/SvgIcon';

interface ToolCallBlockProps {
  item: ToolCallItem;
  pulseHigh: boolean;
  onOpenDiff?: (targetPath: string) => void;
}

interface ToolVerbMeta {
  verb: string;
  runningVerb: string;
  icon: IconName;
  iconClass: string;
}

function getToolVerbMeta(toolName: string): ToolVerbMeta {
  switch (toolName) {
    case 'read_file':
      return {
        verb: 'Read',
        runningVerb: 'Reading',
        icon: 'read-file',
        iconClass: 'text-[#60A5FA]',
      };
    case 'edit_file':
      return {
        verb: 'Edited',
        runningVerb: 'Editing',
        icon: 'edit-file',
        iconClass: 'text-[#E09F67]',
      };
    case 'bash':
    case 'run_command':
      return {
        verb: 'Ran',
        runningVerb: 'Running',
        icon: 'terminal',
        iconClass: 'text-[#A78BFA]',
      };
    default:
      return {
        verb: toolName,
        runningVerb: toolName,
        icon: 'workspace',
        iconClass: 'text-[#A1A1AA]',
      };
  }
}

function getShortPathParts(
  targetPath: string,
  toolName: string,
): { folder: string; file: string } {
  if (toolName === 'bash' || toolName === 'run_command') {
    return { folder: '', file: targetPath };
  }
  const parts = targetPath.split('/').filter(Boolean);
  if (parts.length <= 1) {
    return { folder: '', file: parts[0] ?? targetPath };
  }
  return {
    folder: parts[parts.length - 2],
    file: parts[parts.length - 1],
  };
}

function parseDiffSummary(output: string): { added: string; removed: string } | null {
  const match = output.match(/(\+\d+)\s+(-\d+)/);
  if (!match) return null;
  return { added: match[1], removed: match[2] };
}

export function ToolCallBlock({ item, pulseHigh, onOpenDiff }: ToolCallBlockProps) {
  const meta = getToolVerbMeta(item.toolName);
  const shortPath = getShortPathParts(item.targetPath, item.toolName);
  const diffSummary = item.toolName === 'edit_file' ? parseDiffSummary(item.output) : null;
  const isRunning = item.status === 'running';
  const isError = item.status === 'error';

  return (
    <div className="w-full min-h-[26px] py-0.5 flex items-center gap-2 text-left">
      <SvgIcon
        name={meta.icon}
        size={12}
        className={`shrink-0 transition-opacity duration-200 ${
          isError ? 'text-[#F0736F]' : meta.iconClass
        } ${isRunning ? (pulseHigh ? 'opacity-100' : 'opacity-40') : 'opacity-85'}`}
      />

      <span className="shrink-0 text-[12px] font-medium text-[#A1A1AA]">
        {isRunning ? meta.runningVerb : meta.verb}
      </span>

      <button
        type="button"
        onClick={() => onOpenDiff?.(item.targetPath)}
        title={`Open ${item.targetPath} in Diff`}
        className="group/path min-w-0 inline-flex items-center font-mono text-[11.5px] cursor-pointer text-left truncate hover:underline decoration-[#52525B] underline-offset-2"
      >
        {shortPath.folder && (
          <span className="text-[#71717A] group-hover/path:text-[#A1A1AA] transition-colors shrink-0">
            {shortPath.folder}/
          </span>
        )}
        <span className="text-[#E4E4E7] group-hover/path:text-[#F4F4F5] transition-colors truncate">
          {shortPath.file}
        </span>
      </button>

      {diffSummary && !isRunning && (
        <span className="font-mono text-[10.5px] tabular-nums inline-flex items-center gap-1 shrink-0">
          <span className="text-[#5FD08A]">{diffSummary.added}</span>
          <span className="text-[#F0736F]">{diffSummary.removed}</span>
        </span>
      )}
    </div>
  );
}
