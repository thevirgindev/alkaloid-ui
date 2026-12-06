import { useEffect, useState } from 'react';

const ASCII_ROWS = [
  ' ▄██▄   ██     ██  ██   ▄██▄   ██      ▄██▄   ████  ████▄ ',
  '██  ██  ██     ██ ██   ██  ██  ██     ██  ██   ██   ██  ██',
  '██████  ██     ████    ██████  ██     ██  ██   ██   ██  ██',
  '██  ██  ██     ██ ██   ██  ██  ██     ██  ██   ██   ██  ██',
  '██  ██  █████  ██  ██  ██  ██  █████   ▀██▀   ████  ████▀ ',
];

const SCRAMBLE_GLYPHS = ['░', '▒', '▓', '·', '┼', '▪'];
const TOTAL_COLS = ASCII_ROWS[0]?.length ?? 58;
const DECODE_STEPS = 24;
const CYCLE_COLS = TOTAL_COLS + 28;

export function AlkaloidAsciiArt() {
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [tick, setTick] = useState(() => (reducedMotion ? DECODE_STEPS : 0));
  const [hoverCol, setHoverCol] = useState<number | null>(null);

  useEffect(() => {
    if (reducedMotion) return;
    const interval = window.setInterval(() => {
      setTick((t) => t + 1);
    }, 55);
    return () => window.clearInterval(interval);
  }, [reducedMotion]);

  const sweepCol = reducedMotion ? -10 : (tick % CYCLE_COLS) - 10;
  const decodeProgress = Math.min(1, tick / DECODE_STEPS);

  return (
    <div
      className="w-full max-w-[520px] flex justify-center overflow-hidden"
      style={{ containerType: 'inline-size' }}
    >
      <div
        role="img"
        aria-label="ALKALOID animated ASCII wordmark"
        onClick={() => {
          if (!reducedMotion) setTick(0);
        }}
        onMouseLeave={() => setHoverCol(null)}
        title="Click to replay animation"
        style={{ fontSize: 'clamp(5.2px, 2.55cqw, 11.5px)' }}
        className="select-none cursor-pointer font-mono leading-[1.12] tracking-[0.02em] whitespace-pre"
      >
        {ASCII_ROWS.map((row, rIdx) => (
        <div key={rIdx} className="flex justify-center">
          {Array.from(row).map((ch, cIdx) => {
            if (ch === ' ') {
              return (
                <span key={cIdx} onMouseEnter={() => setHoverCol(cIdx)}>
                  {' '}
                </span>
              );
            }

            const unlockThreshold = (cIdx + rIdx * 2) / (TOTAL_COLS + 10);
            const isDecoded = decodeProgress >= unlockThreshold;
            const displayChar = isDecoded
              ? ch
              : SCRAMBLE_GLYPHS[(tick + rIdx * 7 + cIdx * 13) % SCRAMBLE_GLYPHS.length];

            const sweepDist = Math.abs(cIdx - sweepCol - rIdx * 1.4);
            const hoverDist = hoverCol === null ? 99 : Math.abs(cIdx - hoverCol);

            let color = '#A1A1AA';
            if (!isDecoded) {
              color = '#52525B';
            } else if (hoverDist <= 2) {
              color = '#FFFFFF';
            } else if (hoverDist <= 5 || sweepDist < 2.2) {
              color = '#F4F4F5';
            } else if (sweepDist < 5.5) {
              color = '#D4D4D8';
            }

            return (
              <span
                key={cIdx}
                onMouseEnter={() => setHoverCol(cIdx)}
                className="transition-colors duration-150"
                style={{ color }}
              >
                {displayChar}
              </span>
            );
          })}
        </div>
      ))}
      </div>
    </div>
  );
}
