import React, { useMemo, useState } from 'react';
import { Copy, Check, WrapText, Columns2, List } from 'lucide-react';
import {
  normalizeCodeLanguage,
  tokenizeCodeLine,
  type CodeTokenKind,
} from '../utils/codeSyntax';
import { MermaidDiagramCard } from './chat/MermaidDiagramCard';

interface CodeBlockProps {
  code: string;
  language?: string;
}

const TOKEN_CLASSES: Record<CodeTokenKind, string> = {
  plain: 'text-white/85',
  comment: 'text-white/40 italic',
  string: 'text-amber-300',
  number: 'text-cyan-300',
  keyword: 'text-fuchsia-400 font-semibold',
  type: 'text-sky-300',
  key: 'text-emerald-300 font-medium',
  diffAdd: 'text-emerald-300',
  diffDel: 'text-rose-300',
  diffHunk: 'text-cyan-300 font-semibold',
};

export interface ParsedCodeFenceInfo {
  language: string;
  highlightedLines: Set<number>;
}

/**
 * Parses fence annotations such as `ts{2,4-6}` or `diff{1}` into
 * canonical language name and 1-based highlighted line numbers.
 */
export function parseCodeFenceInfo(raw?: string): ParsedCodeFenceInfo {
  const cleaned = String(raw || '').trim();
  const match = cleaned.match(/^([a-zA-Z0-9_+-]+)?\s*(?:\{([0-9,\s-]+)\})?$/);
  const langToken = (match?.[1] || cleaned.split(/\s+/)[0] || 'code').toLowerCase();
  const highlightedLines = new Set<number>();
  const spec = match?.[2];
  if (spec) {
    for (const part of spec.split(',')) {
      const token = part.trim();
      if (!token) continue;
      const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const start = Math.max(1, Number(range[1]));
        const end = Math.min(2000, Math.max(start, Number(range[2])));
        for (let ln = start; ln <= end; ln++) highlightedLines.add(ln);
      } else if (/^\d+$/.test(token)) {
        const num = Number(token);
        if (num >= 1 && num <= 2000) highlightedLines.add(num);
      }
    }
  }
  return { language: langToken || 'code', highlightedLines };
}

export interface SplitDiffRow {
  leftNum: number | null;
  leftText: string | null;
  leftKind: 'del' | 'context' | 'hunk' | 'empty';
  rightNum: number | null;
  rightText: string | null;
  rightKind: 'add' | 'context' | 'hunk' | 'empty';
}

/**
 * Converts a unified diff block into side-by-side aligned left/right rows.
 */
export function parseUnifiedDiffForSplit(code: string): SplitDiffRow[] {
  const lines = String(code || '').replace(/\n$/, '').split('\n');
  const rows: SplitDiffRow[] = [];
  let leftLine = 1;
  let rightLine = 1;
  const pendingDels: { num: number; text: string }[] = [];
  const pendingAdds: { num: number; text: string }[] = [];

  const flushBuffers = () => {
    const maxLen = Math.max(pendingDels.length, pendingAdds.length);
    for (let i = 0; i < maxLen; i++) {
      const del = pendingDels[i];
      const add = pendingAdds[i];
      rows.push({
        leftNum: del ? del.num : null,
        leftText: del ? del.text : null,
        leftKind: del ? 'del' : 'empty',
        rightNum: add ? add.num : null,
        rightText: add ? add.text : null,
        rightKind: add ? 'add' : 'empty',
      });
    }
    pendingDels.length = 0;
    pendingAdds.length = 0;
  };

  for (const line of lines) {
    if (line.startsWith('@@')) {
      flushBuffers();
      const hunkMatch = line.match(/@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/);
      if (hunkMatch) {
        leftLine = Number(hunkMatch[1]);
        rightLine = Number(hunkMatch[2]);
      }
      rows.push({
        leftNum: null,
        leftText: line,
        leftKind: 'hunk',
        rightNum: null,
        rightText: line,
        rightKind: 'hunk',
      });
      continue;
    }

    if (line.startsWith('---') || line.startsWith('+++')) {
      flushBuffers();
      rows.push({
        leftNum: null,
        leftText: line.startsWith('---') ? line : null,
        leftKind: line.startsWith('---') ? 'hunk' : 'empty',
        rightNum: null,
        rightText: line.startsWith('+++') ? line : null,
        rightKind: line.startsWith('+++') ? 'hunk' : 'empty',
      });
      continue;
    }

    if (line.startsWith('-')) {
      pendingDels.push({ num: leftLine++, text: line.slice(1) });
      continue;
    }

    if (line.startsWith('+')) {
      pendingAdds.push({ num: rightLine++, text: line.slice(1) });
      continue;
    }

    flushBuffers();
    const ctxText = line.startsWith(' ') ? line.slice(1) : line;
    rows.push({
      leftNum: leftLine++,
      leftText: ctxText,
      leftKind: 'context',
      rightNum: rightLine++,
      rightText: ctxText,
      rightKind: 'context',
    });
  }

  flushBuffers();
  return rows;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);
  const [splitDiff, setSplitDiff] = useState(false);
  const [manualHighlightedLines, setManualHighlightedLines] = useState<Set<number>>(() => new Set());

  const fenceInfo = useMemo(() => parseCodeFenceInfo(language), [language]);
  const isMermaid = fenceInfo.language === 'mermaid';
  const normalizedLang = useMemo(
    () => normalizeCodeLanguage(fenceInfo.language),
    [fenceInfo.language]
  );

  const displayLines = useMemo(() => code.replace(/\n$/, '').split('\n'), [code]);
  const splitRows = useMemo(
    () => (normalizedLang === 'diff' && splitDiff ? parseUnifiedDiffForSplit(code) : []),
    [code, normalizedLang, splitDiff]
  );

  if (isMermaid) {
    return <MermaidDiagramCard source={code} />;
  }

  const toggleLineHighlight = (lineNumber: number) => {
    setManualHighlightedLines((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) next.delete(lineNumber);
      else next.add(lineNumber);
      return next;
    });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-white/15 bg-black/55 shadow-lg max-w-full">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 border-b border-white/10 text-[11px] text-white/60">
        <span className="font-mono uppercase tracking-wider text-white/75 font-semibold">
          {fenceInfo.language || 'code'}
        </span>
        <div className="flex items-center gap-1.5">
          {normalizedLang === 'diff' && (
            <button
              type="button"
              onClick={() => setSplitDiff((prev) => !prev)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded transition ${
                splitDiff ? 'bg-cyan-500/25 text-cyan-200' : 'bg-white/5 hover:bg-white/15 text-white/80'
              }`}
              title={splitDiff ? 'Birleşik Diff Görünümü' : 'Yan Yana Diff Görünümü'}
            >
              {splitDiff ? <List className="w-3 h-3" /> : <Columns2 className="w-3 h-3" />}
              <span>{splitDiff ? 'Birleşik' : 'Yan Yana'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition ${
              wrapLines ? 'bg-white/15 text-white' : 'bg-white/5 hover:bg-white/15 text-white/80'
            }`}
            title="Satır Kaydır"
          >
            <WrapText className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white/80 transition"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
          </button>
        </div>
      </div>

      {normalizedLang === 'diff' && splitDiff ? (
        <div className="overflow-x-auto text-xs font-mono leading-relaxed bg-black/30">
          <div className="grid grid-cols-2 min-w-[540px] border-b border-white/10 text-[10px] uppercase tracking-wider text-white/50 bg-white/[0.03]">
            <div className="px-3 py-1 border-r border-white/10 text-rose-300/80">Önce (-)</div>
            <div className="px-3 py-1 text-emerald-300/80">Sonra (+)</div>
          </div>
          {splitRows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-2 min-w-[540px] border-b border-white/[0.04]">
              <div
                className={`flex items-start gap-2 px-2 py-0.5 border-r border-white/10 ${
                  row.leftKind === 'del'
                    ? 'bg-rose-500/12 text-rose-200'
                    : row.leftKind === 'hunk'
                    ? 'bg-cyan-500/10 text-cyan-300'
                    : row.leftKind === 'empty'
                    ? 'bg-white/[0.02] text-white/25'
                    : 'text-white/80'
                }`}
              >
                <span className="w-7 text-right shrink-0 select-none text-[10px] text-white/35">
                  {row.leftNum ?? ''}
                </span>
                <span className={wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}>
                  {row.leftText ?? ''}
                </span>
              </div>
              <div
                className={`flex items-start gap-2 px-2 py-0.5 ${
                  row.rightKind === 'add'
                    ? 'bg-emerald-500/12 text-emerald-200'
                    : row.rightKind === 'hunk'
                    ? 'bg-cyan-500/10 text-cyan-300'
                    : row.rightKind === 'empty'
                    ? 'bg-white/[0.02] text-white/25'
                    : 'text-white/80'
                }`}
              >
                <span className="w-7 text-right shrink-0 select-none text-[10px] text-white/35">
                  {row.rightNum ?? ''}
                </span>
                <span className={wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}>
                  {row.rightText ?? ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <pre
          className={`p-3 overflow-x-auto text-xs font-mono leading-relaxed ${
            wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
          }`}
        >
          <code>
            {displayLines.map((line, lineIdx) => {
              const lineNum = lineIdx + 1;
              const isHighlighted =
                fenceInfo.highlightedLines.has(lineNum) || manualHighlightedLines.has(lineNum);
              const tokens = tokenizeCodeLine(line, normalizedLang);
              const isDiffAdd = normalizedLang === 'diff' && line.startsWith('+');
              const isDiffDel = normalizedLang === 'diff' && line.startsWith('-');
              return (
                <div
                  key={lineIdx}
                  className={`flex rounded px-1 -mx-1 ${
                    isHighlighted
                      ? 'bg-amber-400/15 border-l-2 border-amber-400'
                      : isDiffAdd
                      ? 'bg-emerald-500/10'
                      : isDiffDel
                      ? 'bg-rose-500/10'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleLineHighlight(lineNum)}
                    title="Satırı vurgula / kaldır"
                    className={`select-none w-8 pr-2 text-right text-[10px] shrink-0 transition ${
                      isHighlighted ? 'text-amber-300 font-bold' : 'text-white/25 hover:text-white/70'
                    }`}
                  >
                    {lineNum}
                  </button>
                  <span className="flex-1 min-w-0">
                    {tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={TOKEN_CLASSES[tok.kind]}>
                        {tok.text}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </code>
        </pre>
      )}
    </div>
  );
};
