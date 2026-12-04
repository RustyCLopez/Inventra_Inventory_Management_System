const fs = require('node:fs/promises');
const path = require('node:path');
const prettier = require('prettier');

const root = path.join(__dirname, '..');
const views = path.join(root, 'views');
const check = process.argv.includes('--check');
const startMarker = '<!-- INVENTRA_FORMAT_START -->';
const endMarker = '<!-- INVENTRA_FORMAT_END -->';

// These partials intentionally open or close tags in another included file.
const boundaries = {
  'partials/head.ejs': { suffix: `${endMarker}</body></html>` },
  'partials/start.ejs': { suffix: `${endMarker}</main></div>` },
  'partials/end.ejs': { prefix: `<html><body><div><main>${startMarker}`, dedent: 4 },
  'auth/login.ejs': { prefix: `<html><body>${startMarker}`, dedent: 4 },
  'error.ejs': { prefix: `<html><body>${startMarker}`, dedent: 4 },
};

async function filesIn(directory) {
  const result = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await filesIn(file)));
    else if (entry.name.endsWith('.ejs')) result.push(file);
  }
  return result;
}

async function formatJavaScript(source, options) {
  const tags = /<%([=-]?)([\s\S]*?)%>/g;
  let result = '';
  let cursor = 0;
  for (const match of source.matchAll(tags)) {
    const [, output, original] = match;
    const code = original.trim();
    let formatted = code;

    if (code && !code.startsWith('#')) {
      const boundary = '/* INVENTRA_JS_BOUNDARY */';
      for (const ending of ['', '}', '});', '});\n}']) {
        try {
          const candidate = await prettier.format(`${code}\n${boundary}\n${ending}`, {
            ...options,
            parser: 'babel',
            printWidth: 92,
          });
          formatted = candidate.slice(0, candidate.indexOf(boundary)).trim();
          if (output) formatted = formatted.replace(/;$/, '');
          break;
        } catch {
          // Closing blocks are valid EJS fragments, but not standalone programs.
        }
      }
    }

    const tag = formatted.includes('\n')
      ? `<%${output}\n${formatted
          .split('\n')
          .map((line) => `  ${line}`)
          .join('\n')}\n%>`
      : `<%${output} ${formatted} %>`;
    result += source.slice(cursor, match.index) + tag;
    cursor = match.index + match[0].length;
  }
  return result + source.slice(cursor);
}

function indentControlBlocks(source) {
  let depth = 0;
  let script = null;
  const lines = [];
  for (const line of source.split('\n')) {
    const opening = line.match(/^\s*<%(?![=\-#])([\s\S]*)/);
    if (!script && opening) script = { lines: [], code: '' };
    if (script) {
      script.lines.push(line);
      script.code += `${line}\n`;
      if (!line.includes('%>')) continue;
      const code = script.code
        .replace(/^\s*<%/, '')
        .replace(/%>\s*$/, '')
        .trim();
      const closing = code.match(/^[\s});]+/)?.[0].match(/}/g)?.length || 0;
      const net = (code.match(/{/g)?.length || 0) - (code.match(/}/g)?.length || 0);
      const indent = '  '.repeat(Math.max(0, depth - closing));
      lines.push(...script.lines.map((value) => (value ? indent + value : value)));
      depth = Math.max(0, depth + net);
      script = null;
    } else {
      lines.push(line ? '  '.repeat(depth) + line : line);
    }
  }
  return lines.join('\n');
}

function indentEmbeddedJavaScript(source) {
  let prefix = null;
  return source
    .split('\n')
    .map((line) => {
      if (prefix !== null) {
        const result = prefix + line;
        if (line.includes('%>')) prefix = null;
        return result;
      }
      const opening = line.match(/^(\s*)<%[=-]?\s*$/);
      if (opening) prefix = opening[1];
      return line;
    })
    .join('\n');
}

async function formatTemplate(file, source) {
  const options = await prettier.resolveConfig(file);
  const raw = [];
  // Preserve actual field values and whitespace-sensitive content exactly.
  source = source.replace(
    /<(textarea|pre|script|style|title|option|p)\b((?:<%[\s\S]*?%>|"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/\1\s*>/gi,
    (match, tag, attributes, content) => {
      // Several description paragraphs use CSS white-space: pre-wrap.
      if (tag.toLowerCase() === 'p' && !/^<%=[\s\S]*?%>$/.test(content.trim())) return match;
      const token = `INVENTRA_RAW_CONTENT_${raw.length}`;
      raw.push({ token, content });
      return `<${tag}${attributes}>${token}</${tag}>`;
    }
  );
  // Adjacent output expressions may form one value, such as "+3".
  const outputTags = [...source.matchAll(/<%[=-][\s\S]*?%>/g)];
  const adjacent = [];
  let group = [];
  for (const tag of outputTags) {
    const previous = group.at(-1);
    if (previous && previous.index + previous[0].length !== tag.index) {
      if (group.length > 1) adjacent.push(group);
      group = [];
    }
    group.push(tag);
  }
  if (group.length > 1) adjacent.push(group);
  for (const tags of adjacent.reverse()) {
    const first = tags[0].index;
    const last = tags.at(-1).index + tags.at(-1)[0].length;
    const token = `INVENTRA_RAW_CONTENT_${raw.length}`;
    raw.push({ token, content: source.slice(first, last), literal: true });
    source = source.slice(0, first) + token + source.slice(last);
  }
  source = await formatJavaScript(source, options);
  const relative = path.relative(views, file).split(path.sep).join('/');
  const boundary = boundaries[relative] || {};
  let formatted = await prettier.format(
    `${boundary.prefix || ''}${source}${boundary.suffix || ''}`,
    { ...options, parser: 'html', htmlWhitespaceSensitivity: 'ignore' }
  );
  if (boundary.prefix) formatted = formatted.split(startMarker)[1].replace(/^\n/, '');
  if (boundary.suffix) formatted = formatted.split(endMarker)[0].trimEnd() + '\n';
  if (boundary.dedent) {
    formatted = formatted
      .split('\n')
      .map((line) => line.replace(new RegExp(`^ {1,${boundary.dedent}}`), ''))
      .join('\n');
  }
  formatted = indentControlBlocks(indentEmbeddedJavaScript(formatted));
  for (const { token, content, literal } of raw) {
    formatted = literal
      ? formatted.replace(token, () => content)
      : formatted.replace(new RegExp(`>\\s*${token}\\s*<`), () => `>${content}<`);
  }
  return formatted;
}

async function main() {
  let changed = 0;
  const files = await filesIn(views);
  for (const file of files) {
    const source = await fs.readFile(file, 'utf8');
    const formatted = await formatTemplate(file, source);
    if (formatted !== source) {
      changed++;
      if (check) console.error(`Needs formatting: ${path.relative(root, file)}`);
      else await fs.writeFile(file, formatted);
    }
  }
  if (check && changed) process.exitCode = 1;
  else console.log(`${files.length} EJS templates ${check ? 'checked' : 'formatted'}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
