import katex from "katex";

const KEYWORDS = new Set([
    "as",
    "async",
    "await",
    "break",
    "case",
    "catch",
    "class",
    "const",
    "continue",
    "default",
    "delete",
    "do",
    "else",
    "export",
    "extends",
    "false",
    "finally",
    "for",
    "from",
    "function",
    "if",
    "import",
    "in",
    "instanceof",
    "let",
    "new",
    "null",
    "of",
    "return",
    "static",
    "super",
    "switch",
    "this",
    "throw",
    "true",
    "try",
    "typeof",
    "undefined",
    "var",
    "void",
    "while",
    "with",
    "yield"
]);

const COMMENT_LANGUAGES = new Set([
    "bash",
    "console",
    "py",
    "python",
    "sh",
    "shell",
    "yaml",
    "yml"
]);

const CJK_PATTERN = /[\u3400-\u9fff\uf900-\ufaff]/u;

export function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function parseScalar(raw) {
    const value = raw.trim();
    if (value.startsWith("[") && value.endsWith("]")) {
        const inner = value.slice(1, -1).trim();
        if (!inner) {
            return [];
        }
        return inner.split(",").map((item) => parseScalar(item));
    }

    if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
    ) {
        const quote = value[0];
        const body = value.slice(1, -1);
        return quote === '"'
            ? body.replaceAll('\\"', '"').replaceAll("\\\\", "\\")
            : body.replaceAll("''", "'");
    }

    if (value === "true") {
        return true;
    }
    if (value === "false") {
        return false;
    }
    if (value === "null") {
        return null;
    }
    if (/^-?\d+(?:\.\d+)?$/.test(value)) {
        return Number(value);
    }
    return value;
}

export function parseFrontMatter(source) {
    const normalized = String(source)
        .replace(/^\uFEFF/, "")
        .replaceAll("\r\n", "\n")
        .replaceAll("\r", "\n");

    if (!normalized.startsWith("---\n")) {
        return { data: {}, body: normalized.trim() };
    }

    const lines = normalized.split("\n");
    const closingIndex = lines.findIndex(
        (line, index) => index > 0 && line.trim() === "---"
    );
    if (closingIndex === -1) {
        throw new Error("Front matter is missing a closing --- line");
    }

    const data = {};
    for (const line of lines.slice(1, closingIndex)) {
        if (!line.trim() || line.trimStart().startsWith("#")) {
            continue;
        }
        const separator = line.indexOf(":");
        if (separator === -1) {
            throw new Error(`Invalid front matter line: ${line}`);
        }
        const key = line.slice(0, separator).trim();
        data[key] = parseScalar(line.slice(separator + 1));
    }

    return {
        data,
        body: lines.slice(closingIndex + 1).join("\n").trim()
    };
}

export function slugify(value) {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/[\p{P}\p{S}]+/gu, "-")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

function resolveUrl(url, prefix) {
    const trimmed = String(url).trim();
    if (!trimmed) {
        return "#";
    }
    if (
        /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(
            trimmed
        )
    ) {
        return trimmed;
    }
    if (
        /^(?:https?:|mailto:|tel:|#)/i.test(trimmed) ||
        trimmed.startsWith("//")
    ) {
        return trimmed;
    }
    if (trimmed.startsWith("/")) {
        return `${prefix}${trimmed.slice(1)}`;
    }
    if (trimmed.startsWith("./") || trimmed.startsWith("../")) {
        return trimmed;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
        return "#";
    }
    return `${prefix}${trimmed}`;
}

function renderLink(label, rawUrl, rawTitle, prefix, inlineRenderer) {
    const url = escapeHtml(resolveUrl(rawUrl, prefix));
    const title = rawTitle
        ? ` title="${escapeHtml(rawTitle)}"`
        : "";
    const external = /^https?:/i.test(rawUrl);
    const externalAttrs = external
        ? ' target="_blank" rel="noopener noreferrer"'
        : "";
    return (
        `<a href="${url}"${title}${externalAttrs}>` +
        `${inlineRenderer(label)}</a>`
    );
}

function renderImage(alt, rawUrl, rawTitle, prefix) {
    const url = escapeHtml(resolveUrl(rawUrl, prefix));
    const altText = escapeHtml(alt);
    const title = rawTitle
        ? ` title="${escapeHtml(rawTitle)}"`
        : "";
    return (
        `<img src="${url}" alt="${altText}"${title} ` +
        'loading="lazy" decoding="async">'
    );
}

function isEscaped(text, index) {
    let backslashes = 0;
    for (
        let cursor = index - 1;
        cursor >= 0 && text[cursor] === "\\";
        cursor -= 1
    ) {
        backslashes += 1;
    }
    return backslashes % 2 === 1;
}

function findClosingDelimiter(text, delimiter, startIndex) {
    let index = startIndex;
    while (index < text.length) {
        const found = text.indexOf(delimiter, index);
        if (found === -1) {
            return -1;
        }
        if (!isEscaped(text, found)) {
            return found;
        }
        index = found + delimiter.length;
    }
    return -1;
}

function renderMath(tex, displayMode) {
    return katex.renderToString(String(tex).trim(), {
        displayMode,
        strict: "ignore",
        throwOnError: false,
        trust: false
    });
}

function reserveMath(source, reserve) {
    let output = "";
    let index = 0;

    while (index < source.length) {
        if (source.startsWith("$$", index) && !isEscaped(source, index)) {
            const end = findClosingDelimiter(source, "$$", index + 2);
            const body =
                end === -1 ? "" : source.slice(index + 2, end).trim();
            if (end !== -1 && body) {
                output += reserve(renderMath(body, true));
                index = end + 2;
                continue;
            }
            output += "$$";
            index += 2;
            continue;
        }

        const bracketDelimiter = source.startsWith("\\[", index)
            ? { close: "\\]", displayMode: true }
            : source.startsWith("\\(", index)
              ? { close: "\\)", displayMode: false }
              : null;
        if (bracketDelimiter && !isEscaped(source, index)) {
            const end = findClosingDelimiter(
                source,
                bracketDelimiter.close,
                index + 2
            );
            const body =
                end === -1 ? "" : source.slice(index + 2, end).trim();
            if (end !== -1 && body) {
                output += reserve(
                    renderMath(body, bracketDelimiter.displayMode)
                );
                index = end + 2;
                continue;
            }
            output += source.slice(index, index + 2);
            index += 2;
            continue;
        }

        if (
            source[index] === "$" &&
            !isEscaped(source, index) &&
            source[index - 1] !== "$" &&
            source[index + 1] !== "$"
        ) {
            const next = source[index + 1];
            if (next && !/\s/.test(next)) {
                let cursor = index + 1;
                let end = -1;
                while (
                    cursor < source.length &&
                    source[cursor] !== "\n"
                ) {
                    if (
                        source[cursor] === "$" &&
                        !isEscaped(source, cursor) &&
                        source[cursor - 1] !== "$" &&
                        source[cursor + 1] !== "$" &&
                        !/\s/.test(source[cursor - 1])
                    ) {
                        end = cursor;
                        break;
                    }
                    cursor += 1;
                }
                if (end !== -1) {
                    output += reserve(
                        renderMath(
                            source.slice(index + 1, end),
                            false
                        )
                    );
                    index = end + 1;
                    continue;
                }
            }
        }

        output += source[index];
        index += 1;
    }

    return output;
}

export function renderInline(source, prefix = "./") {
    const tokens = [];
    const reserve = (html) => {
        const id = tokens.length;
        tokens.push(html);
        return `\u0000TOKEN${id}\u0001`;
    };

    let text = String(source);
    text = text.replace(/`([^`\n]+)`/g, (_match, code) =>
        reserve(`<code>${escapeHtml(code)}</code>`)
    );
    text = reserveMath(text, reserve).replaceAll("\\$", "$");

    text = text.replace(
        /!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']+)["'])?\)/g,
        (_match, alt, url, title) =>
            reserve(renderImage(alt, url, title, prefix))
    );

    text = text.replace(
        /\[([^\]]+)\]\(([^)\s]+)(?:\s+["']([^"']+)["'])?\)/g,
        (_match, label, url, title) =>
            reserve(
                renderLink(
                    label,
                    url,
                    title,
                    prefix,
                    (inner) => renderInline(inner, prefix)
                )
            )
    );

    text = escapeHtml(text);
    text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

    return text.replace(/\u0000TOKEN(\d+)\u0001/g, (_match, id) => {
        return tokens[Number(id)] ?? "";
    });
}

function highlightCode(source, language) {
    const lang = String(language || "").toLowerCase();
    const supportsHashComments = COMMENT_LANGUAGES.has(lang);
    let output = "";
    let index = 0;

    while (index < source.length) {
        const char = source[index];
        const next = source[index + 1];

        if (char === "/" && next === "/") {
            const end = source.indexOf("\n", index);
            const stop = end === -1 ? source.length : end;
            output += `<span class="tok-comment">${escapeHtml(
                source.slice(index, stop)
            )}</span>`;
            index = stop;
            continue;
        }

        if (char === "#" && supportsHashComments) {
            const end = source.indexOf("\n", index);
            const stop = end === -1 ? source.length : end;
            output += `<span class="tok-comment">${escapeHtml(
                source.slice(index, stop)
            )}</span>`;
            index = stop;
            continue;
        }

        if (char === '"' || char === "'" || char === "`") {
            let stop = index + 1;
            while (stop < source.length) {
                if (source[stop] === "\\") {
                    stop += 2;
                    continue;
                }
                if (source[stop] === char) {
                    stop += 1;
                    break;
                }
                stop += 1;
            }
            output += `<span class="tok-string">${escapeHtml(
                source.slice(index, Math.min(stop, source.length))
            )}</span>`;
            index = Math.min(stop, source.length);
            continue;
        }

        if (/\d/.test(char)) {
            const match = source.slice(index).match(/^\d+(?:\.\d+)?/);
            const value = match ? match[0] : char;
            output += `<span class="tok-number">${value}</span>`;
            index += value.length;
            continue;
        }

        if (/[A-Za-z_$]/.test(char)) {
            const match = source
                .slice(index)
                .match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
            const word = match ? match[0] : char;
            let after = index + word.length;
            while (source[after] === " " || source[after] === "\t") {
                after += 1;
            }
            if (KEYWORDS.has(word)) {
                output += `<span class="tok-keyword">${word}</span>`;
            } else if (source[after] === "(") {
                output += `<span class="tok-function">${word}</span>`;
            } else {
                output += escapeHtml(word);
            }
            index += word.length;
            continue;
        }

        output += escapeHtml(char);
        index += 1;
    }

    return output;
}

function isTableDivider(line) {
    const cells = line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|");
    return (
        cells.length > 0 &&
        cells.every((cell) => /^\s*:?-{3,}:?\s*$/.test(cell))
    );
}

function splitTableRow(line) {
    return line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim());
}

function parseImageOnly(raw) {
    const match = raw
        .trim()
        .match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']+)["'])?\)$/);
    if (!match) {
        return null;
    }
    return {
        alt: match[1],
        url: match[2],
        title: match[3] || match[1]
    };
}

function closingDisplayTail(line, closing) {
    const trimmed = line.trimEnd();
    if (!trimmed.endsWith(closing)) {
        return null;
    }
    const startIndex = trimmed.length - closing.length;
    if (isEscaped(trimmed, startIndex)) {
        return null;
    }
    return trimmed.slice(0, startIndex);
}

function parseDisplayMath(lines, startIndex) {
    const first = lines[startIndex].trim();
    let opening = "";
    let closing = "";
    if (first.startsWith("$$") && !first.startsWith("$$$")) {
        opening = "$$";
        closing = "$$";
    } else if (first.startsWith("\\[")) {
        opening = "\\[";
        closing = "\\]";
    } else {
        return null;
    }

    const rest = first.slice(opening.length);
    const singleLineTail = closingDisplayTail(rest, closing);
    if (singleLineTail !== null) {
        const tex = singleLineTail.trim();
        return tex ? { tex, nextIndex: startIndex + 1 } : null;
    }

    const mathLines = [];
    if (rest.trim()) {
        mathLines.push(rest);
    }
    let index = startIndex + 1;
    while (index < lines.length) {
        const tail = closingDisplayTail(lines[index], closing);
        if (tail !== null) {
            if (tail.trim()) {
                mathLines.push(tail);
            }
            const tex = mathLines.join("\n").trim();
            return tex ? { tex, nextIndex: index + 1 } : null;
        }
        mathLines.push(lines[index]);
        index += 1;
    }
    return null;
}

function joinParagraph(lines) {
    let output = "";
    for (const line of lines) {
        const trimmed = line.trim();
        if (!output) {
            output = trimmed;
            continue;
        }
        const left = output.at(-1);
        const right = trimmed.at(0) ?? "";
        output +=
            CJK_PATTERN.test(left) || CJK_PATTERN.test(right)
                ? trimmed
                : ` ${trimmed}`;
    }
    return output;
}

export function renderMarkdown(source, { prefix = "./" } = {}) {
    const lines = String(source).replaceAll("\r\n", "\n").split("\n");
    const toc = [];
    const usedIds = new Map();
    const html = [];
    let index = 0;

    const createHeadingId = (text) => {
        const base = slugify(text.replace(/[*_`~[\]]/g, "")) || "section";
        const count = usedIds.get(base) || 0;
        usedIds.set(base, count + 1);
        return count === 0 ? base : `${base}-${count + 1}`;
    };

    while (index < lines.length) {
        const line = lines[index];
        const trimmed = line.trim();

        if (!trimmed) {
            index += 1;
            continue;
        }

        const fence = trimmed.match(/^```([\w+-]*)(?:\s+title=(.+))?$/);
        if (fence) {
            const language = fence[1] || "";
            const rawTitle = fence[2] || "";
            const title = rawTitle.replace(/^["']|["']$/g, "");
            const codeLines = [];
            index += 1;
            while (
                index < lines.length &&
                !lines[index].trim().startsWith("```")
            ) {
                codeLines.push(lines[index]);
                index += 1;
            }
            if (index < lines.length) {
                index += 1;
            }
            const code = codeLines.join("\n");
            const label = title || language || "code";
            const languageLabel = title && language
                ? `<span class="code-language">${escapeHtml(language)}</span>`
                : "";
            html.push(
                '<figure class="code-block">' +
                    '<figcaption class="code-head"><span>' +
                    `${escapeHtml(label)}</span>${languageLabel}</figcaption>` +
                    '<button class="copy-code" type="button" ' +
                    'data-copy-code>复制</button>' +
                    `<pre><code class="language-${escapeHtml(
                        language || "text"
                    )}">${highlightCode(code, language)}</code></pre></figure>`
            );
            continue;
        }

        const displayMath = parseDisplayMath(lines, index);
        if (displayMath) {
            html.push(
                '<div class="math-display">' +
                    `${renderMath(displayMath.tex, true)}</div>`
            );
            index = displayMath.nextIndex;
            continue;
        }

        const heading = trimmed.match(/^(#{2,3})\s+(.+)$/);
        if (heading) {
            const level = heading[1].length;
            const rawText = heading[2].trim();
            const plainText = rawText.replace(/[*_`~]/g, "");
            const id = createHeadingId(plainText);
            toc.push({ id, level, text: plainText });
            const anchor = `<a class="anchor" href="#${escapeHtml(
                id
            )}" aria-hidden="true" tabindex="-1">#</a>`;
            html.push(
                `<h${level} id="${escapeHtml(id)}">${anchor}` +
                    `${renderInline(rawText, prefix)}</h${level}>`
            );
            index += 1;
            continue;
        }

        if (/^\s*(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
            html.push("<hr>");
            index += 1;
            continue;
        }

        if (trimmed.startsWith(">")) {
            const quoteLines = [];
            while (
                index < lines.length &&
                lines[index].trim().startsWith(">")
            ) {
                quoteLines.push(
                    lines[index].trim().replace(/^>\s?/, "")
                );
                index += 1;
            }
            const paragraphs = [];
            let current = [];
            for (const quoteLine of quoteLines) {
                if (!quoteLine.trim()) {
                    if (current.length) {
                        paragraphs.push(current);
                        current = [];
                    }
                } else {
                    current.push(quoteLine);
                }
            }
            if (current.length) {
                paragraphs.push(current);
            }
            const content = paragraphs
                .map(
                    (paragraph) =>
                        `<p>${renderInline(
                            joinParagraph(paragraph),
                            prefix
                        )}</p>`
                )
                .join("");
            html.push(`<blockquote>${content}</blockquote>`);
            continue;
        }

        if (/^\s*[-*+]\s+/.test(line)) {
            const items = [];
            while (
                index < lines.length &&
                /^\s*[-*+]\s+/.test(lines[index])
            ) {
                items.push(
                    renderInline(
                        lines[index].trim().replace(/^[-*+]\s+/, ""),
                        prefix
                    )
                );
                index += 1;
            }
            html.push(
                `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`
            );
            continue;
        }

        if (/^\s*\d+\.\s+/.test(line)) {
            const items = [];
            let start = 1;
            const firstMatch = line.trim().match(/^(\d+)\./);
            if (firstMatch) {
                start = Number(firstMatch[1]);
            }
            while (
                index < lines.length &&
                /^\s*\d+\.\s+/.test(lines[index])
            ) {
                items.push(
                    renderInline(
                        lines[index].trim().replace(/^\d+\.\s+/, ""),
                        prefix
                    )
                );
                index += 1;
            }
            const startAttr = start === 1 ? "" : ` start="${start}"`;
            html.push(
                `<ol${startAttr}>${items
                    .map((item) => `<li>${item}</li>`)
                    .join("")}</ol>`
            );
            continue;
        }

        if (
            line.includes("|") &&
            index + 1 < lines.length &&
            isTableDivider(lines[index + 1])
        ) {
            const headers = splitTableRow(line);
            const dividers = splitTableRow(lines[index + 1]);
            const alignments = dividers.map((cell) => {
                const left = cell.startsWith(":");
                const right = cell.endsWith(":");
                if (left && right) {
                    return "center";
                }
                return right ? "right" : "left";
            });
            index += 2;
            const rows = [];
            while (
                index < lines.length &&
                lines[index].trim() &&
                lines[index].includes("|")
            ) {
                rows.push(splitTableRow(lines[index]));
                index += 1;
            }
            const head = headers
                .map(
                    (header, column) =>
                        `<th style="text-align:${
                            alignments[column] || "left"
                        }">${renderInline(header, prefix)}</th>`
                )
                .join("");
            const body = rows
                .map(
                    (row) =>
                        `<tr>${headers
                            .map(
                                (_header, column) =>
                                    `<td style="text-align:${
                                        alignments[column] || "left"
                                    }">${renderInline(
                                        row[column] || "",
                                        prefix
                                    )}</td>`
                            )
                            .join("")}</tr>`
                )
                .join("");
            html.push(
                '<div class="table-scroll"><table>' +
                    `<thead><tr>${head}</tr></thead>` +
                    `<tbody>${body}</tbody></table></div>`
            );
            continue;
        }

        const paragraphLines = [];
        while (index < lines.length) {
            const candidate = lines[index];
            const candidateTrimmed = candidate.trim();
            if (!candidateTrimmed) {
                break;
            }
            if (
                paragraphLines.length > 0 &&
                (candidateTrimmed.startsWith("$$") ||
                    candidateTrimmed.startsWith("\\["))
            ) {
                break;
            }
            if (
                candidateTrimmed.startsWith("```") ||
                /^(#{2,3})\s+/.test(candidateTrimmed) ||
                candidateTrimmed.startsWith(">") ||
                /^\s*[-*+]\s+/.test(candidate) ||
                /^\s*\d+\.\s+/.test(candidate) ||
                /^\s*(?:---|\*\*\*|___)\s*$/.test(candidateTrimmed)
            ) {
                break;
            }
            paragraphLines.push(candidate);
            index += 1;
        }

        const rawParagraph = paragraphLines.join("\n").trim();
        const image = parseImageOnly(rawParagraph);
        if (image) {
            const url = escapeHtml(resolveUrl(image.url, prefix));
            html.push(
                '<figure class="prose-figure">' +
                    `<img src="${url}" alt="${escapeHtml(
                        image.alt
                    )}" loading="lazy" decoding="async">` +
                    `<figcaption>${escapeHtml(
                        image.title
                    )}</figcaption></figure>`
            );
        } else if (rawParagraph) {
            html.push(
                `<p>${renderInline(
                    joinParagraph(paragraphLines),
                    prefix
                )}</p>`
            );
        }
    }

    return { html: html.join("\n"), toc };
}
