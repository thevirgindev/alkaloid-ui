import { PendingPermission, PermissionDecision } from '../model/types';
import { SvgIcon } from '../components/SvgIcon';

interface PermissionCardProps {
  permission: PendingPermission;
  onDecide: (id: string, decision: PermissionDecision) => void;
  docked?: boolean;
}

export function PermissionCard({
  permission,
  onDecide,
  docked = false,
}: PermissionCardProps) {
  const { request, decision } = permission;
  const target = request.rawCommand ?? request.path ?? request.url ?? '(no target)';

  if (!docked && decision !== null) {
    const label =
      decision === 'allow-once'
        ? 'Allowed once'
        : decision === 'allow-always'
          ? 'Always allowed'
          : decision === 'deny'
            ? 'Denied'
            : 'Ask';
    const color = decision === 'deny' ? '#F0736F' : '#6E6E77';

    return (
      <div className="w-full px-1.5 py-0.5 flex items-center gap-2 text-[11.5px]">
        <span className="font-mono shrink-0" style={{ color }}>
          {label}
        </span>
        <code className="font-mono text-[#6E6E77] truncate">
          {request.toolName} {target}
        </code>
      </div>
    );
  }

  return (
    <div className="w-full rounded-t-[11px] border-b border-[#1A1A20] bg-[#18181E] px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex items-center gap-2 min-w-[160px] flex-1">
        <SvgIcon name="terminal" size={12} className="text-[#E8B34B] shrink-0" />
        <span className="font-mono text-[11.5px] text-[#A1A1AA] shrink-0">
          {request.toolName}
        </span>
        <code className="font-mono text-[12px] text-[#F4F4F5] truncate">{target}</code>
      </div>

      {decision === null && (
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => onDecide(permission.id, 'allow-once')}
            className="h-[26px] px-2.5 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 cursor-pointer text-[11.5px] font-medium text-[#09090B] transition-opacity whitespace-nowrap"
          >
            Allow once
          </button>
          <button
            type="button"
            onClick={() => onDecide(permission.id, 'allow-always')}
            className="h-[26px] px-2.5 rounded-[6px] bg-[#1D1D24] hover:bg-[#25252E] border border-[#2B2B35] cursor-pointer text-[11.5px] text-[#E4E4E7] transition-colors whitespace-nowrap"
          >
            Always allow
          </button>
          <button
            type="button"
            onClick={() => onDecide(permission.id, 'deny')}
            className="h-[26px] px-2 rounded-[6px] hover:bg-[#2A1416] cursor-pointer text-[11.5px] text-[#F0736F] transition-colors whitespace-nowrap"
          >
            Deny
          </button>
        </div>
      )}
    </div>
  );
}
