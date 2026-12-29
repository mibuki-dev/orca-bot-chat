#!/usr/bin/env node
// Check the public repository for fonts, executables, archives, and oversized content.
//
// Usage:
//   node scripts/check-plugin-tree.mjs               all git tracked files
//   node scripts/check-plugin-tree.mjs <path>...    given files or directories
//   node scripts/check-plugin-tree.mjs --self-test

import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname, join, relative, resolve, sep} from 'node:path';

const MAX_FILES = 2000;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const FONT_EXTENSIONS = new Set(['.ttf', '.otf', '.ttc', '.woff', '.woff2', '.eot']);
const ARCHIVE_EXTENSIONS = new Set([
  '.zip', '.tar', '.gz', '.tgz', '.bz2', '.xz', '.7z', '.rar', '.zst', '.lz4',
  '.dmg', '.iso', '.cab', '.jar', '.war', '.apk', '.deb', '.rpm', '.msi', '.pkg', '.whl', '.nupkg',
]);
const EXECUTABLE_EXTENSIONS = new Set(['.exe', '.dll', '.so', '.dylib', '.bin', '.com', '.msi', '.appimage']);
const SKIP_DIRS = new Set(['.git', 'node_modules']);
const USAGE = `Usage:
  node scripts/check-plugin-tree.mjs            check all git tracked files
  node scripts/check-plugin-tree.mjs <path>...   check the given files or directories
  node scripts/check-plugin-tree.mjs --self-test run the self test`;

function git(args, cwd) {
  const result = spawnSync('git', args, {cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  return !result.error && result.status === 0 ? result.stdout : null;
}

function listTracked(root) {
  const stdout = git(['ls-files', '-z'], root);
  if (stdout === null) throw new Error('git ls-files failed');
  return stdout.split('\0').filter(Boolean).map((path) => join(root, path));
}

function walkFiles(directory, out = []) {
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function hasBinaryExecutableMagic(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return true;
  }
  const machO = [
    [0xfe, 0xed, 0xfa, 0xce],
    [0xce, 0xfa, 0xed, 0xfe],
    [0xfe, 0xed, 0xfa, 0xcf],
    [0xcf, 0xfa, 0xed, 0xfe],
    [0xca, 0xfe, 0xba, 0xbe],
  ];
  if (buffer.length >= 4 && machO.some((magic) => magic.every((byte, index) => buffer[index] === byte))) {
    return true;
  }
  return buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a;
}

function scanFile(file, displayPath) {
  const problems = [];
  const ext = extname(file).toLowerCase();
  if (FONT_EXTENSIONS.has(ext)) problems.push(['font', displayPath]);
  if (ARCHIVE_EXTENSIONS.has(ext)) problems.push(['archive', displayPath]);
  if (EXECUTABLE_EXTENSIONS.has(ext)) problems.push(['executable', displayPath]);
  if (problems.length === 0) {
    const head = readFileSync(file).subarray(0, 8);
    if (hasBinaryExecutableMagic(head)) problems.push(['executable', displayPath]);
  }
  return problems;
}

function check(files, base) {
  const findings = [];
  let totalBytes = 0;
  for (const file of [...new Set(files)].sort()) {
    const stats = statSync(file);
    totalBytes += stats.size;
    const displayPath = relative(base, file).split(sep).join('/') || file;
    for (const [kind, path] of scanFile(file, displayPath)) findings.push(`${kind}: ${path}`);
  }
  if (files.length > MAX_FILES) findings.push(`too many files: ${files.length} > ${MAX_FILES}`);
  if (totalBytes > MAX_TOTAL_BYTES) findings.push(`too many bytes: ${totalBytes} > ${MAX_TOTAL_BYTES}`);
  return {findings, fileCount: new Set(files).size, totalBytes};
}

function runSelfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-tree-'));
  try {
    writeFileSync(join(dir, 'ok.mjs'), 'export const ok = true;\n');
    writeFileSync(join(dir, 'font.ttf'), 'font');
    writeFileSync(join(dir, 'bundle.zip'), 'zip');
    writeFileSync(join(dir, 'tool'), Buffer.from([0x7f, 0x45, 0x4c, 0x46, 1, 2, 3, 4]));
    writeFileSync(join(dir, 'win.exe'), 'MZ');
    const {findings} = check(walkFiles(dir), dir);
    const expected = [
      'archive: bundle.zip',
      'executable: tool',
      'executable: win.exe',
      'font: font.ttf',
    ];
    for (const line of expected) {
      if (!findings.includes(line)) throw new Error(`self test failed: did not detect ${line}: ${findings.join(', ')}`);
    }
    if (findings.length !== expected.length) throw new Error(`self test failed: extra findings: ${findings.join(', ')}`);
    return true;
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

function main(argv) {
  if (argv.includes('--self-test')) {
    try {
      runSelfTest();
      console.log('self-test: passed');
      return 0;
    } catch (error) {
      console.error(error.message);
      return 1;
    }
  }
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  const cwd = process.cwd();
  const paths = argv.filter((arg) => arg !== '--');
  let files;
  let base = cwd;
  if (paths.length === 0) {
    const rootText = git(['rev-parse', '--show-toplevel'], cwd);
    if (!rootText) {
      console.error('Run inside git or pass the paths to check.');
      return 2;
    }
    base = rootText.trim();
    try {
      files = listTracked(base);
    } catch (error) {
      console.error(error.message);
      return 2;
    }
  } else {
    files = [];
    for (const arg of paths) {
      const target = resolve(cwd, arg);
      if (!existsSync(target)) {
        console.error(`Not found: ${arg}`);
        return 2;
      }
      if (statSync(target).isDirectory()) files.push(...walkFiles(target));
      else files.push(target);
    }
  }
  const {findings, fileCount, totalBytes} = check(files, base);
  for (const finding of findings) console.log(finding);
  if (findings.length === 0) {
    console.log(`No problems (${fileCount} files, ${totalBytes} bytes).`);
    return 0;
  }
  return 1;
}

process.exitCode = main(process.argv.slice(2));
