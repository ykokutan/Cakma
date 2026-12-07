import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const MAX_MAIN_BUNDLE_BYTES = 380 * 1024; // 380 kB
const MAX_NON_TEST_LINES = 799; // strictly < 800

function walkTsFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      walkTsFiles(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const failures = [];

// 1. Verify client main bundle size <= 380 kB
const assetsDir = path.join(repoRoot, 'client', 'dist', 'assets');
if (!fs.existsSync(assetsDir)) {
  failures.push(`Missing built assets directory: ${assetsDir} (run npm run build:all first)`);
} else {
  const indexChunks = fs
    .readdirSync(assetsDir)
    .filter((name) => /^index-.*\.js$/.test(name));
  if (indexChunks.length === 0) {
    failures.push(`No index-*.js bundle found in ${assetsDir}`);
  } else {
    for (const chunk of indexChunks) {
      const stat = fs.statSync(path.join(assetsDir, chunk));
      const kb = (stat.size / 1024).toFixed(2);
      console.log(`[budget] Main bundle ${chunk}: ${kb} kB / ${(MAX_MAIN_BUNDLE_BYTES / 1024).toFixed(0)} kB max`);
      if (stat.size > MAX_MAIN_BUNDLE_BYTES) {
        failures.push(`Main bundle ${chunk} (${stat.size} bytes) exceeds 380 kB (${MAX_MAIN_BUNDLE_BYTES} bytes)`);
      }
    }
  }
}

// 2. Verify all non-test .ts/.tsx files across all 3 workspaces are strictly < 800 lines
const workspaceSrcDirs = [
  path.join(repoRoot, 'client', 'src'),
  path.join(repoRoot, 'server', 'src'),
  path.join(repoRoot, 'dedicated-server', 'src'),
];

let totalCheckedFiles = 0;
let maxLinesObserved = { lines: 0, file: '' };

for (const dir of workspaceSrcDirs) {
  for (const file of walkTsFiles(dir)) {
    totalCheckedFiles += 1;
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/).length;
    const rel = path.relative(repoRoot, file).replace(/\\/g, '/');
    if (lines > maxLinesObserved.lines) {
      maxLinesObserved = { lines, file: rel };
    }
    if (lines > MAX_NON_TEST_LINES) {
      failures.push(`File line limit exceeded (< 800): ${rel} has ${lines} lines`);
    }
    // 3. Verify zero legacy useSocket() references in non-test client source
    if (rel.startsWith('client/src/') && /\buseSocket\b/.test(content)) {
      failures.push(`Legacy useSocket symbol found in non-test client source: ${rel}`);
    }
  }
}

console.log(
  `[budget] Checked ${totalCheckedFiles} non-test .ts/.tsx files (largest: ${maxLinesObserved.file} = ${maxLinesObserved.lines} lines)`
);

if (failures.length > 0) {
  console.error('[budget] FAILED:\n - ' + failures.join('\n - '));
  process.exit(1);
}

console.log('[budget] ALL BUDGET GATES PASSED');
