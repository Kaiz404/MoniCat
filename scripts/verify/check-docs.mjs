// Fails when a doc an agent follows points at a path that isn't in the repo, or carries a dated status
// log. Docs state the current state; git keeps the history. Prints `file:line: message` per finding and
// exits 1 on any. Paths that are gitignored or live outside the repo but are cited on purpose go in
// docs-allow.txt.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALLOW_FILE = join(ROOT, 'scripts', 'verify', 'docs-allow.txt');

export function inScope(file) {
  if (file.split('/').includes('node_modules')) return false;
  if (/^docs\/(research|legal|launch)\//.test(file)) return false;
  if (file.startsWith('docs/') && file.endsWith('.md')) return true;
  if (file.endsWith('README.md') && !file.startsWith('marketing/') && !file.startsWith('.cursor/skills/'))
    return true;
  if (['CONTRIBUTING.md', 'AGENTS.md', 'CLAUDE.md'].includes(file)) return true;
  if (/^\.cursor\/rules\/[^/]+\.mdc$/.test(file)) return true;
  return /^\.claude\/skills\/(moni-[^/]+|web-verify)\/.+\.md$/.test(file);
}

// Prose lines with their 1-based numbers, fenced code blocks and frontmatter blanked out: commands and
// examples in fences are not claims about the tree.
function proseLines(text) {
  const lines = text.split('\n');
  let fence = null;
  let frontmatter = lines[0] === '---';
  return lines.map((line, i) => {
    if (frontmatter) {
      if (i > 0 && line === '---') frontmatter = false;
      return '';
    }
    const open = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length) fence = null;
      return '';
    }
    if (open) {
      fence = open[1];
      return '';
    }
    return line;
  });
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function anchorOf(raw) {
  const hash = raw.trim().replace(/^<(.*)>$/, '$1').replace(/\s+["'(].*$/, '').indexOf('#');
  return hash < 0 ? null : raw.trim().replace(/^<(.*)>$/, '$1').replace(/\s+["'(].*$/, '').slice(hash + 1) || null;
}

function cleanTarget(raw) {
  let target = raw.trim().replace(/^<(.*)>$/, '$1');
  target = target.replace(/\s+["'(].*$/, '');
  target = target.replace(/[#?].*$/, '');
  try {
    target = decodeURIComponent(target);
  } catch {}
  return target;
}

export function looksLikePath(token) {
  if (!token.includes('/') || /\s/.test(token)) return false;
  if (SCHEME.test(token) || token.startsWith('//')) return false;
  if (/[*?[\]{}<>$~`|=,;!'"]/.test(token)) return false;
  if (token.startsWith('/') || token.startsWith('@')) return false;
  if (token.includes('...') || token.includes('…')) return false;
  const path = token.replace(/:\d+(:\d+)?$/, '');
  return /\/$/.test(path) || /\/?[^/]*[^/.]\.[A-Za-z][A-Za-z0-9]{0,9}$/.test(path);
}

// Every repo path a doc cites: markdown link targets and backticked path tokens.
export function references(text) {
  const refs = [];
  proseLines(text).forEach((line, i) => {
    const code = [];
    const prose = line.replace(/(`+)(.+?)\1/g, (_, __, inner) => {
      code.push(inner.trim());
      return ' ';
    });
    for (const m of prose.matchAll(/!?\[[^\]]*\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g)) {
      const raw = m[1];
      if (SCHEME.test(raw) || raw.startsWith('/')) continue;
      const anchor = anchorOf(raw);
      if (raw.startsWith('#')) {
        if (anchor) refs.push({ line: i + 1, target: null, anchor, kind: 'link' });
        continue;
      }
      const target = cleanTarget(raw);
      if (target) refs.push({ line: i + 1, target, anchor, kind: 'link' });
    }
    for (const token of code) {
      if (!looksLikePath(token)) continue;
      refs.push({ line: i + 1, target: token.replace(/:\d+(:\d+)?$/, ''), kind: 'code' });
    }
  });
  return refs;
}

const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
const DATE = `(?:\\d{1,2}\\s+${MONTH}(?:\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2})`;
const STATUS_WORD = '(?:status|update[ds]?|progress|state|changes|as of)';
// The lead of a line: a heading marker or a bold run at its start, after an optional list bullet.
const LEAD = '^\\s*(?:[-*+]\\s+|\\d+\\.\\s+)?(?:#{1,6}\\s+|\\*\\*|__)';

const STATUS_PATTERNS = [
  {
    re: new RegExp(`${LEAD}\\s*${STATUS_WORD}\\b[^\\n*_]{0,12}?[(,:—–-]?\\s*\\(?${DATE}`, 'i'),
    message: 'dated status lead',
  },
  {
    re: new RegExp(`${LEAD}\\s*\\(?${DATE}\\)?\\s*(?:[:—–-]|\\*\\*|__|$)`, 'i'),
    message: 'dated log entry',
  },
  {
    re: /^\s*#{1,6}\s+(?:changelog|change log|changes|history|revision history|update log|updates|status log|progress log)\s*$/i,
    message: 'changelog heading',
  },
];

export function statusLogs(text) {
  const hits = [];
  proseLines(text).forEach((line, i) => {
    const pattern = STATUS_PATTERNS.find(({ re }) => re.test(line));
    if (pattern) hits.push({ line: i + 1, kind: pattern.message, text: line.trim() });
  });
  return hits;
}

export function parseAllow(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/#.*$/, '').trim())
    .filter(Boolean);
}

function allowed(target, allow) {
  return allow.some((entry) =>
    entry.endsWith('/') ? target === entry.slice(0, -1) || target.startsWith(entry) : target === entry,
  );
}

// The bases a doc's relative path may resolve from: its own directory, the repo root, the nearest
// package above it, and every workspace root (rules write `lib/...` meaning apps/mobile).
function bases(doc, tree) {
  const out = [posix.dirname(doc), '.'];
  for (let dir = posix.dirname(doc); dir !== '.'; dir = posix.dirname(dir)) {
    if (tree.packageRoots.has(dir)) {
      out.push(dir);
      break;
    }
  }
  out.push(...tree.workspaces);
  return out;
}

// A backticked path whose first folder is not at the repo root (`capture/occurred-at.ts`, `ui/`) is
// often written under a folder the sentence named earlier, so it also passes when any path in the tree
// ends with it. A path that starts at the root, and any link, must resolve from a base.
// The file a link lands on, for checking its #anchor.
function linkedFile(ref, doc, tree) {
  const path = ref.target.replace(/\/$/, '');
  for (const base of bases(doc, tree)) {
    const full = posix.normalize(posix.join(base, path));
    if (!full.startsWith('..') && tree.files.has(full)) return full;
  }
  return null;
}

// The anchors GitHub gives a markdown file: each heading's slug (lower case, punctuation dropped, each
// space a hyphen, a repeat suffixed -1, -2), plus any explicit id="…".
export function anchorsOf(text) {
  const seen = new Map();
  const out = new Set();
  for (const line of proseLines(text)) {
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/);
    if (heading) {
      const plain = heading[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '');
      const base = plain.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      out.add(n ? `${base}-${n}` : base);
    }
    for (const m of line.matchAll(/\bid=["']([^"']+)["']/g)) out.add(m[1]);
  }
  return out;
}

function resolves(ref, doc, tree) {
  const path = ref.target.replace(/\/$/, '');
  const fromBase = bases(doc, tree).some((base) => {
    const full = posix.normalize(posix.join(base, path));
    return !full.startsWith('..') && (tree.files.has(full) || tree.dirs.has(full));
  });
  if (fromBase || ref.kind === 'link') return fromBase;
  const first = path.replace(/^\.\//, '').split('/')[0];
  if (path.startsWith('../') || tree.topLevel.has(first)) return false;
  const tail = `/${path.replace(/^\.\//, '')}`;
  return tree.suffixable.some((p) => p.endsWith(tail));
}

export function buildTree(paths) {
  const files = new Set(paths);
  const dirs = new Set(['.']);
  for (const file of paths) {
    for (let dir = posix.dirname(file); dir !== '.' && !dirs.has(dir); dir = posix.dirname(dir)) dirs.add(dir);
  }
  const packageRoots = new Set(
    paths.filter((p) => /(^|\/)(package\.json|go\.mod)$/.test(p) && !p.includes('node_modules')).map(posix.dirname),
  );
  const workspaces = [...packageRoots].filter((dir) => /^(apps|packages)\/[^/]+$/.test(dir)).sort();
  const topLevel = new Set(paths.map((p) => p.split('/')[0]));
  const suffixable = [...files, ...dirs];
  return { files, dirs, packageRoots, workspaces, topLevel, suffixable };
}

export function checkDoc(doc, text, tree, allow = [], read = () => null) {
  const findings = [];
  for (const ref of references(text)) {
    if (ref.anchor) {
      const file = ref.target === null ? doc : linkedFile(ref, doc, tree);
      const target = file && /\.mdc?$/.test(file) ? (file === doc ? text : read(file)) : null;
      if (target !== null && !anchorsOf(target).has(decodeURIComponent(ref.anchor).toLowerCase()))
        findings.push({
          file: doc,
          line: ref.line,
          message: `#${ref.anchor} is not a heading in ${file}; link the heading that holds this now`,
        });
    }
    if (ref.target === null) continue;
    if (allowed(ref.target, allow) || resolves(ref, doc, tree)) continue;
    const shown = ref.kind === 'link' ? `link ${ref.target}` : `\`${ref.target}\``;
    findings.push({
      file: doc,
      line: ref.line,
      message: `${shown} does not exist; point at the file that holds this now or delete the sentence (a gitignored or external path that is cited on purpose goes in scripts/verify/docs-allow.txt)`,
    });
  }
  for (const hit of statusLogs(text)) {
    findings.push({
      file: doc,
      line: hit.line,
      message: `${hit.kind}: docs state the current state and git keeps the history; rewrite "${hit.text.slice(0, 60)}${hit.text.length > 60 ? '…' : ''}" as what is true now, or delete it`,
    });
  }
  return findings.sort((a, b) => a.line - b.line);
}

export function checkDocs(root = ROOT) {
  const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
  const tree = buildTree(paths);
  const allow = parseAllow(readFileSync(ALLOW_FILE, 'utf8'));
  return paths
    .filter(inScope)
    .sort()
    .flatMap((doc) => {
      let text;
      try {
        text = readFileSync(join(root, doc), 'utf8');
      } catch {
        return [];
      }
      return checkDoc(doc, text, tree, allow, (file) => {
        try {
          return readFileSync(join(root, file), 'utf8');
        } catch {
          return null;
        }
      });
    });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const findings = checkDocs();
  for (const { file, line, message } of findings) console.log(`${file}:${line}: ${message}`);
  if (findings.length) {
    console.log(`\ncheck-docs: ${findings.length} finding(s)`);
    process.exit(1);
  }
  console.log('check-docs: ok');
}
