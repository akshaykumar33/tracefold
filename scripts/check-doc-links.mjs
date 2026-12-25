// Fails if a relative link in a tracked Markdown file points at nothing.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const listed = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'],
  { encoding: 'utf8' },
);
// The project brief is the owner's text, not documentation we maintain.
const files = listed.split('\n').filter((file) => file && !file.startsWith('prompts/'));

const withoutCode = (text) => text.replace(/^ *```[\s\S]*?^ *```/gm, '').replace(/`[^`\n]*`/g, '');
const slug = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replaceAll(' ', '-');
const anchors = (file) =>
  [...readFileSync(file, 'utf8').matchAll(/^#+ (.+)$/gm)].map(([, heading]) => slug(heading));

const problems = [];
let count = 0;
for (const file of files) {
  for (const [, target] of withoutCode(readFileSync(file, 'utf8')).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(target)) continue;
    count += 1;
    const [relative, anchor] = target.split('#');
    const resolved = relative ? path.join(path.dirname(file), relative) : file;
    if (!existsSync(resolved)) problems.push(`${file}: ${target} does not exist`);
    else if (anchor && !anchors(resolved).includes(anchor)) {
      problems.push(`${file}: ${target} has no such heading`);
    }
  }
}
for (const problem of problems) console.error(problem);
console.log(`Checked ${count} links in ${files.length} files.`);
process.exit(problems.length > 0 ? 1 : 0);
