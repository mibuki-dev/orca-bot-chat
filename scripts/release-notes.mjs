#!/usr/bin/env node
// Print the GitHub Release body: the first README sentence and the two demo commands.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lines = readFileSync(join(root, 'README.md'), 'utf8').split(/\r?\n/);
const firstSentence = lines.find((line) => line.trim() && !line.startsWith('#'))?.trim();
const demoHeading = lines.findIndex((line) => line.trim() === '## Try the demo');
if (!firstSentence || demoHeading < 0) {
  throw new Error('Could not read the intro and demo steps from README.md');
}
let fenceStart = -1;
for (let index = demoHeading + 1; index < lines.length; index += 1) {
  if (lines[index].trim() === '```sh') {
    fenceStart = index + 1;
    break;
  }
}
if (fenceStart < 0) throw new Error('README.md has no code block under ## Try the demo');
const commands = [];
for (let index = fenceStart; index < lines.length && lines[index].trim() !== '```'; index += 1) {
  if (lines[index].trim()) commands.push(lines[index].trim());
}
if (commands.length < 2) throw new Error('README.md demo steps have fewer than two lines');

console.log(`${firstSentence}\n\n\`\`\`sh\n${commands[0]}\n${commands[1]}\n\`\`\``);
