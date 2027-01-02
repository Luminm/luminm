import assert from "node:assert/strict";
import {
    cp,
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rm,
    stat,
    writeFile
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
    parseFrontMatter,
    renderInline,
    renderMarkdown
} from "../src/markdown.mjs";
import { buildSite } from "../src/build.mjs";

const rootDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);

describe("markdown", () => {
    it("parses quoted values and inline arrays from front matter", () => {
        const source = `---
title: "一篇文章"
date: "2026-12-31"
draft: false
tags: ["阅读", "生活"]
---

正文
`;
        const parsed = parseFrontMatter(source);
        assert.deepEqual(parsed.data, {
            title: "一篇文章",
            date: "2026-12-31",
            draft: false,
            tags: ["阅读", "生活"]
        });
        assert.equal(parsed.body, "正文");
    });

    it("renders editorial blocks and rewrites root image paths", () => {
        const markdown = `## 小标题

段落里有 **重点**、[站内](/notes/) 和 [外链](https://example.com)。

![雨巷](/assets/images/rain.svg "雨巷")

| 名称 | 数量 |
| --- | ---: |
| 文章 | 7 |

\`\`\`js
const answer = 42;
\`\`\`
`;
        const result = renderMarkdown(markdown, { prefix: "../../" });
        assert.equal(result.toc.length, 1);
        assert.equal(result.toc[0].text, "小标题");
        assert.match(result.html, /<h2 id="小标题">/);
        assert.match(result.html, /href="\.\.\/\.\.\/notes\/"/);
        assert.match(result.html, /target="_blank"/);
        assert.match(
            result.html,
            /src="\.\.\/\.\.\/assets\/images\/rain\.svg"/
        );
        assert.match(result.html, /<table>/);
        assert.match(result.html, /tok-keyword/);
        assert.match(result.html, /data-copy-code/);
    });

    it("escapes raw HTML and rejects unsafe link protocols", () => {
        const html = renderInline(
            "<script>alert(1)</script> [坏链接](javascript:alert)"
        );
        assert.doesNotMatch(html, /<script>/);
        assert.match(html, /&lt;script&gt;/);
        assert.doesNotMatch(html, /javascript:/);
    });

    it("allows raster data images and rejects unsafe data URLs", () => {
        const valid = renderInline(
            "![图](data:image/png;base64,iVBORw0KGgo=)"
        );
        const unsafe = renderInline(
            "![图](data:image/svg+xml;base64,PHN2Zz4=)"
        );
        assert.match(
            valid,
            /<img src="data:image\/png;base64,iVBORw0KGgo="/
        );
        assert.match(unsafe, /<img src="#" /);
    });

    it("renders inline LaTeX with dollar and backslash delimiters", () => {
        const html = renderInline(
            String.raw`质能方程 $E = mc^2$，勾股定理 \(a^2 + b^2 = c^2\)。`
        );
        assert.equal((html.match(/class="katex"/g) || []).length, 2);
        assert.equal(
            (html.match(/class="katex-mathml"/g) || []).length,
            2
        );
        assert.doesNotMatch(html, /\$E|\\\(/);
    });

    it("renders multiline display LaTeX as centered blocks", () => {
        const markdown = [
            "$$",
            String.raw`\int_0^1 x^2\,dx = \frac{1}{3}`,
            "$$",
            "",
            String.raw`\[`,
            String.raw`\sum_{i=1}^n i = \frac{n(n+1)}{2}`,
            String.raw`\]`
        ].join("\n");
        const result = renderMarkdown(markdown);
        assert.equal(
            (result.html.match(/class="math-display"/g) || []).length,
            2
        );
        assert.equal(
            (result.html.match(/class="katex-display"/g) || []).length,
            2
        );
        assert.equal(result.toc.length, 0);
    });

    it("keeps code and currency literal while rendering bad TeX visibly", () => {
        const markdown = [
            "`$x$`",
            "",
            "```tex",
            "$$",
            String.raw`\frac{1}{2}`,
            "$$",
            "```",
            "",
            String.raw`价格 $5 and $10，折扣 \$20。`,
            "",
            String.raw`坏公式 $\frac{1}{$`
        ].join("\n");
        const result = renderMarkdown(markdown);
        assert.match(result.html, /<code>\$x\$<\/code>/);
        assert.match(result.html, /\$5 and \$10/);
        assert.match(result.html, /折扣 \$20。/);
        assert.equal((result.html.match(/class="katex"/g) || []).length, 0);
        assert.match(result.html, /class="katex-error"/);
    });
});

describe("generated site", () => {
    let tempRoot;
    let outDir;
    let summary;

    before(async () => {
        tempRoot = await mkdtemp(path.join(os.tmpdir(), "mizore-blog-"));
        outDir = path.join(tempRoot, "dist");
        summary = await buildSite({ rootDir, outDir });
    });

    after(async () => {
        await rm(tempRoot, { recursive: true, force: true });
    });

    it("writes bilingual pages, feeds, and static assets", async () => {
        assert.equal(summary.postCount, 4);
        assert.equal(summary.englishPostCount, 4);
        assert.equal(summary.noteCount, 0);
        assert.equal(summary.categoryCount, 1);
        assert.equal(summary.tagCount, 4);
        assert.equal(summary.englishCategoryCount, 1);
        assert.equal(summary.englishTagCount, 4);
        assert.equal(summary.htmlCount, 28);

        for (const relativePath of [
            "index.html",
            "en/index.html",
            "404.html",
            "feed.xml",
            "en/feed.xml",
            "sitemap.xml",
            "robots.txt",
            ".nojekyll",
            "CNAME",
            "google538a09f2c71aaf35.html",
            "assets/styles.css",
            "assets/app.js",
            "assets/images/luminm-avatar.jpg",
            "assets/katex/katex.min.css",
            "assets/katex/LICENSE",
            "assets/katex/fonts/KaTeX_Main-Regular.woff2",
            "notes/index.html",
            "about/index.html",
            "en/about/index.html",
            "tags/index.html",
            "en/tags/index.html",
            "search/index.html",
            "en/search/index.html",
            "posts/the-hippocampus-project/index.html",
            "posts/can-fact-modules-be-combined-freely/index.html",
            "posts/how-intelligence-emerges/index.html",
            "posts/why-keeping-only-failed-rl-episodes-improves-results/index.html",
            "en/posts/the-hippocampus-project/index.html",
            "en/posts/can-fact-modules-be-combined-freely/index.html",
            "en/posts/how-intelligence-emerges/index.html",
            "en/posts/why-keeping-only-failed-rl-episodes-improves-results/index.html"
        ]) {
            const info = await stat(path.join(outDir, relativePath));
            assert.ok(info.isFile(), `${relativePath} should exist`);
        }
        const cname = await readFile(path.join(outDir, "CNAME"), "utf8");
        assert.equal(cname, "blog.luminm.com\n");
        const googleVerification = await readFile(
            path.join(outDir, "google538a09f2c71aaf35.html"),
            "utf8"
        );
        assert.equal(
            googleVerification,
            "google-site-verification: google538a09f2c71aaf35.html"
        );
        await assert.rejects(
            stat(path.join(outDir, "assets/images/kyoto-rain.svg"))
        );
    });

    it("orders both archives by the requested publication dates", async () => {
        const [home, englishHome] = await Promise.all(
            [
                ["index.html"],
                ["en", "index.html"]
            ].map((parts) =>
                readFile(path.join(outDir, ...parts), "utf8")
            )
        );
        const chineseTitles = [
            ["只留下失败回合，为什么结果反而更好？", "01.01"],
            ["海马体计划", "12.31"],
            ["事实模块是否可以自由组合？", "12.27"],
            ["智能的产生", "12.24"]
        ];
        const englishTitles = [
            ["Why Do Results Get Better When Only Failed Episodes Are Kept?", "01.01"],
            ["The Hippocampus Project", "12.31"],
            ["Can Fact Modules Be Combined Freely?", "12.27"],
            ["How Intelligence Emerges", "12.24"]
        ];
        for (const [titles, html] of [
            [chineseTitles, home],
            [englishTitles, englishHome]
        ]) {
            let previous = -1;
            for (const [title, date] of titles) {
                const current = html.indexOf(title);
                assert.ok(current > previous);
                assert.ok(html.includes(`>${date}</time>`));
                previous = current;
            }
        }
        assert.match(
            home,
            /href="\.\/en\/" hreflang="en" lang="en">EN<\/a>/
        );
        assert.match(
            englishHome,
            /href="\.\.\/" hreflang="zh-CN" lang="zh-CN">中文<\/a>/
        );
    });

    it("publishes all four pairs with four inline Base64 images each", async () => {
        const cases = [
            {
                path: "posts/why-keeping-only-failed-rl-episodes-improves-results/index.html",
                title: "只留下失败回合，为什么结果反而更好？",
                date: "2027-01-01",
                caption: "H 提出候选修改，真实探针决定是否写入",
                switchTo:
                    "../../en/posts/why-keeping-only-failed-rl-episodes-improves-results/"
            },
            {
                path: "posts/the-hippocampus-project/index.html",
                title: "海马体计划",
                date: "2026-12-31",
                switchTo: "../../en/posts/the-hippocampus-project/"
            },
            {
                path: "posts/can-fact-modules-be-combined-freely/index.html",
                title: "事实模块是否可以自由组合？",
                date: "2026-12-27",
                switchTo:
                    "../../en/posts/can-fact-modules-be-combined-freely/"
            },
            {
                path: "posts/how-intelligence-emerges/index.html",
                title: "智能的产生",
                date: "2026-12-24",
                switchTo: "../../en/posts/how-intelligence-emerges/"
            },
            {
                path: "en/posts/the-hippocampus-project/index.html",
                title: "The Hippocampus Project",
                date: "2026-12-31",
                switchTo: "../../../posts/the-hippocampus-project/"
            },
            {
                path: "en/posts/can-fact-modules-be-combined-freely/index.html",
                title: "Can Fact Modules Be Combined Freely?",
                date: "2026-12-27",
                switchTo:
                    "../../../posts/can-fact-modules-be-combined-freely/"
            },
            {
                path: "en/posts/how-intelligence-emerges/index.html",
                title: "How Intelligence Emerges",
                date: "2026-12-24",
                switchTo: "../../../posts/how-intelligence-emerges/"
            },
            {
                path: "en/posts/why-keeping-only-failed-rl-episodes-improves-results/index.html",
                title: "Why Do Results Get Better When Only Failed Episodes Are Kept?",
                date: "2027-01-01",
                caption: "H proposes candidate modifications, and the real probe decides whether to write them",
                switchTo:
                    "../../../posts/why-keeping-only-failed-rl-episodes-improves-results/"
            }
        ];
        for (const item of cases) {
            const html = await readFile(
                path.join(outDir, ...item.path.split("/")),
                "utf8"
            );
            assert.ok(html.includes(`<h1>${item.title}</h1>`));
            assert.ok(html.includes(`datetime="${item.date}"`));
            assert.equal(
                (html.match(/<img src="data:image\/png;base64,/g) || [])
                    .length,
                4
            );
            assert.doesNotMatch(html, /<img src="#"|&lt;img alt=/);
            assert.ok(html.includes(`href="${item.switchTo}"`));
            if (item.caption) {
                assert.ok(html.includes(item.caption));
            }
        }
    });

    it("uses relative internal URLs for project-site compatibility", async () => {
        for (const relativePath of [
            "index.html",
            "notes/index.html",
            "about/index.html",
            "en/index.html",
            "en/about/index.html",
            "tags/index.html",
            "en/tags/index.html",
            "search/index.html",
            "en/search/index.html",
            "posts/how-intelligence-emerges/index.html",
            "en/posts/how-intelligence-emerges/index.html",
            "posts/why-keeping-only-failed-rl-episodes-improves-results/index.html",
            "en/posts/why-keeping-only-failed-rl-episodes-improves-results/index.html"
        ]) {
            const html = await readFile(
                path.join(outDir, relativePath),
                "utf8"
            );
            assert.doesNotMatch(
                html,
                /(?:href|src)="\/(?!\/)/,
                `${relativePath} contains a root-relative asset link`
            );
        }
    });

    it("renders migrated LaTeX in existing bilingual articles", async () => {
        for (const relativePath of [
            "posts/how-intelligence-emerges/index.html",
            "en/posts/how-intelligence-emerges/index.html"
        ]) {
            const html = await readFile(
                path.join(outDir, relativePath),
                "utf8"
            );
            assert.ok(
                (html.match(/class="katex"/g) || []).length >= 20
            );
            assert.match(html, /class="math-display"/);
            assert.match(
                html,
                /<annotation encoding="application\/x-tex">s_t = \\operatorname\{Norm\}/
            );
            assert.doesNotMatch(html, /<code>s_t = Norm/);
        }
    });

    it("renders the luminm header and simplified footer", async () => {
        const home = await readFile(
            path.join(outDir, "index.html"),
            "utf8"
        );
        assert.match(home, /<title>luminm<\/title>/);
        assert.match(
            home,
            /src="\.\/assets\/images\/luminm-avatar\.jpg"/
        );
        assert.match(home, /<span>luminm<\/span>/);
        assert.match(
            home,
            /href="\.\/assets\/katex\/katex\.min\.css"/
        );

        const headerNav = home.match(
            /<nav aria-label="站点导航">([\s\S]*?)<\/nav>/
        );
        assert.ok(headerNav);
        assert.deepEqual(
            [...headerNav[1].matchAll(/<a href="([^"]+)"/g)].map(
                (match) => match[1]
            ),
            ["./", "./en/"]
        );
        assert.match(headerNav[1], /aria-current="page"/);
        assert.match(headerNav[1], /class="theme-toggle"/);
        assert.doesNotMatch(headerNav[1], /小记|关于我/);

        const footer = home.match(
            /<footer class="site-footer">([\s\S]*?)<\/footer>/
        );
        assert.ok(footer);
        assert.deepEqual(
            [...footer[1].matchAll(/href="([^"]+)"/g)].map(
                (match) => match[1]
            ),
            ["mailto:x@luminm.com", "https://mizore.blog/"]
        );
        assert.match(footer[1], />Email<\/a>/);
        assert.match(
            footer[1],
            />Blog 前端灵感来自<a href="https:\/\/mizore\.blog\/"[^>]*>雨夹雪<\/a>老师的博客\.<\/p>/
        );
        assert.doesNotMatch(
            footer[1],
            /搜索|标签与分类|RSS|GitHub|保持好奇/
        );
    });

    it("generates a valid RSS document and sitemap entries", async () => {
        const [feed, englishFeed, sitemap] = await Promise.all([
            readFile(path.join(outDir, "feed.xml"), "utf8"),
            readFile(path.join(outDir, "en", "feed.xml"), "utf8"),
            readFile(path.join(outDir, "sitemap.xml"), "utf8")
        ]);
        assert.match(feed, /^<\?xml version="1\.0"/);
        assert.match(feed, /<title>luminm<\/title>/);
        assert.equal((feed.match(/<item>/g) || []).length, 4);
        assert.match(
            feed,
            /<title>只留下失败回合，为什么结果反而更好？<\/title>/
        );
        assert.match(feed, /<title>智能的产生<\/title>/);
        assert.match(englishFeed, /<language>en<\/language>/);
        assert.equal((englishFeed.match(/<item>/g) || []).length, 4);
        assert.match(
            englishFeed,
            /<title>Why Do Results Get Better When Only Failed Episodes Are Kept\?<\/title>/
        );
        assert.match(
            englishFeed,
            /<title>How Intelligence Emerges<\/title>/
        );
        assert.match(sitemap, /<loc>https:\/\/blog\.luminm\.com\/<\/loc>/);
        assert.match(
            sitemap,
            /<loc>https:\/\/blog\.luminm\.com\/en\/<\/loc>/
        );
        assert.match(
            sitemap,
            /<loc>https:\/\/blog\.luminm\.com\/en\/posts\/the-hippocampus-project\/<\/loc>/
        );
        assert.match(
            sitemap,
            /<loc>https:\/\/blog\.luminm\.com\/posts\/why-keeping-only-failed-rl-episodes-improves-results\/<\/loc>/
        );
        assert.match(
            sitemap,
            /<loc>https:\/\/blog\.luminm\.com\/en\/posts\/why-keeping-only-failed-rl-episodes-improves-results\/<\/loc>/
        );
    });

    it("resolves every internal link, asset, and heading anchor", async () => {
        const htmlFiles = [];
        const visit = async (directory) => {
            const entries = await readdir(directory, {
                withFileTypes: true
            });
            for (const entry of entries) {
                const target = path.join(directory, entry.name);
                if (entry.isDirectory()) {
                    await visit(target);
                } else if (entry.name.endsWith(".html")) {
                    htmlFiles.push(target);
                }
            }
        };
        await visit(outDir);

        for (const htmlFile of htmlFiles) {
            const html = await readFile(htmlFile, "utf8");
            const references = [
                ...html.matchAll(/(?:href|src)="([^"]+)"/g)
            ].map((match) => match[1]);
            const ids = new Set(
                [...html.matchAll(/\sid="([^"]+)"/g)].map(
                    (match) => match[1]
                )
            );

            for (const reference of references) {
                if (
                    /^(?:https?:|mailto:|tel:|data:)/i.test(
                        reference
                    ) ||
                    reference.startsWith("//")
                ) {
                    continue;
                }
                if (reference.startsWith("#")) {
                    const id = decodeURIComponent(reference.slice(1));
                    assert.ok(
                        ids.has(id),
                        `${path.relative(outDir, htmlFile)} has missing ` +
                            `anchor ${reference}`
                    );
                    continue;
                }
                const cleanPath = reference.split(/[?#]/)[0];
                let target = path.resolve(
                    path.dirname(htmlFile),
                    cleanPath
                );
                let info = await stat(target).catch(() => null);
                if (info?.isDirectory()) {
                    target = path.join(target, "index.html");
                    info = await stat(target).catch(() => null);
                }
                assert.ok(
                    info?.isFile(),
                    `${path.relative(outDir, htmlFile)} has missing ` +
                        `target ${reference}`
                );
            }
        }
    });
});

describe("populated fixture", () => {
    it("renders new posts and notes in an otherwise empty site", async () => {
        const fixtureRoot = await mkdtemp(
            path.join(os.tmpdir(), "mizore-blog-fixture-")
        );
        try {
            await Promise.all([
                mkdir(
                    path.join(fixtureRoot, "content", "posts"),
                    { recursive: true }
                ),
                mkdir(
                    path.join(fixtureRoot, "content", "pages"),
                    { recursive: true }
                )
            ]);
            await Promise.all([
                cp(
                    path.join(rootDir, "content", "site.json"),
                    path.join(fixtureRoot, "content", "site.json")
                ),
                cp(
                    path.join(rootDir, "content", "notes.json"),
                    path.join(fixtureRoot, "content", "notes.json")
                ),
                cp(
                    path.join(
                        rootDir,
                        "content",
                        "pages",
                        "about.md"
                    ),
                    path.join(
                        fixtureRoot,
                        "content",
                        "pages",
                        "about.md"
                    )
                ),
                cp(
                    path.join(rootDir, "assets"),
                    path.join(fixtureRoot, "assets"),
                    { recursive: true }
                ),
                cp(
                    path.join(
                        rootDir,
                        "google538a09f2c71aaf35.html"
                    ),
                    path.join(
                        fixtureRoot,
                        "google538a09f2c71aaf35.html"
                    )
                )
            ]);
            await writeFile(
                path.join(
                    fixtureRoot,
                    "content",
                    "posts",
                    "fixture-post.md"
                ),
                `---
title: "测试文章"
date: "2026-12-31"
description: "用于验证空白站点添加内容后的生成流程。"
category: "测试"
tags: ["测试", "记录"]
---

第一段。

行内公式：$E = mc^2$。

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$

## 小节

\`\`\`js title="demo.js"
const answer = 42;
\`\`\`
`,
                "utf8"
            );
            await writeFile(
                path.join(fixtureRoot, "content", "notes.json"),
                JSON.stringify(
                    [
                        {
                            date: "2026-12-31",
                            text: "第一条正式小记。"
                        }
                    ],
                    null,
                    4
                ),
                "utf8"
            );

            const fixtureOut = path.join(fixtureRoot, "dist");
            const fixtureSummary = await buildSite({
                rootDir: fixtureRoot,
                outDir: fixtureOut
            });
            assert.equal(fixtureSummary.postCount, 1);
            assert.equal(fixtureSummary.englishPostCount, 0);
            assert.equal(fixtureSummary.noteCount, 1);
            assert.equal(fixtureSummary.categoryCount, 1);
            assert.equal(fixtureSummary.tagCount, 2);
            assert.equal(fixtureSummary.englishCategoryCount, 0);
            assert.equal(fixtureSummary.englishTagCount, 0);
            assert.equal(fixtureSummary.htmlCount, 11);

            const [home, englishHome, post, notes, search, tags] =
                await Promise.all(
                [
                    ["index.html"],
                    ["en", "index.html"],
                    ["posts", "fixture-post", "index.html"],
                    ["notes", "index.html"],
                    ["search", "index.html"],
                    ["tags", "index.html"]
                ].map((parts) =>
                    readFile(path.join(fixtureOut, ...parts), "utf8")
                )
                );
            assert.match(home, /href="\.\/posts\/fixture-post\/"/);
            assert.match(home, />测试文章<\/a>/);
            assert.match(
                englishHome,
                /<p class="empty-state archive-empty">No posts yet\.<\/p>/
            );
            assert.match(post, /<h1>测试文章<\/h1>/);
            assert.match(post, /class="katex"/);
            assert.match(post, /class="math-display"/);
            assert.match(post, /class="toc"/);
            assert.match(post, /data-copy-code/);
            assert.match(post, /categories\/测试\//);
            assert.match(post, /tags\/记录\//);
            assert.match(notes, /第一条正式小记。/);
            assert.match(tags, /分类|标签/);
            assert.match(search, /"title":"测试文章"/);

            const sitePath = path.join(
                fixtureRoot,
                "content",
                "site.json"
            );
            const siteConfig = JSON.parse(
                await readFile(sitePath, "utf8")
            );
            siteConfig.customDomain = "wrong.example.com";
            await writeFile(
                sitePath,
                JSON.stringify(siteConfig, null, 4),
                "utf8"
            );
            await assert.rejects(
                buildSite({
                    rootDir: fixtureRoot,
                    outDir: path.join(fixtureRoot, "invalid-dist")
                }),
                /customDomain 必须与 siteUrl 域名一致/
            );
        } finally {
            await rm(fixtureRoot, { recursive: true, force: true });
        }
    });
});
