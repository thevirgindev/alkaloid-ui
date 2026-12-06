import { ConnectionStatus } from '../model/types';
import { getConnectionStatusMeta } from '../model/workbenchLogic';

interface ConnectionStatusIndicatorProps {
  status: ConnectionStatus;
  enabled: boolean;
  latencyMs?: number | null;
  showLabel?: boolean;
  compact?: boolean;
}

export function ConnectionStatusIndicator({
  status,
  enabled,
  latencyMs,
  showLabel = true,
  compact = false,
}: ConnectionStatusIndicatorProps) {
  const meta = getConnectionStatusMeta(status, enabled, latencyMs);
  const iconBox = compact ? 'w-4 h-4' : 'w-4.5 h-4.5';

  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      data-connection-status={meta.effective}
    >
      <span className={`relative inline-flex items-center justify-center ${iconBox}`}>
        {meta.pulseClass && (
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full ${meta.pulseClass}`}
            style={{ backgroundColor: meta.color }}
          />
        )}

        {meta.effective === 'connected' && (
          <svg
            width={compact ? 13 : 14}
            height={compact ? 13 : 14}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="relative"
            style={{ color: meta.color }}
          >
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.25" />
            <path
              d="M5.4 8.2L7.1 9.9L10.8 6.2"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {meta.effective === 'checking' && (
          <svg
            width={compact ? 13 : 14}
            height={compact ? 13 : 14}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="relative animate-spin"
            style={{ color: meta.color }}
          >
            <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
            <path
              d="M8 2.5A5.5 5.5 0 0 1 13.5 8"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        )}

        {meta.effective === 'error' && (
          <svg
            width={compact ? 13 : 14}
            height={compact ? 13 : 14}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="relative"
            style={{ color: meta.color }}
          >
            <path
              d="M8 2.3L13.8 12.6H2.2L8 2.3Z"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M8 6.4V9.1M8 10.9H8.01"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="round"
            />
          </svg>
        )}

        {(meta.effective === 'disconnected' || meta.effective === 'disabled') && (
          <svg
            width={compact ? 13 : 14}
            height={compact ? 13 : 14}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="relative"
            style={{ color: meta.color }}
          >
            <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.65" />
            <path
              d="M5.6 10.4L10.4 5.6"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>

      {showLabel && (
        <span
          className="font-mono text-[10.5px] tabular-nums"
          style={{
            color:
              meta.effective === 'connected'
                ? '#A1A1AA'
                : meta.effective === 'checking'
                  ? '#E8B34B'
                  : meta.effective === 'error'
                    ? '#F09A9E'
                    : '#6E6E77',
          }}
        >
          {meta.label}
        </span>
      )}
    </span>
  );
}
