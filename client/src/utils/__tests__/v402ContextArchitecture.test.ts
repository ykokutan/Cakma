import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      out.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('v4.0.2 Domain Context Architecture', () => {
  it('ensures useSocket() is completely eliminated from all client source files', () => {
    const srcRoot = path.resolve(__dirname, '../..');
    const files = walkTsFiles(srcRoot);
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/\buseSocket\b/.test(content)) {
        offenders.push(path.relative(srcRoot, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('provides all 5 domain contexts (Auth, Chat, Voice, Social, Workspace)', () => {
    const ctxRoot = path.resolve(__dirname, '../../context');
    for (const name of [
      'AuthContext.tsx',
      'ChatContext.tsx',
      'VoiceContext.tsx',
      'SocialContext.tsx',
      'WorkspaceContext.tsx',
    ]) {
      expect(fs.existsSync(path.join(ctxRoot, name))).toBe(true);
    }
  });
});
