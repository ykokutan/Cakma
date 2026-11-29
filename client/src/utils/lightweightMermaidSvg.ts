export interface MermaidFlowNode {
  id: string;
  label: string;
  shape: 'rect' | 'round' | 'diamond';
}

export interface MermaidFlowEdge {
  from: string;
  to: string;
  label?: string;
}

export interface MermaidSequenceMessage {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
}

export type MermaidParseResult =
  | {
      kind: 'flowchart';
      direction: 'TD' | 'LR';
      nodes: MermaidFlowNode[];
      edges: MermaidFlowEdge[];
    }
  | {
      kind: 'sequence';
      participants: string[];
      messages: MermaidSequenceMessage[];
    }
  | {
      kind: 'unsupported';
      reason: string;
    };

function sanitizeMermaidLabel(raw: string): string {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function parseNodeToken(token: string): MermaidFlowNode {
  const cleaned = token.trim();
  const diamond = cleaned.match(/^([A-Za-z0-9_-]+)\{\{?(.*?)\}\}?$/);
  if (diamond) {
    return {
      id: diamond[1],
      label: sanitizeMermaidLabel(diamond[2] || diamond[1]),
      shape: 'diamond',
    };
  }
  const round = cleaned.match(/^([A-Za-z0-9_-]+)\(\[?(.*?)\]?\)$/);
  if (round) {
    return {
      id: round[1],
      label: sanitizeMermaidLabel(round[2] || round[1]),
      shape: 'round',
    };
  }
  const rect = cleaned.match(/^([A-Za-z0-9_-]+)\[(.*?)\]$/);
  if (rect) {
    return {
      id: rect[1],
      label: sanitizeMermaidLabel(rect[2] || rect[1]),
      shape: 'rect',
    };
  }
  const idOnly = cleaned.replace(/[^A-Za-z0-9_-]/g, '') || 'node';
  return {
    id: idOnly,
    label: sanitizeMermaidLabel(cleaned) || idOnly,
    shape: 'rect',
  };
}

/**
 * Parses a safe subset of Mermaid `flowchart`/`graph` (TD/LR) and `sequenceDiagram`
 * syntaxes into a pure AST with zero HTML injection or external runtime dependencies.
 */
export function parseLightweightMermaid(source: string): MermaidParseResult {
  const lines = String(source || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('%%'));

  if (lines.length === 0) {
    return { kind: 'unsupported', reason: 'Diyagram içeriği boş.' };
  }

  const header = lines[0];
  if (/^sequenceDiagram\b/i.test(header)) {
    const participantSet = new Set<string>();
    const participants: string[] = [];
    const messages: MermaidSequenceMessage[] = [];

    const ensureParticipant = (name: string) => {
      const clean = sanitizeMermaidLabel(name).slice(0, 32);
      if (!clean) return 'Aktor';
      if (!participantSet.has(clean)) {
        participantSet.add(clean);
        participants.push(clean);
      }
      return clean;
    };

    for (let i = 1; i < lines.length && messages.length < 40; i++) {
      const line = lines[i];
      const partDecl = line.match(/^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i);
      if (partDecl) {
        ensureParticipant(partDecl[2] || partDecl[1]);
        continue;
      }
      const msgMatch = line.match(/^([^-<>]+?)\s*(--?>?>|->)\s*([^:]+?)\s*:\s*(.*)$/);
      if (msgMatch) {
        const from = ensureParticipant(msgMatch[1]);
        const arrow = msgMatch[2];
        const to = ensureParticipant(msgMatch[3]);
        const label = sanitizeMermaidLabel(msgMatch[4]);
        messages.push({
          from,
          to,
          label,
          dashed: arrow.startsWith('--'),
        });
      }
    }

    if (participants.length === 0) {
      return { kind: 'unsupported', reason: 'Katılımcı veya mesaj bulunamadı.' };
    }
    return { kind: 'sequence', participants: participants.slice(0, 12), messages };
  }

  const flowHeader = header.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL)\b/i);
  if (flowHeader) {
    const rawDir = flowHeader[1].toUpperCase();
    const direction: 'TD' | 'LR' = rawDir === 'LR' || rawDir === 'RL' ? 'LR' : 'TD';
    const nodeMap = new Map<string, MermaidFlowNode>();
    const edges: MermaidFlowEdge[] = [];

    const registerNode = (node: MermaidFlowNode) => {
      const prev = nodeMap.get(node.id);
      if (!prev || (prev.label === prev.id && node.label !== node.id)) {
        nodeMap.set(node.id, node);
      }
    };

    for (let i = 1; i < lines.length && edges.length < 60 && nodeMap.size < 40; i++) {
      const line = lines[i].replace(/;+$/, '');
      if (/^(?:subgraph|end|classDef|class|style)\b/i.test(line)) continue;

      const edgeWithLabel = line.match(
        /^(.+?)\s*(?:-->|---|-\.->|==>)\s*\|([^|]+)\|\s*(.+)$/
      );
      if (edgeWithLabel) {
        const left = parseNodeToken(edgeWithLabel[1]);
        const right = parseNodeToken(edgeWithLabel[3]);
        registerNode(left);
        registerNode(right);
        edges.push({
          from: left.id,
          to: right.id,
          label: sanitizeMermaidLabel(edgeWithLabel[2]),
        });
        continue;
      }

      const plainEdge = line.match(/^(.+?)\s*(?:-->|---|-\.->|==>)\s*(.+)$/);
      if (plainEdge) {
        const left = parseNodeToken(plainEdge[1]);
        const right = parseNodeToken(plainEdge[2]);
        registerNode(left);
        registerNode(right);
        edges.push({ from: left.id, to: right.id });
        continue;
      }

      if (/^[A-Za-z0-9_-]+(?:\[|\(|\{)/.test(line)) {
        registerNode(parseNodeToken(line));
      }
    }

    if (nodeMap.size === 0) {
      return { kind: 'unsupported', reason: 'Akış diyagramı düğümü bulunamadı.' };
    }
    return {
      kind: 'flowchart',
      direction,
      nodes: Array.from(nodeMap.values()),
      edges,
    };
  }

  return {
    kind: 'unsupported',
    reason: 'Desteklenen türler: flowchart/graph (TD/LR) ve sequenceDiagram.',
  };
}
