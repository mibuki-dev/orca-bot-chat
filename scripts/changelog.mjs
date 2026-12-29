// Shared CHANGELOG.md lookup for the release notes.
export function sectionForVersion(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const heading = new RegExp(`^##\\s+\\[?v?${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]?\\s*$`);
  const start = lines.findIndex((line) => heading.test(line.trim()));
  if (start < 0) return '';
  let end = start + 1;
  while (end < lines.length && !/^##\s/.test(lines[end])) end += 1;
  return lines.slice(start + 1, end).join('\n').trim();
}
