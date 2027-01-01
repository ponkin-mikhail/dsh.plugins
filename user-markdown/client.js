window.__ModuleLoader__.load({
  id: '@local/user-markdown',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const CODE_FONT = 'var(--dsw-font-markdown-code-block, ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace)';
    const CODE_BG = 'var(--dsw-alias-markdown-code-block, var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.14)))';
    const BORDER = 'var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.28))';
    const LINK_COLOR = 'var(--dsw-alias-brand-primary, var(--dsw-alias-state-business-primary, #4a65e8))';

    const S = {
      root: {
        display: 'block',
        whiteSpace: 'normal',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word',
        color: 'inherit',
        textAlign: 'start',
      },
      inline: { whiteSpace: 'normal', color: 'inherit' },
      p: { margin: '0 0 8px', whiteSpace: 'normal' },
      pre: {
        margin: '0 0 8px',
        padding: '10px 12px',
        background: CODE_BG,
        border: '1px solid ' + BORDER,
        borderRadius: 'var(--dsw-radius-lg, 8px)',
        overflowX: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        fontFamily: CODE_FONT,
        fontSize: '0.875em',
        lineHeight: 1.55,
        color: 'var(--dsw-alias-label-primary, inherit)',
        textAlign: 'left',
      },
      codeText: {
        fontFamily: 'inherit',
        fontSize: 'inherit',
        lineHeight: 'inherit',
        background: 'none',
        padding: 0,
        color: 'inherit',
        whiteSpace: 'inherit',
      },
      inlineCode: {
        fontFamily: CODE_FONT,
        fontSize: '0.875em',
        background: CODE_BG,
        borderRadius: '4px',
        padding: '1px 5px',
        whiteSpace: 'pre-wrap',
      },
      link: { color: LINK_COLOR, textDecoration: 'underline', textUnderlineOffset: '2px', cursor: 'pointer' },
      quote: {
        margin: '0 0 8px',
        padding: '2px 0 2px 12px',
        borderLeft: '3px solid ' + BORDER,
        color: 'var(--dsw-alias-label-secondary, inherit)',
        whiteSpace: 'normal',
      },
      list: { margin: '0 0 8px', paddingLeft: '1.5em', whiteSpace: 'normal' },
      li: { margin: '0' },
      hr: { margin: '10px 0', border: 'none', borderTop: '1px solid ' + BORDER, height: 0 },
      tableWrap: { margin: '0 0 8px', overflowX: 'auto', whiteSpace: 'normal' },
      table: { borderCollapse: 'collapse', fontSize: '0.95em', lineHeight: 1.5 },
      th: {
        border: '1px solid ' + BORDER,
        padding: '4px 10px',
        fontWeight: 600,
        background: 'var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08))',
      },
      td: { border: '1px solid ' + BORDER, padding: '4px 10px' },
    };

    function headingStyle(level) {
      return {
        margin: '0 0 8px',
        fontSize: level === 1 ? '1.35em' : level === 2 ? '1.2em' : level === 3 ? '1.1em' : '1em',
        fontWeight: 650,
        lineHeight: 1.35,
        whiteSpace: 'normal',
      };
    }

    function leadingSpaces(line) {
      const match = /^[ \t]*/.exec(line);
      return match ? match[0].length : 0;
    }

    function listMarker(line) {
      const match = /^(\s*)([-*+]|\d+[.)])(\s+)(.*)$/.exec(line);
      if (!match) return null;
      const indent = match[1].length;
      const token = match[2];
      const ordered = /\d/.test(token[0]);
      return {
        indent,
        ordered,
        start: ordered ? parseInt(token, 10) : 1,
        content: match[4],
        contentIndent: indent + token.length + match[3].length,
      };
    }

    function isFenceLine(line) {
      return /^ {0,3}(`{3,}|~{3,})/.test(line);
    }

    function isHeadingLine(line) {
      return /^ {0,3}#{1,6}[ \t]+/.test(line);
    }

    function isHrLine(line) {
      return /^ {0,3}(?:([-*_])(?:[ \t]*\1){2,})[ \t]*$/.test(line);
    }

    function isQuoteLine(line) {
      return /^ {0,3}>/.test(line);
    }

    function isBlockStart(line) {
      return isFenceLine(line) || isHeadingLine(line) || isHrLine(line) || isQuoteLine(line) || listMarker(line) !== null;
    }

    function splitTableRow(line) {
      let source = line.trim();
      if (source.startsWith('|')) source = source.slice(1);
      if (source.endsWith('|') && !source.endsWith('\\|')) source = source.slice(0, -1);
      const cells = [];
      let current = '';
      for (let i = 0; i < source.length; i += 1) {
        const ch = source[i];
        if (ch === '\\' && source[i + 1] === '|') {
          current += '|';
          i += 1;
          continue;
        }
        if (ch === '|') {
          cells.push(current.trim());
          current = '';
          continue;
        }
        current += ch;
      }
      cells.push(current.trim());
      return cells;
    }

    function isDelimiterRow(line) {
      if (line.indexOf('|') === -1) return false;
      const cells = splitTableRow(line);
      return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
    }

    function alignOf(cell) {
      const left = cell.startsWith(':');
      const right = cell.endsWith(':');
      return left && right ? 'center' : right ? 'right' : 'left';
    }

    function isTableStart(lines, index) {
      return lines[index].indexOf('|') !== -1
        && index + 1 < lines.length
        && isDelimiterRow(lines[index + 1]);
    }

    function parseList(lines, start) {
      const first = listMarker(lines[start]);
      const baseIndent = first.indent;
      const ordered = first.ordered;
      const items = [];
      let index = start;
      let current = null;
      while (index < lines.length) {
        const line = lines[index];
        if (/^\s*$/.test(line)) {
          let next = index + 1;
          while (next < lines.length && /^\s*$/.test(lines[next])) next += 1;
          if (next >= lines.length) break;
          const nextLine = lines[next];
          const nextMarker = listMarker(nextLine);
          const nextIndent = leadingSpaces(nextLine);
          if (nextMarker && nextMarker.indent === baseIndent && nextMarker.ordered === ordered) {
            index = next;
            continue;
          }
          if (current && nextIndent > baseIndent) {
            current.lines.push('');
            index += 1;
            continue;
          }
          break;
        }
        const marker = listMarker(line);
        const indent = leadingSpaces(line);
        if (marker && marker.indent === baseIndent && marker.ordered === ordered) {
          current = { lines: [marker.content], contentIndent: marker.contentIndent };
          items.push(current);
          index += 1;
          continue;
        }
        if (current && indent > baseIndent) {
          const strip = Math.min(current.contentIndent, indent);
          current.lines.push(line.slice(strip));
          index += 1;
          continue;
        }
        break;
      }
      return {
        block: {
          type: 'list',
          ordered,
          start: first.start,
          items: items.map(item => ({ blocks: parseBlocks(item.lines.join('\n')) })),
        },
        next: index,
      };
    }

    function parseBlocks(text) {
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      const blocks = [];
      let index = 0;
      while (index < lines.length) {
        const line = lines[index];
        if (/^\s*$/.test(line)) {
          index += 1;
          continue;
        }

        const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (fence) {
          const marker = fence[1][0];
          const length = fence[1].length;
          const info = fence[2].trim();
          const close = new RegExp('^ {0,3}' + (marker === '`' ? '`' : '~') + '{' + length + ',}\\s*$');
          const content = [];
          index += 1;
          while (index < lines.length && !close.test(lines[index])) {
            content.push(lines[index]);
            index += 1;
          }
          if (index < lines.length) index += 1;
          blocks.push({ type: 'code', lang: info.split(/\s+/)[0] || '', text: content.join('\n') });
          continue;
        }

        const heading = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
        if (heading) {
          blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
          index += 1;
          continue;
        }

        if (isHrLine(line)) {
          blocks.push({ type: 'hr' });
          index += 1;
          continue;
        }

        if (isQuoteLine(line)) {
          const inner = [];
          while (index < lines.length && isQuoteLine(lines[index])) {
            inner.push(lines[index].replace(/^ {0,3}> ?/, ''));
            index += 1;
          }
          blocks.push({ type: 'quote', text: inner.join('\n') });
          continue;
        }

        if (listMarker(line)) {
          const parsed = parseList(lines, index);
          blocks.push(parsed.block);
          index = parsed.next;
          continue;
        }

        if (isTableStart(lines, index)) {
          const header = splitTableRow(lines[index]);
          const aligns = splitTableRow(lines[index + 1]).map(alignOf);
          const rows = [];
          index += 2;
          while (index < lines.length && lines[index].trim() !== '' && lines[index].indexOf('|') !== -1 && !isBlockStart(lines[index])) {
            rows.push(splitTableRow(lines[index]));
            index += 1;
          }
          blocks.push({ type: 'table', header, aligns, rows });
          continue;
        }

        const paragraph = [];
        while (index < lines.length && !/^\s*$/.test(lines[index]) && !isBlockStart(lines[index]) && !isTableStart(lines, index)) {
          paragraph.push(lines[index]);
          index += 1;
        }
        if (paragraph.length === 0) {
          paragraph.push(lines[index]);
          index += 1;
        }
        blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
      }
      return blocks;
    }

    function safeUrl(url) {
      if (!url) return '';
      const trimmed = url.trim();
      if (!trimmed) return '';
      if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
        return /^(https?:|mailto:)/i.test(trimmed) ? trimmed : '';
      }
      return trimmed;
    }

    function findLink(text, start) {
      if (text[start] !== '[') return null;
      let depth = 0;
      let i = start;
      for (; i < text.length; i += 1) {
        const ch = text[i];
        if (ch === '\\') {
          i += 1;
          continue;
        }
        if (ch === '[') depth += 1;
        else if (ch === ']') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      if (i >= text.length || text[i + 1] !== '(') return null;
      const labelEnd = i;
      let j = i + 2;
      let paren = 0;
      let destEnd = -1;
      for (; j < text.length; j += 1) {
        const ch = text[j];
        if (ch === '\\') {
          j += 1;
          continue;
        }
        if (ch === '(') paren += 1;
        else if (ch === ')') {
          if (paren === 0) {
            destEnd = j;
            break;
          }
          paren -= 1;
        }
      }
      if (destEnd === -1) return null;
      let destination = text.slice(labelEnd + 2, destEnd).trim();
      if (destination.startsWith('<') && destination.indexOf('>') !== -1) {
        destination = destination.slice(1, destination.indexOf('>'));
      } else {
        destination = destination.split(/\s+/)[0] || '';
      }
      return {
        label: text.slice(start + 1, labelEnd),
        url: destination,
        end: destEnd + 1,
      };
    }

    function parseInline(text, keyPrefix) {
      const out = [];
      let index = 0;
      let buffer = '';
      const flush = () => {
        if (buffer !== '') {
          out.push(buffer);
          buffer = '';
        }
      };
      while (index < text.length) {
        const ch = text[index];
        if (ch === '\\' && index + 1 < text.length && /[\\`*_{}\[\]()#+\-.!~>|]/.test(text[index + 1])) {
          buffer += text[index + 1];
          index += 2;
          continue;
        }
        if (ch === '`') {
          let run = 1;
          while (text[index + run] === '`') run += 1;
          const fence = '`'.repeat(run);
          const end = text.indexOf(fence, index + run);
          if (end !== -1) {
            let code = text.slice(index + run, end).replace(/\n/g, ' ');
            if (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '') {
              code = code.slice(1, -1);
            }
            flush();
            out.push(h('code', { key: keyPrefix + 'c' + index, style: S.inlineCode }, code));
            index = end + run;
            continue;
          }
        }
        if ((ch === '*' || ch === '_') && text[index + 1] === ch) {
          const marker = ch + ch;
          const end = text.indexOf(marker, index + 2);
          if (end !== -1 && end > index + 2) {
            flush();
            out.push(h('strong', { key: keyPrefix + 'b' + index, style: { fontWeight: 600 } },
              parseInline(text.slice(index + 2, end), keyPrefix + 'b' + index + '-')));
            index = end + 2;
            continue;
          }
        }
        if (ch === '~' && text[index + 1] === '~') {
          const end = text.indexOf('~~', index + 2);
          if (end !== -1 && end > index + 2) {
            flush();
            out.push(h('del', { key: keyPrefix + 's' + index }, parseInline(text.slice(index + 2, end), keyPrefix + 's' + index + '-')));
            index = end + 2;
            continue;
          }
        }
        if (ch === '*' || ch === '_') {
          const previous = index > 0 ? text[index - 1] : '';
          const next = text[index + 1] || '';
          if (ch === '_' && /\w/.test(previous) && /\w/.test(next)) {
            buffer += ch;
            index += 1;
            continue;
          }
          const end = text.indexOf(ch, index + 1);
          if (end > index + 1 && next && !/\s/.test(next) && !/\s/.test(text[end - 1])) {
            flush();
            out.push(h('em', { key: keyPrefix + 'i' + index, style: { fontStyle: 'italic' } },
              parseInline(text.slice(index + 1, end), keyPrefix + 'i' + index + '-')));
            index = end + 1;
            continue;
          }
        }
        if (ch === '!' && text[index + 1] === '[') {
          const image = findLink(text, index + 1);
          if (image) {
            flush();
            out.push(h('span', { key: keyPrefix + 'g' + index }, parseInline(image.label, keyPrefix + 'g' + index + '-')));
            index = image.end;
            continue;
          }
        }
        if (ch === '[') {
          const link = findLink(text, index);
          if (link) {
            flush();
            const url = safeUrl(link.url);
            const label = parseInline(link.label, keyPrefix + 'a' + index + '-');
            out.push(url
              ? h('a', { key: keyPrefix + 'a' + index, href: url, target: '_blank', rel: 'noreferrer noopener', style: S.link }, label)
              : h('span', { key: keyPrefix + 'a' + index }, label));
            index = link.end;
            continue;
          }
        }
        if (ch === '<') {
          const auto = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/.exec(text.slice(index));
          if (auto) {
            flush();
            out.push(h('a', { key: keyPrefix + 'u' + index, href: auto[1], target: '_blank', rel: 'noreferrer noopener', style: S.link }, auto[1]));
            index += auto[0].length;
            continue;
          }
        }
        buffer += ch;
        index += 1;
      }
      flush();
      return out;
    }

    function renderInlineLines(text, keyPrefix) {
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      const out = [];
      lines.forEach((line, index) => {
        if (index > 0) out.push(h('br', { key: keyPrefix + 'br' + index }));
        out.push(...parseInline(line, keyPrefix + 'l' + index + '-'));
      });
      return out;
    }

    function renderBlocks(blocks, keyPrefix, tight) {
      return blocks.map((block, index) => {
        const last = index === blocks.length - 1;
        const gap = last ? '0' : (tight ? '4px' : '8px');
        switch (block.type) {
          case 'paragraph':
            return h('p', { key: keyPrefix + 'p' + index, style: { ...S.p, marginBottom: gap } },
              renderInlineLines(block.text, keyPrefix + 'p' + index + '-'));
          case 'heading':
            return h('h' + block.level, { key: keyPrefix + 'h' + index, style: { ...headingStyle(block.level), marginBottom: gap } },
              renderInlineLines(block.text, keyPrefix + 'h' + index + '-'));
          case 'code':
            return h('pre', { key: keyPrefix + 'c' + index, style: { ...S.pre, marginBottom: gap }, 'data-lang': block.lang || undefined },
              h('code', { style: S.codeText }, block.text));
          case 'hr':
            return h('hr', { key: keyPrefix + 'r' + index, style: { ...S.hr, marginBottom: gap } });
          case 'quote':
            return h('blockquote', { key: keyPrefix + 'q' + index, style: { ...S.quote, marginBottom: gap } },
              renderBlocks(parseBlocks(block.text), keyPrefix + 'q' + index + '-', true));
          case 'list':
            return h(block.ordered ? 'ol' : 'ul', {
              key: keyPrefix + 'l' + index,
              start: block.ordered && block.start !== 1 ? block.start : undefined,
              style: { ...S.list, marginBottom: gap },
            }, block.items.map((item, itemIndex) => h('li', {
              key: keyPrefix + 'i' + index + '-' + itemIndex,
              style: S.li,
            }, renderBlocks(item.blocks, keyPrefix + 'i' + index + '-' + itemIndex + '-', true))));
          case 'table': {
            const headerCells = block.header.map((cell, cellIndex) => h('th', {
              key: keyPrefix + 'th' + cellIndex,
              style: { ...S.th, textAlign: block.aligns[cellIndex] || 'left' },
            }, renderInlineLines(cell, keyPrefix + 'th' + cellIndex + '-')));
            const bodyRows = block.rows.map((row, rowIndex) => h('tr', {
              key: keyPrefix + 'tr' + rowIndex,
            }, row.map((cell, cellIndex) => h('td', {
              key: keyPrefix + 'td' + rowIndex + '-' + cellIndex,
              style: { ...S.td, textAlign: block.aligns[cellIndex] || 'left' },
            }, renderInlineLines(cell, keyPrefix + 'td' + rowIndex + '-' + cellIndex + '-')))));
            return h('div', { key: keyPrefix + 't' + index, style: { ...S.tableWrap, marginBottom: gap } },
              h('table', { style: S.table },
                h('thead', null, h('tr', null, headerCells)),
                bodyRows.length ? h('tbody', null, bodyRows) : null));
          }
          default:
            return null;
        }
      });
    }

    function MarkdownUserText(props) {
      const node = props && props.node;
      const raw = props && typeof props.raw === 'string' ? props.raw : '';
      let source = raw;
      if (node && node.data && typeof node.data.text === 'string') source = node.data.text;
      const compute = () => {
        try {
          return { blocks: parseBlocks(source), error: null };
        } catch (error) {
          return { blocks: null, error };
        }
      };
      const result = typeof React.useMemo === 'function' ? React.useMemo(compute, [source]) : compute();
      if (result.error || !result.blocks) {
        return h('span', { style: { whiteSpace: 'pre-wrap' } }, source);
      }
      if (source === '') return null;
      if (result.blocks.length === 0) {
        return h('span', { style: { whiteSpace: 'inherit' } }, source);
      }
      const inlineOnly = result.blocks.every(block => block.type === 'paragraph');
      try {
        if (inlineOnly) {
          return h('span', { 'data-user-markdown': 'inline', style: S.inline },
            renderInlineLines(source, 'umi-'));
        }
        return h('div', { 'data-user-markdown': 'block', style: S.root },
          renderBlocks(result.blocks, 'um-', false));
      } catch (error) {
        return h('span', { style: { whiteSpace: 'pre-wrap' } }, source);
      }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
          name: 'conversation.user.text.node',
          key: 'text',
          priority: 50,
        }, MarkdownUserText));
      },
    };
  },
});
