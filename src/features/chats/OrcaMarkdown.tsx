import type {ReactNode} from 'react';
import {handleExternalLinkClick} from '../links/externalLink';

type TableAlign = 'left' | 'center' | 'right';

function isSafeImageSrc(src: string): boolean {
  return (
    /^https?:\/\//i.test(src) ||
    src.startsWith('./api/') ||
    src.startsWith('/api/') ||
    src.startsWith('data:image/')
  );
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;
    if (ch === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i += 1;
    } else if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableDelimiter(line: string, expectedCols: number): TableAlign[] | null {
  if (!line.includes('|') || !line.includes('-')) return null;
  const cells = splitTableCells(line);
  if (cells.length === 0 || cells.length !== expectedCols) return null;
  const aligns: TableAlign[] = [];
  for (const c of cells) {
    if (!/^:?-{3,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

function renderFormattedText(text: string, keyPrefix: string): ReactNode {
  const tokenRe = /(\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*\n]+)\*)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      out.push(text.slice(last, m.index));
    }
    if (m[2] !== undefined) {
      out.push(<strong key={`${keyPrefix}-b-${m.index}`}>{m[2]}</strong>);
    } else if (m[3] !== undefined) {
      out.push(<del key={`${keyPrefix}-d-${m.index}`}>{m[3]}</del>);
    } else if (m[4] !== undefined) {
      out.push(<em key={`${keyPrefix}-i-${m.index}`}>{m[4]}</em>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    out.push(text.slice(last));
  }
  return out.length > 0 ? out : text;
}

export function renderInlineMarkdown(text: string): ReactNode {
  const parts: ReactNode[] = [];
  const inlineRe =
    /!\[([^\]]*)\]\(([^)\s]+)\)|`([^`\n]+)`|\[((?:[^\[\]]|\[[^\]]*\])+)\]\((https?:\/\/[^\s)]+|file:\/\/[^\s)]+|conversation:\/\/[^\s)]+|item:\d+|\.?\/api\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = inlineRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        renderFormattedText(text.slice(lastIndex, match.index), `txt-${match.index}`),
      );
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      const alt = match[1] || 'image';
      const src = match[2];
      if (isSafeImageSrc(src)) {
        parts.push(
          <img
            key={`img-${match.index}`}
            src={src}
            alt={alt}
            loading="lazy"
            className="orca-md-image"
          />,
        );
      } else {
        parts.push(
          <span key={`imgref-${match.index}`} className="orca-md-file-ref">
            {alt}
          </span>,
        );
      }
      lastIndex = match.index + match[0].length;
      continue;
    }

    if (match[3] !== undefined) {
      parts.push(
        <code key={`code-${match.index}`} className="orca-md-inline-code">
          {match[3]}
        </code>,
      );
      lastIndex = match.index + match[0].length;
      continue;
    }

    if (match[4] !== undefined && match[5] !== undefined) {
      const label = match[4];
      const href = match[5];
      if (href.startsWith('file://')) {
        const cleanFile = decodeURIComponent(href.slice('file://'.length));
        parts.push(
          <span
            key={`file-${match.index}`}
            className="orca-md-file-ref"
            title={cleanFile}>
            {label}
          </span>,
        );
      } else if (href.startsWith('item:') || href.startsWith('conversation://')) {
        parts.push(
          <span key={`itm-${match.index}`} className="orca-md-item-ref">
            {label}
          </span>,
        );
      } else {
        parts.push(
          <a
            key={`lnk-${match.index}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="orca-md-link"
            onClick={(event) => handleExternalLinkClick(event, href)}>
            {renderFormattedText(label, `lnklbl-${match.index}`)}
          </a>,
        );
      }
      lastIndex = match.index + match[0].length;
      continue;
    }

    const rawUrl = match[6]!;
    const trimmedUrl = rawUrl.replace(/[).,;!?]+$/, '');
    const trailing = rawUrl.slice(trimmedUrl.length);
    parts.push(
      <a
        key={`bare-${match.index}`}
        href={trimmedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="orca-md-link"
        onClick={(event) => handleExternalLinkClick(event, trimmedUrl)}>
        {trimmedUrl}
      </a>,
    );
    if (trailing) {
      parts.push(trailing);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(renderFormattedText(text.slice(lastIndex), `tail-${lastIndex}`));
  }
  return parts.length > 0 ? parts : text;
}

export function renderOrcaMarkdown(text: string): ReactNode[] {
  const lines = text.split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) {
        codeLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push(
        <pre key={`code-${i}`} className="orca-md-pre" data-no-swipe-back="true">
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      nodes.push(<hr key={`hr-${i}`} className="orca-md-hr" />);
      i += 1;
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length) {
      const headerCells = splitTableCells(trimmed);
      const aligns =
        headerCells.length >= 2
          ? parseTableDelimiter(lines[i + 1]!.trim(), headerCells.length)
          : null;
      if (aligns) {
        const bodyRows: string[][] = [];
        let r = i + 2;
        while (r < lines.length) {
          const rowLine = lines[r]!.trim();
          if (!rowLine || !rowLine.includes('|')) break;
          const rowCells = splitTableCells(rowLine);
          const normalized = headerCells.map((_, colIdx) => rowCells[colIdx] ?? '');
          bodyRows.push(normalized);
          r += 1;
        }
        nodes.push(
          <div
            key={`tbl-${i}`}
            className="orca-md-table-wrap"
            data-no-swipe-back="true">
            <table className="orca-md-table">
              <thead>
                <tr>
                  {headerCells.map((cell, cIdx) => (
                    <th key={cIdx} style={{textAlign: aligns[cIdx]}}>
                      {renderInlineMarkdown(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} style={{textAlign: aligns[cIdx]}}>
                        {renderInlineMarkdown(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        i = r;
        continue;
      }
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      nodes.push(
        <p key={`h-${i}`} className="orca-md-heading">
          {renderInlineMarkdown(heading[2]!)}
        </p>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ''));
        i += 1;
      }
      nodes.push(
        <blockquote key={`q-${i}`} className="orca-md-quote">
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx} className="orca-md-p">
              {renderInlineMarkdown(ql)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    const bullet = trimmed.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i]!.trim().match(/^[-*]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]!);
        i += 1;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="orca-md-list">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    const numbered = trimmed.match(/^\d+\.\s+(.+)$/);
    if (numbered) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i]!.trim().match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1]!);
        i += 1;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="orca-md-list">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} className="orca-md-p">
        {renderInlineMarkdown(rawLine)}
      </p>,
    );
    i += 1;
  }

  return nodes;
}
