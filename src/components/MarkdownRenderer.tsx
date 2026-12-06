import { useState } from 'react';
import { SvgIcon } from '../components/SvgIcon';
import { highlightCodeLine } from './codeHighlight';

interface MarkdownRendererProps {
  content: string;
}

function isSafeUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('#') ||
    lower.startsWith('/')
  );
}

function renderInline(text: string) {
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: Array<
    | { type: 'text'; value: string }
    | { type: 'code'; value: string }
    | { type: 'bold'; value: string }
    | { type: 'italic'; value: string }
    | { type: 'link'; label: string; href: string }
  > = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith('`')) {
      nodes.push({ type: 'code', value: token.slice(1, -1) });
    } else if (token.startsWith('**')) {
      nodes.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('*')) {
      nodes.push({ type: 'italic', value: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeUrl(linkMatch[2] ?? '')) {
        nodes.push({
          type: 'link',
          label: linkMatch[1] ?? '',
          href: linkMatch[2] ?? '#',
        });
      } else {
        nodes.push({ type: 'text', value: token });
      }
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push({ type: 'text', value: text.slice(lastIdx) });
  }

  return nodes.map((node, idx) => {
    if (node.type === 'code') {
      return (
        <code
          key={idx}
          className="px-1 py-[0.5px] rounded-[4px] bg-white/[0.06] font-mono text-[12px] text-[#E4E4E7]"
        >
          {node.value}
        </code>
      );
    }
    if (node.type === 'bold') {
      return (
        <strong key={idx} className="font-semibold text-[#F4F4F5]">
          {node.value}
        </strong>
      );
    }
    if (node.type === 'italic') {
      return (
        <em key={idx} className="italic text-[#D4D4D8]">
          {node.value}
        </em>
      );
    }
    if (node.type === 'link') {
      return (
        <a
          key={idx}
          href={node.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#E4E4E7] underline decoration-[#52525B] underline-offset-2 hover:decoration-[#E4E4E7] transition-colors"
        >
          {node.label}
        </a>
      );
    }
    return <span key={idx}>{node.value}</span>;
  });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="group/code relative my-1.5 rounded-[8px] border border-[#1A1A20] bg-[#09090B] overflow-hidden">
      <div className="absolute top-2 right-2 flex items-center gap-2 opacity-0 group-hover/code:opacity-100 transition-opacity">
        {lang && (
          <span className="font-mono text-[10.5px] text-[#6E6E77]">{lang}</span>
        )}
        <button
          type="button"
          onClick={handleCopy}
          title="Copy snippet"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#131317] border border-[#272730] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer transition-colors"
        >
          <SvgIcon name={copied ? 'check' : 'copy'} size={11} />
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="px-3.5 py-3 overflow-x-auto font-mono text-[12px] leading-[1.55] m-0">
        <code>
          {code.split('\n').map((line, i) => (
            <div key={i}>{highlightCodeLine(line)}</div>
          ))}
        </code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const blocks: Array<{ type: 'text' | 'code'; content: string; lang?: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: content.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: 'code',
      lang: match[1] ?? '',
      content: (match[2] ?? '').replace(/\n$/, ''),
    });
    lastIndex = fenceRegex.lastIndex;
  }
  if (lastIndex < content.length) {
    blocks.push({ type: 'text', content: content.slice(lastIndex) });
  }

  return (
    <div className="flex flex-col gap-2.5 text-[13.5px] leading-[1.55] text-[#E4E4E7] select-text">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return <CodeBlock key={bIdx} lang={block.lang ?? ''} code={block.content} />;
        }
        const paragraphs = block.content
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);
        return paragraphs.map((para, pIdx) => {
          const lines = para.split('\n');
          const isUnorderedList = lines.every((l) => /^[-*]\s+/.test(l.trim()));
          if (isUnorderedList) {
            return (
              <ul key={`${bIdx}-${pIdx}`} className="list-disc pl-5 flex flex-col gap-1 my-0">
                {lines.map((l, lIdx) => (
                  <li key={lIdx} className="text-[#E4E4E7]">
                    {renderInline(l.trim().replace(/^[-*]\s+/, ''))}
                  </li>
                ))}
              </ul>
            );
          }

          const isOrderedList = lines.every((l) => /^\d+\.\s+/.test(l.trim()));
          if (isOrderedList) {
            return (
              <ol key={`${bIdx}-${pIdx}`} className="list-decimal pl-5 flex flex-col gap-1 my-0">
                {lines.map((l, lIdx) => (
                  <li key={lIdx} className="text-[#E4E4E7]">
                    {renderInline(l.trim().replace(/^\d+\.\s+/, ''))}
                  </li>
                ))}
              </ol>
            );
          }

          const isBlockquote = lines.every((l) => l.trim().startsWith('>'));
          if (isBlockquote) {
            return (
              <blockquote
                key={`${bIdx}-${pIdx}`}
                className="pl-3 py-0.5 border-l border-[#272730] text-[13px] text-[#A1A1AA] m-0 flex flex-col gap-1"
              >
                {lines.map((l, lIdx) => (
                  <span key={lIdx}>{renderInline(l.trim().replace(/^>\s?/, ''))}</span>
                ))}
              </blockquote>
            );
          }

          if (para.startsWith('# ')) {
            return (
              <h1 key={`${bIdx}-${pIdx}`} className="text-[16px] font-semibold text-[#F4F4F5] m-0">
                {renderInline(para.slice(2))}
              </h1>
            );
          }
          if (para.startsWith('## ')) {
            return (
              <h2 key={`${bIdx}-${pIdx}`} className="text-[14.5px] font-semibold text-[#F4F4F5] m-0">
                {renderInline(para.slice(3))}
              </h2>
            );
          }
          if (para.startsWith('### ')) {
            return (
              <h3 key={`${bIdx}-${pIdx}`} className="text-[13.5px] font-semibold text-[#F4F4F5] m-0">
                {renderInline(para.slice(4))}
              </h3>
            );
          }
          return (
            <p key={`${bIdx}-${pIdx}`} className="whitespace-pre-wrap m-0">
              {renderInline(para)}
            </p>
          );
        });
      })}
    </div>
  );
}
