const KEYWORDS = new Set([
  'pub',
  'fn',
  'impl',
  'match',
  'let',
  'mut',
  'struct',
  'enum',
  'use',
  'return',
  'if',
  'else',
  'for',
  'in',
  'const',
  'async',
  'await',
  'type',
  'interface',
  'export',
  'import',
  'from',
  'true',
  'false',
]);

export function highlightCodeLine(line: string) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return <span className="text-[#6E6E77]">{line}</span>;
  }

  const tokenRegex =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:pub|fn|impl|match|let|mut|struct|enum|use|return|if|else|for|in|const|async|await|type|interface|export|import|from|true|false|self|Self)\b|\b[A-Z][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b|[(){}[\].,:;=>]+)/g;

  const parts: Array<{ text: string; className?: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    let className: string;
    if (token.startsWith('"') || token.startsWith("'")) {
      className = 'text-[#7FE0A3]';
    } else if (KEYWORDS.has(token)) {
      className = 'text-[#F09A9E]';
    } else if (token === 'self' || token === 'Self') {
      className = 'text-[#E8B34B]';
    } else if (/^\d/.test(token)) {
      className = 'text-[#E8B34B]';
    } else if (/^[A-Z]/.test(token)) {
      className = 'text-[#E4E4E7]';
    } else {
      className = 'text-[#6E6E77]';
    }
    parts.push({ text: token, className });
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push({ text: line.slice(lastIndex) });
  }

  return parts.map((part, idx) =>
    part.className ? (
      <span key={idx} className={part.className}>
        {part.text}
      </span>
    ) : (
      <span key={idx} className="text-[#D4D4D8]">
        {part.text}
      </span>
    ),
  );
}
