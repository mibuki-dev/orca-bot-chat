#!/usr/bin/env node
// Print the GitHub Release body: the CHANGELOG.md section for this version.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sectionForVersion} from './changelog.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ref = (process.env.GITHUB_REF_NAME || '').trim();
const tagVersion = /^v\d+\.\d+\.\d+$/.test(ref) ? ref.slice(1) : '';
const version = tagVersion || JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const section = sectionForVersion(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), version);
if (!section) throw new Error(`CHANGELOG.md has no section for ${version}`);
console.log(section);
