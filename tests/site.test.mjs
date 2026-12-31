import assert from "node:assert/strict";
import {
    cp,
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

    it("writes empty content pages, feeds, and static assets", async () => {
        assert.equal(summary.postCount, 0);
        assert.equal(summary.noteCount, 0);
        assert.equal(summary.categoryCount, 0);
        assert.equal(summary.tagCount, 0);
        assert.equal(summary.htmlCount, 6);

        for (const relativePath of [
            "index.html",
            "404.html",
            "feed.xml",
            "sitemap.xml",
            "robots.txt",
            ".nojekyll",
            "CNAME",
            "assets/styles.css",
            "assets/app.js",
            "assets/images/luminm-avatar.jpg",
            "notes/index.html",
            "about/index.html",
            "tags/index.html",
            "search/index.html"
        ]) {
            const info = await stat(path.join(outDir, relativePath));
            assert.ok(info.isFile(), `${relativePath} should exist`);
        }
        const cname = await readFile(path.join(outDir, "CNAME"), "utf8");
        assert.equal(cname, "blog.luminm.com\n");
        for (const removedPath of [
            "posts",
            "categories",
            "assets/images/kyoto-rain.svg"
        ]) {
            await assert.rejects(stat(path.join(outDir, removedPath)));
        }
    });

    it("shows useful empty states after clearing all demo entries", async () => {
        const [home, notes, tags, search, about] = await Promise.all(
            [
                ["index.html"],
                ["notes", "index.html"],
                ["tags", "index.html"],
                ["search", "index.html"],
                ["about", "index.html"]
            ].map((parts) =>
                readFile(path.join(outDir, ...parts), "utf8")
            )
        );
        assert.match(
            home,
            /<p class="empty-state archive-empty">还没有文章。<\/p>/
        );
        assert.doesNotMatch(home, /把博客搬到 GitHub Pages|冬日书单/);
        assert.match(notes, /<p class="empty-state">还没有小记。<\/p>/);
        assert.match(tags, /还没有文章分类与标签。/);
        assert.match(search, />\[\]<\/script>/);
        assert.match(about, /我是 <strong>luminm<\/strong>/);
        assert.match(about, /mailto:x@luminm.com/);
    });

    it("uses relative internal URLs for project-site compatibility", async () => {
        for (const relativePath of [
            "index.html",
            "notes/index.html",
            "about/index.html",
            "tags/index.html",
            "search/index.html"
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

        const headerNav = home.match(
            /<nav aria-label="站点导航">([\s\S]*?)<\/nav>/
        );
        assert.ok(headerNav);
        assert.deepEqual(
            [...headerNav[1].matchAll(/<a href="([^"]+)"/g)].map(
                (match) => match[1]
            ),
            ["./"]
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
        const [feed, sitemap] = await Promise.all([
            readFile(path.join(outDir, "feed.xml"), "utf8"),
            readFile(path.join(outDir, "sitemap.xml"), "utf8")
        ]);
        assert.match(feed, /^<\?xml version="1\.0"/);
        assert.match(feed, /<title>luminm<\/title>/);
        assert.equal((feed.match(/<item>/g) || []).length, 0);
        assert.doesNotMatch(feed, /\/posts\//);
        assert.match(sitemap, /<loc>https:\/\/blog\.luminm\.com\/<\/loc>/);
        assert.match(
            sitemap,
            /<loc>https:\/\/blog\.luminm\.com\/notes\/<\/loc>/
        );
        assert.doesNotMatch(sitemap, /\/posts\/|\/categories\//);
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
                    /^(?:https?:|mailto:|tel:)/i.test(reference) ||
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
                cp(
                    path.join(rootDir, "content"),
                    path.join(fixtureRoot, "content"),
                    { recursive: true }
                ),
                cp(
                    path.join(rootDir, "assets"),
                    path.join(fixtureRoot, "assets"),
                    { recursive: true }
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
            assert.equal(fixtureSummary.noteCount, 1);
            assert.equal(fixtureSummary.categoryCount, 1);
            assert.equal(fixtureSummary.tagCount, 2);
            assert.equal(fixtureSummary.htmlCount, 10);

            const [home, post, notes, search, tags] = await Promise.all(
                [
                    ["index.html"],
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
            assert.match(post, /<h1>测试文章<\/h1>/);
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
