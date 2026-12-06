import { useMemo, useState } from 'react';
import {
  AppNotification,
  BlackboxTab,
  LlmRecordingEntry,
  LogLevel,
  SystemLogEntry,
} from '../../model/blackboxTypes';
import { ProviderId } from '../../model/types';
import { getModelAccentColor } from '../../model/workbenchLogic';
import { ProviderGlyph } from '../../components/ProviderGlyph';

function inferProviderId(modelName: string): ProviderId {
  const lower = modelName.toLowerCase();
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower.includes('gpt') || lower.includes('codex')) return 'openai';
  if (lower.includes('gemini')) return 'google';
  if (lower.includes('qwen') || lower.includes('llama')) return 'ollama';
  return 'anthropic';
}

interface LogsTabProps {
  llmRecordings: LlmRecordingEntry[];
  logs: SystemLogEntry[];
  notifications: AppNotification[];
  onClearLogs: () => void;
  onMarkAllNotificationsRead: () => void;
  onJumpToTab: (tab: BlackboxTab) => void;
}

const LOG_LEVEL_COLORS: Record<LogLevel, string> = {
  info: '#60A5FA',
  warn: '#E8B34B',
  error: '#F0736F',
  debug: '#71717A',
};

export function LogsTab({
  llmRecordings,
  logs,
  notifications,
  onClearLogs,
  onMarkAllNotificationsRead,
  onJumpToTab,
}: LogsTabProps) {
  const [subView, setSubView] = useState<'llm' | 'system' | 'notifications'>('llm');
  const [levelFilter, setLevelFilter] = useState<'all' | LogLevel>('all');
  const [logSearch, setLogSearch] = useState('');
  const [expandedLlmId, setExpandedLlmId] = useState<string | null>(llmRecordings[0]?.id ?? null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (levelFilter !== 'all' && l.level !== levelFilter) return false;
      if (!q) return true;
      return (
        l.message.toLowerCase().includes(q) || l.source.toLowerCase().includes(q)
      );
    });
  }, [logs, levelFilter, logSearch]);

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      <div className="flex items-center justify-between gap-3 border-b border-[#1A1A20] shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSubView('llm')}
            className={`relative pb-2 text-[12px] cursor-pointer ${
              subView === 'llm' ? 'text-[#F4F4F5] font-medium' : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            LLM Recording ({llmRecordings.length})
            {subView === 'llm' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubView('system')}
            className={`relative pb-2 text-[12px] cursor-pointer ${
              subView === 'system'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            System Logs ({logs.length})
            {subView === 'system' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubView('notifications')}
            className={`relative pb-2 text-[12px] cursor-pointer flex items-center gap-1.5 ${
              subView === 'notifications'
                ? 'text-[#F4F4F5] font-medium'
                : 'text-[#6E6E77] hover:text-[#A1A1AA]'
            }`}
          >
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span className="font-mono text-[10.5px] text-[#E8B34B] tabular-nums">
                {unreadCount}
              </span>
            )}
            {subView === 'notifications' && (
              <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />
            )}
          </button>
        </div>
      </div>

      {subView === 'llm' && (
        <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
          {llmRecordings.map((rec) => {
            const expanded = expandedLlmId === rec.id;
            const providerId = inferProviderId(rec.model);
            const accent = getModelAccentColor(providerId, rec.model);
            return (
              <div key={rec.id} className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setExpandedLlmId(expanded ? null : rec.id)}
                  className="w-full px-3.5 py-2.5 hover:bg-[#131317]/60 flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderGlyph providerId={providerId} size={12} />
                    <span className="font-mono text-[11.5px]" style={{ color: accent }}>
                      {rec.model}
                    </span>
                    <span className="font-mono text-[11px] text-[#6E6E77]">{rec.taskId}</span>
                    <span className="text-[12px] text-[#D4D4D8] truncate max-w-[340px]">
                      {rec.requestSummary}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-[#71717A] tabular-nums shrink-0">
                    <span>
                      {rec.promptTokens}→{rec.completionTokens} tok
                    </span>
                    <span>{rec.latencyMs}ms</span>
                    <span>{rec.timestamp}</span>
                  </div>
                </button>
                {expanded && (
                  <div className="px-3.5 pb-3 pt-1 border-t border-[#1A1A20] bg-[#09090B]/60 flex flex-col gap-1.5 font-mono text-[11px]">
                    <div className="text-[#A1A1AA]">Request: {rec.requestSummary}</div>
                    <div className="text-[#7FE0A3]">Response: {rec.responseSummary}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subView === 'system' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as 'all' | LogLevel)}
              className="h-7 px-2 rounded-[6px] border border-[#1A1A20] bg-[#09090B] font-mono text-[11.5px] text-[#D4D4D8] outline-none"
            >
              <option value="all">All levels</option>
              <option value="info">INFO</option>
              <option value="warn">WARN</option>
              <option value="error">ERROR</option>
              <option value="debug">DEBUG</option>
            </select>
            <input
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter logs..."
              className="flex-1 min-w-[180px] h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <button
              type="button"
              onClick={onClearLogs}
              className="h-7 px-2.5 rounded-[6px] border border-[#272730] hover:bg-[#251214] text-[11.5px] text-[#F0736F] cursor-pointer"
            >
              Clear logs
            </button>
          </div>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20] font-mono text-[11.5px]">
            {filteredLogs.length === 0 ? (
              <div className="p-4 text-[#6E6E77] font-sans text-[12px]">No log entries.</div>
            ) : (
              filteredLogs.map((entry) => (
                <div key={entry.id} className="px-3 py-2 flex items-start gap-3">
                  <span className="text-[#6E6E77] tabular-nums shrink-0">{entry.timestamp}</span>
                  <span
                    className="uppercase w-11 shrink-0"
                    style={{ color: LOG_LEVEL_COLORS[entry.level] }}
                  >
                    {entry.level}
                  </span>
                  <span className="text-[#8E8E98] w-24 shrink-0 truncate">{entry.source}</span>
                  <span className="text-[#E4E4E7] flex-1 break-words">{entry.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subView === 'notifications' && (
        <div className="flex flex-col gap-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onMarkAllNotificationsRead}
              className="h-7 px-2.5 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] text-[#E4E4E7] cursor-pointer"
            >
              Mark all read
            </button>
          </div>
          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {notifications.map((n) => (
              <div key={n.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[12.5px] font-medium"
                      style={{ color: n.read ? '#A1A1AA' : '#F4F4F5' }}
                    >
                      {n.title}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums">
                      {n.timestamp}
                    </span>
                  </div>
                  <span className="text-[11.5px] text-[#71717A]">{n.detail}</span>
                </div>
                {n.targetTab && (
                  <button
                    type="button"
                    onClick={() => onJumpToTab(n.targetTab!)}
                    className="h-6 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11px] text-[#E4E4E7] cursor-pointer shrink-0"
                  >
                    Open {n.targetTab}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
