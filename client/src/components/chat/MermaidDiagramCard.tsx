import React, { useMemo, useRef, useState } from 'react';
import { Code2, Download, GitBranch } from 'lucide-react';
import { parseLightweightMermaid, type MermaidFlowNode } from '../../utils/lightweightMermaidSvg';

interface MermaidDiagramCardProps {
  source: string;
}

function layoutFlowchart(
  direction: 'TD' | 'LR',
  nodes: MermaidFlowNode[],
  edges: { from: string; to: string; label?: string }[]
) {
  const depthMap = new Map<string, number>();
  nodes.forEach((n) => depthMap.set(n.id, 0));

  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const edge of edges) {
      const fromDepth = depthMap.get(edge.from) ?? 0;
      const toDepth = depthMap.get(edge.to) ?? 0;
      if (fromDepth + 1 > toDepth && fromDepth + 1 < nodes.length) {
        depthMap.set(edge.to, fromDepth + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const columns = new Map<number, MermaidFlowNode[]>();
  for (const node of nodes) {
    const d = depthMap.get(node.id) ?? 0;
    const arr = columns.get(d) || [];
    arr.push(node);
    columns.set(d, arr);
  }

  const nodeW = 148;
  const nodeH = 44;
  const gapX = 56;
  const gapY = 44;
  const pad = 28;
  const positions = new Map<string, { x: number; y: number; w: number; h: number }>();

  let maxX = 280;
  let maxY = 120;

  const sortedRanks = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const rank of sortedRanks) {
    const list = columns.get(rank) || [];
    list.forEach((node, idx) => {
      const x =
        direction === 'LR'
          ? pad + rank * (nodeW + gapX)
          : pad + idx * (nodeW + gapX / 2);
      const y =
        direction === 'LR'
          ? pad + idx * (nodeH + gapY)
          : pad + rank * (nodeH + gapY);
      positions.set(node.id, { x, y, w: nodeW, h: nodeH });
      maxX = Math.max(maxX, x + nodeW + pad);
      maxY = Math.max(maxY, y + nodeH + pad);
    });
  }

  return { positions, width: maxX, height: maxY };
}

export const MermaidDiagramCard: React.FC<MermaidDiagramCardProps> = ({ source }) => {
  const [showSource, setShowSource] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const parsed = useMemo(() => parseLightweightMermaid(source), [source]);

  const handleDownloadSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgEl);
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diyagram-${Date.now()}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderDiagramSvg = () => {
    if (parsed.kind === 'unsupported') {
      return (
        <div className="px-4 py-3 text-xs text-amber-200/85 bg-amber-500/10">
          {parsed.reason} Kaynak görünümüne geçebilirsiniz.
        </div>
      );
    }

    if (parsed.kind === 'sequence') {
      const colW = 140;
      const padX = 36;
      const topY = 48;
      const rowH = 42;
      const width = Math.max(320, padX * 2 + parsed.participants.length * colW);
      const height = topY + Math.max(1, parsed.messages.length) * rowH + 44;
      const colCenter = new Map<string, number>();
      parsed.participants.forEach((p, idx) => {
        colCenter.set(p, padX + idx * colW + colW / 2);
      });

      return (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full max-w-full h-auto block select-none bg-[#0b101b]"
        >
          <defs>
            <marker
              id="cakma-seq-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#38bdf8" />
            </marker>
          </defs>

          {parsed.participants.map((p) => {
            const cx = colCenter.get(p) || 0;
            return (
              <g key={p}>
                <line
                  x1={cx}
                  y1={topY}
                  x2={cx}
                  y2={height - 16}
                  stroke="#334155"
                  strokeDasharray="4 4"
                  strokeWidth="1.5"
                />
                <rect
                  x={cx - 56}
                  y={12}
                  width={112}
                  height={28}
                  rx={8}
                  fill="#1e293b"
                  stroke="#38bdf8"
                  strokeOpacity={0.6}
                />
                <text
                  x={cx}
                  y={30}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="11"
                  fontWeight="600"
                >
                  {p.slice(0, 16)}
                </text>
              </g>
            );
          })}

          {parsed.messages.map((msg, idx) => {
            const x1 = colCenter.get(msg.from) || padX;
            const x2 = colCenter.get(msg.to) || padX;
            const y = topY + 28 + idx * rowH;
            const selfLoop = x1 === x2;
            const labelX = selfLoop ? x1 + 42 : (x1 + x2) / 2;
            return (
              <g key={`${msg.from}-${msg.to}-${idx}`}>
                {selfLoop ? (
                  <path
                    d={`M ${x1} ${y} H ${x1 + 36} V ${y + 16} H ${x1 + 4}`}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="1.6"
                    strokeDasharray={msg.dashed ? '4 3' : undefined}
                    markerEnd="url(#cakma-seq-arrow)"
                  />
                ) : (
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2 > x1 ? x2 - 4 : x2 + 4}
                    y2={y}
                    stroke="#38bdf8"
                    strokeWidth="1.6"
                    strokeDasharray={msg.dashed ? '4 3' : undefined}
                    markerEnd="url(#cakma-seq-arrow)"
                  />
                )}
                {msg.label && (
                  <text
                    x={labelX}
                    y={y - 6}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="10"
                  >
                    {msg.label.slice(0, 30)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      );
    }

    const { positions, width, height } = layoutFlowchart(
      parsed.direction,
      parsed.nodes,
      parsed.edges
    );

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full max-w-full h-auto block select-none bg-[#0b101b]"
      >
        <defs>
          <marker
            id="cakma-flow-arrow"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L7,4 L0,7 Z" fill="#818cf8" />
          </marker>
        </defs>

        {parsed.edges.map((edge, idx) => {
          const fromPos = positions.get(edge.from);
          const toPos = positions.get(edge.to);
          if (!fromPos || !toPos) return null;
          const x1 =
            parsed.direction === 'LR' ? fromPos.x + fromPos.w : fromPos.x + fromPos.w / 2;
          const y1 =
            parsed.direction === 'LR' ? fromPos.y + fromPos.h / 2 : fromPos.y + fromPos.h;
          const x2 = parsed.direction === 'LR' ? toPos.x : toPos.x + toPos.w / 2;
          const y2 = parsed.direction === 'LR' ? toPos.y + toPos.h / 2 : toPos.y;
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          return (
            <g key={`${edge.from}-${edge.to}-${idx}`}>
              <path
                d={`M ${x1} ${y1} Q ${midX} ${y1}, ${x2} ${y2}`}
                fill="none"
                stroke="#818cf8"
                strokeWidth="1.8"
                markerEnd="url(#cakma-flow-arrow)"
              />
              {edge.label && (
                <>
                  <rect
                    x={midX - 38}
                    y={midY - 10}
                    width={76}
                    height={16}
                    rx={6}
                    fill="#0f172a"
                    stroke="#334155"
                  />
                  <text
                    x={midX}
                    y={midY + 2}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="9.5"
                  >
                    {edge.label.slice(0, 16)}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {parsed.nodes.map((node) => {
          const pos = positions.get(node.id);
          if (!pos) return null;
          const cx = pos.x + pos.w / 2;
          const cy = pos.y + pos.h / 2;
          return (
            <g key={node.id}>
              {node.shape === 'diamond' ? (
                <polygon
                  points={`${cx},${pos.y} ${pos.x + pos.w},${cy} ${cx},${pos.y + pos.h} ${pos.x},${cy}`}
                  fill="#1e1b4b"
                  stroke="#a78bfa"
                  strokeWidth="1.5"
                />
              ) : (
                <rect
                  x={pos.x}
                  y={pos.y}
                  width={pos.w}
                  height={pos.h}
                  rx={node.shape === 'round' ? 22 : 8}
                  fill="#172033"
                  stroke="#38bdf8"
                  strokeOpacity={0.75}
                  strokeWidth="1.5"
                />
              )}
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="11"
                fontWeight="600"
              >
                {node.label.slice(0, 22)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-white/15 bg-black/50 shadow-lg max-w-full">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 border-b border-white/10 text-[11px] text-white/70">
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-cyan-300 font-semibold">
          <GitBranch className="w-3.5 h-3.5" />
          Mermaid Diyagramı
        </span>
        <div className="flex items-center gap-1.5">
          {!showSource && parsed.kind !== 'unsupported' && (
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white/80 transition"
              title="SVG İndir"
            >
              <Download className="w-3 h-3" />
              <span>SVG İndir</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSource((prev) => !prev)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white/80 transition"
          >
            <Code2 className="w-3 h-3" />
            <span>{showSource ? 'Diyagram' : 'Kaynak'}</span>
          </button>
        </div>
      </div>

      {showSource ? (
        <pre className="p-3 text-xs font-mono text-white/85 overflow-x-auto bg-black/40">
          {source}
        </pre>
      ) : (
        <div className="overflow-x-auto p-1">{renderDiagramSvg()}</div>
      )}
    </div>
  );
};
