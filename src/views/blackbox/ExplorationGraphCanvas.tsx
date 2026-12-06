import { useMemo, useRef, useState } from 'react';
import {
  ExplorationGraph,
  ExplorationNode,
  GraphEdgeKind,
  GraphNodeKind,
} from '../../model/blackboxTypes';

interface ExplorationGraphCanvasProps {
  graph: ExplorationGraph;
  onSendNodeToChat: (node: ExplorationNode) => void;
}

const NODE_KIND_META: Record<
  GraphNodeKind,
  { label: string; color: string; bg: string; border: string }
> = {
  start: { label: 'Start', color: '#A1A1AA', bg: '#16161B', border: '#3F3F46' },
  goal: { label: 'Goal', color: '#5FD08A', bg: '#0F2217', border: '#2D6A47' },
  intent: { label: 'Intent', color: '#60A5FA', bg: '#111C2D', border: '#2B4C7E' },
  fact: { label: 'Fact', color: '#E8B34B', bg: '#231B0E', border: '#6A4F1D' },
  vulnerability: {
    label: 'Vulnerability',
    color: '#F0736F',
    bg: '#251214',
    border: '#723135',
  },
  hint: { label: 'Hint', color: '#A78BFA', bg: '#1A162B', border: '#4A3B7A' },
  digest: { label: 'Digest', color: '#38BDF8', bg: '#0F1E26', border: '#23566E' },
};

const EDGE_KIND_META: Record<GraphEdgeKind, { label: string; color: string }> = {
  spawns: { label: 'spawns', color: '#5FD08A' },
  'intent-chain': { label: 'intent chain', color: '#60A5FA' },
  yields: { label: 'yields', color: '#E8B34B' },
  proves: { label: 'proves', color: '#F0736F' },
};

const NODE_W = 166;
const NODE_H = 62;

export function ExplorationGraphCanvas({
  graph,
  onSendNodeToChat,
}: ExplorationGraphCanvasProps) {
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    graph.nodes[0]?.id ?? null,
  );
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId],
  );

  const connectedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedNodeId) return ids;
    ids.add(selectedNodeId);
    for (const edge of graph.edges) {
      if (edge.from === selectedNodeId) ids.add(edge.to);
      if (edge.to === selectedNodeId) ids.add(edge.from);
    }
    return ids;
  }, [graph.edges, selectedNodeId]);

  const worldBounds = useMemo(() => {
    let maxX = 1100;
    let maxY = 440;
    for (const n of graph.nodes) {
      if (n.x + NODE_W + 60 > maxX) maxX = n.x + NODE_W + 60;
      if (n.y + NODE_H + 60 > maxY) maxY = n.y + NODE_H + 60;
    }
    return { width: maxX, height: maxY };
  }, [graph.nodes]);

  const resetFit = () => {
    setZoom(0.9);
    setPan({ x: 20, y: 20 });
  };

  return (
    <div className="relative w-full h-full min-h-[420px] flex flex-col bg-[#0A0A0D] rounded-[8px] border border-[#1A1A20] overflow-hidden select-none">
      {/* Legend overlay bar */}
      <div className="px-3 py-2 border-b border-[#1A1A20] bg-[#0D0D10] flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          {(Object.keys(NODE_KIND_META) as GraphNodeKind[]).map((kind) => {
            const meta = NODE_KIND_META[kind];
            return (
              <span key={kind} className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.label}</span>
              </span>
            );
          })}
          <span className="text-[#272730]">|</span>
          {(Object.keys(EDGE_KIND_META) as GraphEdgeKind[]).map((ek) => {
            const em = EDGE_KIND_META[ek];
            return (
              <span key={ek} className="inline-flex items-center gap-1.5 text-[#71717A]">
                <span
                  className="w-3 h-[1.5px] shrink-0"
                  style={{ backgroundColor: em.color }}
                />
                <span>{em.label}</span>
              </span>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0 font-mono text-[10.5px] text-[#71717A]">
          <span className="tabular-nums">{graph.nodes.length} nodes</span>
          <span>·</span>
          <span className="tabular-nums">{graph.edges.length} edges</span>
        </div>
      </div>

      {/* Interactive DAG Viewport */}
      <div
        className="relative flex-1 min-h-0 overflow-hidden cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('[data-graph-node]')) return;
          draggingRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          setPan({
            x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
            y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
          });
        }}
        onPointerUp={() => {
          draggingRef.current = null;
        }}
        onPointerLeave={() => {
          draggingRef.current = null;
        }}
      >
        {/* Subtle dot grid */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#272730 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        />

        {/* Transformed Canvas */}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
            width: worldBounds.width,
            height: worldBounds.height,
          }}
          className="relative"
        >
          <svg
            width={worldBounds.width}
            height={worldBounds.height}
            className="absolute inset-0 pointer-events-none"
          >
            {graph.edges.map((edge) => {
              const fromNode = graph.nodes.find((n) => n.id === edge.from);
              const toNode = graph.nodes.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const x1 = fromNode.x + NODE_W;
              const y1 = fromNode.y + NODE_H / 2;
              const x2 = toNode.x;
              const y2 = toNode.y + NODE_H / 2;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
              const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const highlighted =
                !selectedNodeId ||
                (connectedIds.has(edge.from) && connectedIds.has(edge.to));
              return (
                <path
                  key={edge.id}
                  d={path}
                  fill="none"
                  stroke={EDGE_KIND_META[edge.kind].color}
                  strokeWidth={highlighted ? 1.5 : 1}
                  strokeOpacity={highlighted ? 0.8 : 0.2}
                />
              );
            })}
          </svg>

          {graph.nodes.map((node) => {
            const meta = NODE_KIND_META[node.kind];
            const isSelected = node.id === selectedNodeId;
            const dimmed = Boolean(selectedNodeId && !connectedIds.has(node.id));
            return (
              <button
                key={node.id}
                type="button"
                data-graph-node
                onClick={() => setSelectedNodeId(node.id)}
                style={{
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  minHeight: NODE_H,
                  borderColor: isSelected ? meta.color : meta.border,
                  backgroundColor: meta.bg,
                }}
                className={`absolute px-2.5 py-2 rounded-[7px] border text-left cursor-pointer transition-opacity flex flex-col gap-1 ${
                  dimmed ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="font-mono text-[9.5px] font-medium uppercase tracking-wider"
                    style={{ color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <span className="font-mono text-[9px] text-[#6E6E77] tabular-nums">
                    {node.timestamp.split(' ')[1] ?? node.timestamp}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#F4F4F5] truncate">
                  {node.title.replace(/^[^:]+:\s*/, '')}
                </div>
                <div className="text-[10px] text-[#A1A1AA] truncate">{node.summary}</div>
              </button>
            );
          })}
        </div>

        {/* Zoom Controls (bottom-left) */}
        <div className="absolute bottom-3 left-3 flex flex-col rounded-[6px] border border-[#272730] bg-[#131317] overflow-hidden z-10">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            title="Zoom in"
            aria-label="Zoom in graph"
            className="w-7 h-7 flex items-center justify-center text-[13px] text-[#D4D4D8] hover:bg-[#1A1A20] cursor-pointer border-b border-[#1A1A20]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
            title="Zoom out"
            aria-label="Zoom out graph"
            className="w-7 h-7 flex items-center justify-center text-[13px] text-[#D4D4D8] hover:bg-[#1A1A20] cursor-pointer border-b border-[#1A1A20]"
          >
            −
          </button>
          <button
            type="button"
            onClick={resetFit}
            title="Fit graph"
            aria-label="Fit graph"
            className="w-7 h-7 flex items-center justify-center font-mono text-[9.5px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1A1A20] cursor-pointer"
          >
            Fit
          </button>
        </div>

        {/* Minimap (bottom-right) */}
        <button
          type="button"
          onClick={resetFit}
          title="Exploration graph minimap (click to recenter)"
          className="absolute bottom-3 right-3 w-[144px] h-[72px] rounded-[6px] border border-[#272730] bg-[#111115]/95 p-1.5 cursor-pointer z-10 overflow-hidden"
        >
          <div className="relative w-full h-full">
            {graph.nodes.map((node) => {
              const meta = NODE_KIND_META[node.kind];
              const leftPct = (node.x / worldBounds.width) * 100;
              const topPct = (node.y / worldBounds.height) * 100;
              return (
                <span
                  key={`mini-${node.id}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    backgroundColor: meta.color,
                  }}
                  className="absolute w-2.5 h-1.5 rounded-[1px]"
                />
              );
            })}
          </div>
        </button>

        {/* Selected Node Drawer (top-right inside canvas) */}
        {selectedNode && (
          <div className="absolute top-3 right-3 w-[270px] rounded-[8px] border border-[#272730] bg-[#121216]/95 p-3 flex flex-col gap-2 z-10">
            <div className="flex items-center justify-between gap-2">
              <span
                className="font-mono text-[10px] font-medium uppercase tracking-wider"
                style={{ color: NODE_KIND_META[selectedNode.kind].color }}
              >
                {NODE_KIND_META[selectedNode.kind].label}
              </span>
              <span className="font-mono text-[10px] text-[#6E6E77] tabular-nums">
                {selectedNode.timestamp}
              </span>
            </div>
            <div className="text-[12.5px] font-medium text-[#F4F4F5] leading-snug">
              {selectedNode.title}
            </div>
            <p className="text-[11.5px] text-[#A1A1AA] leading-relaxed m-0">
              {selectedNode.detail}
            </p>
            <div className="pt-1 border-t border-[#1A1A20] flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#6E6E77]">
                {selectedNode.status ?? 'recorded'}
              </span>
              <button
                type="button"
                onClick={() => onSendNodeToChat(selectedNode)}
                className="h-6 px-2 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#F4F4F5] cursor-pointer transition-colors"
              >
                Send to Chat
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
