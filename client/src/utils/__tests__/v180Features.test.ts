import { describe, it, expect } from 'vitest';
import { normalizeVoiceFxPreset, VOICE_FX_PRESETS } from '../voiceFxChain';
import { parseLightweightMermaid } from '../lightweightMermaidSvg';
import { parseCodeFenceInfo, parseUnifiedDiffForSplit } from '../../components/CodeBlock';

describe('v1.8.0 Voice FX, Mermaid AST & Split Diff utilities', () => {
  it('normalizes Voice FX presets cleanly and lists 5 studio/voice options', () => {
    expect(VOICE_FX_PRESETS.length).toBe(5);
    expect(normalizeVoiceFxPreset('RADIO')).toBe('radio');
    expect(normalizeVoiceFxPreset('studio')).toBe('studio');
    expect(normalizeVoiceFxPreset('deep')).toBe('deep');
    expect(normalizeVoiceFxPreset('room')).toBe('room');
    expect(normalizeVoiceFxPreset('invalid-fx')).toBe('none');
  });

  it('parses Mermaid flowcharts and sequence diagrams safely without HTML injection', () => {
    const flow = parseLightweightMermaid(`
      flowchart LR
        A[Başlat\u0007] -->|Onay| B{Doğrula}
        B --> C((Tamam))
    `);
    expect(flow.kind).toBe('flowchart');
    if (flow.kind === 'flowchart') {
      expect(flow.direction).toBe('LR');
      expect(flow.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C']);
      expect(flow.nodes[0].label).toBe('Başlat');
      expect(flow.nodes[1].shape).toBe('diamond');
      expect(flow.edges[0].label).toBe('Onay');
    }

    const seq = parseLightweightMermaid(`
      sequenceDiagram
        Alice->>Bob: Merhaba
        Bob-->>Alice: Selam
    `);
    expect(seq.kind).toBe('sequence');
    if (seq.kind === 'sequence') {
      expect(seq.participants).toEqual(['Alice', 'Bob']);
      expect(seq.messages.length).toBe(2);
      expect(seq.messages[1].dashed).toBe(true);
    }

    const unsupported = parseLightweightMermaid('pie title X');
    expect(unsupported.kind).toBe('unsupported');
  });

  it('parses fence highlight line ranges and aligns unified diffs side-by-side', () => {
    const info = parseCodeFenceInfo('ts{2,4-6}');
    expect(info.language).toBe('ts');
    expect(Array.from(info.highlightedLines).sort((a, b) => a - b)).toEqual([2, 4, 5, 6]);

    const rows = parseUnifiedDiffForSplit(
      ['@@ -10,3 +10,3 @@', ' const a = 1;', '-const b = 2;', '+const b = 3;', '+const c = 4;'].join('\n')
    );
    expect(rows[0].leftKind).toBe('hunk');
    expect(rows[1].leftText).toBe('const a = 1;');
    expect(rows[1].leftNum).toBe(10);
    expect(rows[2].leftKind).toBe('del');
    expect(rows[2].rightKind).toBe('add');
    expect(rows[3].leftKind).toBe('empty');
    expect(rows[3].rightText).toBe('const c = 4;');
  });
});
