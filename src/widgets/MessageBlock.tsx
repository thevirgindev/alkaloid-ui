import { useEffect, useRef, useState } from 'react';
import { ChatMessage, ThoughtBlockItem } from '../model/types';
import { SvgIcon } from '../components/SvgIcon';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

interface MessageBlockProps {
  message: ChatMessage;
  isLastAgent?: boolean;
  showTimestamps?: boolean;
  onEditUserMessage?: (messageId: string, nextBody: string) => void;
  onUndoUserMessage?: (messageId: string) => void;
  onForkFromMessage?: (messageId: string) => void;
  onRetry?: () => void;
}

export function MessageBlock({
  message,
  isLastAgent = false,
  showTimestamps = true,
  onEditUserMessage,
  onUndoUserMessage,
  onForkFromMessage,
  onRetry,
}: MessageBlockProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.body);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) return;
    requestAnimationFrame(() => {
      const el = editRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [editing]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(message.body).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  if (message.role === 'you') {
    const commitEdit = () => {
      const trimmed = editDraft.trim();
      if (!trimmed) return;
      setEditing(false);
      onEditUserMessage?.(message.id, trimmed);
    };

    return (
      <div className="group/user w-full flex flex-col items-end">
        {editing ? (
          <div className="w-full max-w-[540px] rounded-[12px] border border-[#32323D] bg-[#141419] p-2.5 flex flex-col gap-2">
            <textarea
              ref={editRef}
              rows={3}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditing(false);
                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
                  e.preventDefault();
                  commitEdit();
                }
              }}
              aria-label="Edit prompt text"
              className="w-full bg-transparent text-[13.5px] leading-[1.45] text-[#F4F4F5] outline-none resize-none"
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="h-6 px-2 rounded-[5px] border border-[#22222A] bg-[#0D0D10] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitEdit}
                disabled={!editDraft.trim()}
                className="h-6 px-2.5 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] disabled:opacity-40 text-[11px] font-medium text-[#09090B] cursor-pointer disabled:cursor-default transition-colors"
              >
                Save &amp; run
              </button>
            </div>
          </div>
        ) : (
          <div className="relative max-w-[540px] rounded-[12px] border border-[#23232C] bg-[#19191F] text-[13.5px] leading-[1.45] text-[#F4F4F5] whitespace-pre-wrap select-text px-3.5 py-2 group/bubble">
            <button
              type="button"
              onClick={handleCopy}
              title={copied ? 'Copied prompt' : 'Copy prompt'}
              aria-label="Copy prompt"
              className={`sticky top-0 float-right -mt-2 -mr-3.5 -ml-7 w-7 h-7 rounded-tr-[11px] rounded-bl-[8px] border-l border-b border-[#2A2A35] bg-[#121217] hover:bg-[#1E1E26] text-[#7E7E8A] hover:text-[#F4F4F5] cursor-pointer inline-flex items-center justify-center transition-opacity duration-150 z-10 ${
                copied
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none group-hover/user:opacity-100 group-hover/user:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto'
              }`}
            >
              <SvgIcon
                name={copied ? 'check' : 'copy'}
                size={12}
                className={copied ? 'text-[#5FD08A]' : undefined}
              />
            </button>
            {message.body}
          </div>
        )}

        {/* User actions below the prompt, except copy */}
        {!editing && (
          <div className="flex items-center justify-end gap-1 mt-1 px-1 text-[10.5px]">
            {showTimestamps && (
              <span className="font-mono text-[10.5px] text-[#52525B] tabular-nums select-none mr-1">
                {message.timestamp}
              </span>
            )}
            {onEditUserMessage && (
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.body);
                  setEditing(true);
                }}
                title="Edit prompt and regenerate"
                aria-label="Edit prompt"
                className="w-5 h-5 rounded-[4px] text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer inline-flex items-center justify-center transition-colors"
              >
                <SvgIcon name="edit" size={11} />
              </button>
            )}
            {onUndoUserMessage && (
              <button
                type="button"
                onClick={() => onUndoUserMessage(message.id)}
                title="Undo turn back to composer"
                aria-label="Undo prompt"
                className="w-5 h-5 rounded-[4px] text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer inline-flex items-center justify-center transition-colors"
              >
                <SvgIcon name="undo" size={11} />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="group w-full flex flex-col gap-1.5">
      <div className="w-full">
        <MarkdownRenderer content={message.body} />
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleCopy}
          title={copied ? 'Copied response' : 'Copy response'}
          aria-label="Copy response"
          className="w-6 h-6 rounded-[6px] text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer inline-flex items-center justify-center transition-colors"
        >
          <SvgIcon
            name={copied ? 'check' : 'copy'}
            size={12}
            className={copied ? 'text-[#7FE0A3]' : undefined}
          />
        </button>

        {onForkFromMessage && (
          <button
            type="button"
            onClick={() => onForkFromMessage(message.id)}
            title="Fork session from this response"
            aria-label="Fork session from response"
            className="w-6 h-6 rounded-[6px] text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer inline-flex items-center justify-center transition-colors"
          >
            <SvgIcon name="fork" size={12} />
          </button>
        )}

        {isLastAgent && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            title="Regenerate response"
            aria-label="Regenerate response"
            className="w-6 h-6 rounded-[6px] text-[#6E6E77] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer inline-flex items-center justify-center transition-colors"
          >
            <SvgIcon name="retry" size={12} />
          </button>
        )}
        {showTimestamps && (
          <span className="font-mono text-[11px] text-[#52525B] tabular-nums ml-auto select-none">
            {message.timestamp}
          </span>
        )}
      </div>
    </div>
  );
}

export function ThoughtBlock({
  thought,
  onToggle,
}: {
  thought: ThoughtBlockItem;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="w-full flex flex-col gap-1">
      <button
        type="button"
        onClick={() => onToggle(thought.id)}
        aria-expanded={thought.expanded}
        className="inline-flex items-center gap-2 self-start py-0.5 bg-transparent cursor-pointer transition-colors group"
      >
        <span className="font-mono text-[11.5px] font-medium tracking-[0.02em] text-[#D4D4D8] group-hover:text-[#F4F4F5]">
          Thought
        </span>
        <span className="font-mono text-[10.5px] text-[#6E6E77] tabular-nums">
          {thought.durationLabel}
        </span>
        <SvgIcon
          name={thought.expanded ? 'chevron-down' : 'chevron-right'}
          size={10}
          className="text-[#52525B] group-hover:text-[#A1A1AA] transition-colors"
        />
      </button>

      {thought.expanded && (
        <div className="font-mono text-[11.5px] leading-[1.6] text-[#8E8E98] select-text">
          {thought.summary}
        </div>
      )}
    </div>
  );
}

export function ThinkingIndicator({ phase }: { phase: number }) {
  const activeDot = phase % 3;

  return (
    <div className="w-full py-1 flex items-center gap-2">
      <span className="font-mono text-[11.5px] tracking-[0.02em] text-[#A1A1AA]">Working</span>
      <div className="flex items-center gap-[5px]">
        {[0, 1, 2].map((idx) => {
          const opacity =
            idx === activeDot ? 0.9 : (idx + 1) % 3 === activeDot ? 0.45 : 0.2;
          return (
            <span
              key={idx}
              className="w-1 h-1 rounded-full bg-[#A1A1AA] transition-opacity duration-200"
              style={{ opacity }}
            />
          );
        })}
      </div>
    </div>
  );
}
