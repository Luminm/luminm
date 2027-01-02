import {
    cp,
    mkdir,
    readFile,
    readdir,
    rm,
    writeFile
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    parseFrontMatter,
    renderMarkdown,
    slugify
} from "./markdown.mjs";
import {
    renderAboutPage,
    renderHomePage,
    renderNotFoundPage,
    renderNotesPage,
    renderPostPage,
    renderRobots,
    renderRss,
    renderSearchPage,
    renderSitemap,
    renderTagsPage,
    renderTermPage
} from "./templates.mjs";

const ROOT_DIR = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);
const require = createRequire(import.meta.url);
const KATEX_DIST_DIR = path.dirname(require.resolve("katex"));

async function readJson(filePath) {
    return JSON.parse(await readFile(filePath, "utf8"));
}

function requireText(value, label, filePath) {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`${filePath} 缺少有效字段：${label}`);
    }
    return value.trim();
}

function validateDate(value, filePath) {
    const date = requireText(value, "date", filePath);
    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())
    ) {
        throw new Error(`${filePath} 的 date 必须是 YYYY-MM-DD`);
    }
    return date;
}

function estimateReadingTime(body) {
    const cjkCount = (body.match(/[\u3400-\u9fff\uf900-\ufaff]/gu) || [])
        .length;
    const latinText = body.replace(
        /[\u3400-\u9fff\uf900-\ufaff]/gu,
        " "
    );
    const wordCount = (latinText.match(/[A-Za-z0-9]+/g) || []).length;
    return Math.max(1, Math.ceil(cjkCount / 350 + wordCount / 220));
}

function markdownToPlainText(body) {
    return body
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[#>*_`~|]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizePost(filePath, source, language = "zh-CN") {
    const { data, body } = parseFrontMatter(source);
    const title = requireText(data.title, "title", filePath);
    const date = validateDate(data.date, filePath);
    const description = requireText(
        data.description,
        "description",
        filePath
    );
    const category = requireText(data.category, "category", filePath);
    if (!Array.isArray(data.tags) || data.tags.length === 0) {
        throw new Error(`${filePath} 的 tags 必须是非空数组`);
    }
    const rawTags = data.tags.map((tag) =>
        requireText(tag, "tags[]", filePath)
    );
    const tagMap = new Map();
    for (const name of rawTags) {
        const slug = slugify(name);
        if (!tagMap.has(slug)) {
            tagMap.set(slug, { name, slug });
        }
    }

    const slug = path.basename(filePath, ".md");
    const languagePrefix = language === "en" ? "/en" : "";
    return {
        slug,
        title,
        date,
        description,
        category,
        categorySlug: slugify(category),
        tags: [...tagMap.values()],
        body,
        readingTime: estimateReadingTime(body),
        searchText: markdownToPlainText(body),
        language,
        path: `${languagePrefix}/posts/${slug}/`
    };
}

function collectTerms(posts, key, nameSelector) {
    const terms = new Map();
    for (const post of posts) {
        const entries = Array.isArray(post[key]) ? post[key] : [post[key]];
        const normalized =
            typeof entries[0] === "string"
                ? entries.map((name) => ({ name, slug: slugify(name) }))
                : entries;
        for (const term of normalized) {
            const current = terms.get(term.slug);
            if (current) {
                current.count += 1;
            } else {
                terms.set(term.slug, {
                    name: nameSelector ? nameSelector(term) : term.name,
                    slug: term.slug,
                    count: 1
                });
            }
        }
    }
    return [...terms.values()].sort(
        (left, right) =>
            right.count - left.count ||
            left.name.localeCompare(right.name, "zh-CN")
    );
}

async function loadSite(rootDir) {
    const sitePath = path.join(rootDir, "content", "site.json");
    const site = await readJson(sitePath);
    for (const field of [
        "siteName",
        "author",
        "tagline",
        "description",
        "siteUrl",
        "email"
    ]) {
        requireText(site[field], field, sitePath);
    }
    if (!site.credit || typeof site.credit !== "object") {
        throw new Error(`${sitePath} 缺少有效字段：credit`);
    }
    for (const field of ["prefix", "name", "url", "suffix"]) {
        requireText(site.credit[field], `credit.${field}`, sitePath);
    }
    site.siteUrl = site.siteUrl.replace(/\/+$/, "");
    let parsedUrl;
    try {
        parsedUrl = new URL(site.siteUrl);
    } catch {
        throw new Error(`${sitePath} 的 siteUrl 必须是完整网址`);
    }
    if (!/^https?:$/.test(parsedUrl.protocol)) {
        throw new Error(`${sitePath} 的 siteUrl 必须以 http:// 或 https:// 开头`);
    }
    if (site.customDomain !== undefined) {
        const domain = requireText(
            site.customDomain,
            "customDomain",
            sitePath
        ).toLowerCase();
        if (
            !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(
                domain
            )
        ) {
            throw new Error(`${sitePath} 的 customDomain 不是有效域名`);
        }
        if (domain !== parsedUrl.hostname.toLowerCase()) {
            throw new Error(
                `${sitePath} 的 customDomain 必须与 siteUrl 域名一致`
            );
        }
        site.customDomain = domain;
    }
    return site;
}

async function loadPosts(rootDir, language = "zh-CN") {
    const directory =
        language === "en"
            ? path.join(rootDir, "content", "posts", "en")
            : path.join(rootDir, "content", "posts");
    let entries;
    try {
        entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
        if (error.code === "ENOENT" && language === "en") {
            return [];
        }
        throw error;
    }
    const files = entries
        .filter(
            (entry) =>
                entry.isFile() &&
                entry.name.endsWith(".md") &&
                !entry.name.startsWith("_")
        )
        .map((entry) => path.join(directory, entry.name));

    const posts = [];
    const slugSet = new Set();
    for (const filePath of files) {
        const source = await readFile(filePath, "utf8");
        const post = normalizePost(filePath, source, language);
        if (slugSet.has(post.slug)) {
            throw new Error(`文章 slug 重复：${post.slug}`);
        }
        slugSet.add(post.slug);
        posts.push(post);
    }

    posts.sort(
        (left, right) =>
            right.date.localeCompare(left.date) ||
            left.title.localeCompare(
                right.title,
                language === "en" ? "en" : "zh-CN"
            )
    );
    return posts;
}

async function loadNotes(rootDir) {
    const notesPath = path.join(rootDir, "content", "notes.json");
    const notes = await readJson(notesPath);
    if (!Array.isArray(notes)) {
        throw new Error(`${notesPath} 必须是数组`);
    }
    return notes
        .map((note) => ({
            date: validateDate(note.date, notesPath),
            text: requireText(note.text, "text", notesPath)
        }))
        .sort((left, right) => right.date.localeCompare(left.date));
}

async function loadAbout(rootDir, language = "zh-CN") {
    const pagePath =
        language === "en"
            ? path.join(
                  rootDir,
                  "content",
                  "pages",
                  "en",
                  "about.md"
              )
            : path.join(rootDir, "content", "pages", "about.md");
    let source;
    try {
        source = await readFile(pagePath, "utf8");
    } catch (error) {
        if (error.code === "ENOENT" && language === "en") {
            return null;
        }
        throw error;
    }
    const { data, body } = parseFrontMatter(source);
    return {
        title: requireText(data.title, "title", pagePath),
        description: requireText(data.description, "description", pagePath),
        body
    };
}

function ensureSafeOutDir(rootDir, outDir) {
    const parsed = path.parse(outDir);
    if (
        outDir === rootDir ||
        outDir === parsed.root ||
        rootDir.startsWith(`${outDir}${path.sep}`)
    ) {
        throw new Error(`拒绝清空不安全的输出目录：${outDir}`);
    }
}

async function writeOutput(outDir, relativePath, content) {
    const target = path.join(outDir, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
}

export async function buildSite({
    rootDir = ROOT_DIR,
    outDir = path.join(rootDir, "dist")
} = {}) {
    const resolvedRoot = path.resolve(rootDir);
    const resolvedOut = path.resolve(rootDir, outDir);
    ensureSafeOutDir(resolvedRoot, resolvedOut);

    const [site, posts, englishPosts, notes, about, aboutEn] =
        await Promise.all([
            loadSite(resolvedRoot),
            loadPosts(resolvedRoot, "zh-CN"),
            loadPosts(resolvedRoot, "en"),
            loadNotes(resolvedRoot),
            loadAbout(resolvedRoot, "zh-CN"),
            loadAbout(resolvedRoot, "en")
        ]);
    const categories = collectTerms(posts, "category");
    const tags = collectTerms(posts, "tags");
    const englishCategories = collectTerms(
        englishPosts,
        "category"
    );
    const englishTags = collectTerms(englishPosts, "tags");

    await rm(resolvedOut, { recursive: true, force: true });
    await mkdir(resolvedOut, { recursive: true });
    await cp(
        path.join(resolvedRoot, "assets"),
        path.join(resolvedOut, "assets"),
        { recursive: true }
    );
    await cp(
        path.join(resolvedRoot, "google538a09f2c71aaf35.html"),
        path.join(resolvedOut, "google538a09f2c71aaf35.html")
    );
    const katexOutDir = path.join(resolvedOut, "assets", "katex");
    await mkdir(katexOutDir, { recursive: true });
    await Promise.all([
        cp(
            path.join(KATEX_DIST_DIR, "katex.min.css"),
            path.join(katexOutDir, "katex.min.css")
        ),
        cp(
            path.join(KATEX_DIST_DIR, "fonts"),
            path.join(katexOutDir, "fonts"),
            { recursive: true }
        ),
        cp(
            path.join(KATEX_DIST_DIR, "..", "LICENSE"),
            path.join(katexOutDir, "LICENSE")
        )
    ]);
    const rootWrites = [
        writeFile(path.join(resolvedOut, ".nojekyll"), "", "utf8")
    ];
    if (site.customDomain) {
        rootWrites.push(
            writeOutput(
                resolvedOut,
                "CNAME",
                `${site.customDomain}\n`
            )
        );
    }
    await Promise.all(rootWrites);

    const pageWrites = [];
    pageWrites.push(
        writeOutput(
            resolvedOut,
            "index.html",
            renderHomePage({ site, posts, language: "zh-CN" })
        )
    );
    pageWrites.push(
        writeOutput(
            resolvedOut,
            path.join("en", "index.html"),
            renderHomePage({
                site,
                posts: englishPosts,
                language: "en"
            })
        )
    );

    for (let index = 0; index < posts.length; index += 1) {
        const post = posts[index];
        const prefix = "../../";
        const rendered = renderMarkdown(post.body, { prefix });
        const hasTranslation = englishPosts.some(
            (candidate) => candidate.slug === post.slug
        );
        const html = renderPostPage({
            site,
            post,
            html: rendered.html,
            toc: rendered.toc,
            previous: posts[index + 1] || null,
            next: posts[index - 1] || null,
            language: "zh-CN",
            translationUrl: hasTranslation
                ? `${prefix}en/posts/${post.slug}/`
                : null
        });
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("posts", post.slug, "index.html"),
                html
            )
        );
    }

    for (let index = 0; index < englishPosts.length; index += 1) {
        const post = englishPosts[index];
        const prefix = "../../../";
        const rendered = renderMarkdown(post.body, { prefix });
        const hasTranslation = posts.some(
            (candidate) => candidate.slug === post.slug
        );
        const html = renderPostPage({
            site,
            post,
            html: rendered.html,
            toc: rendered.toc,
            previous: englishPosts[index + 1] || null,
            next: englishPosts[index - 1] || null,
            language: "en",
            translationUrl: hasTranslation
                ? `${prefix}posts/${post.slug}/`
                : null
        });
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join(
                    "en",
                    "posts",
                    post.slug,
                    "index.html"
                ),
                html
            )
        );
    }

    const aboutRendered = renderMarkdown(about.body, { prefix: "../" });
    pageWrites.push(
        writeOutput(
            resolvedOut,
            path.join("about", "index.html"),
            renderAboutPage({
                site,
                page: about,
                html: aboutRendered.html,
                language: "zh-CN"
            })
        )
    );
    if (aboutEn) {
        const englishAbout = renderMarkdown(aboutEn.body, {
            prefix: "../../"
        });
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("en", "about", "index.html"),
                renderAboutPage({
                    site,
                    page: aboutEn,
                    html: englishAbout.html,
                    language: "en"
                })
            )
        );
    }
    pageWrites.push(
        writeOutput(
            resolvedOut,
            path.join("notes", "index.html"),
            renderNotesPage({ site, notes })
        )
    );
    pageWrites.push(
        writeOutput(
            resolvedOut,
            path.join("tags", "index.html"),
            renderTagsPage({
                site,
                categories,
                tags,
                language: "zh-CN"
            })
        )
    );
    pageWrites.push(
        writeOutput(
            resolvedOut,
            path.join("search", "index.html"),
            renderSearchPage({ site, posts, language: "zh-CN" })
        )
    );
    if (englishPosts.length) {
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("en", "tags", "index.html"),
                renderTagsPage({
                    site,
                    categories: englishCategories,
                    tags: englishTags,
                    language: "en"
                })
            )
        );
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("en", "search", "index.html"),
                renderSearchPage({
                    site,
                    posts: englishPosts,
                    language: "en"
                })
            )
        );
    }
    pageWrites.push(
        writeOutput(
            resolvedOut,
            "404.html",
            renderNotFoundPage({ site })
        )
    );

    for (const term of categories) {
        const matching = posts.filter(
            (post) => post.categorySlug === term.slug
        );
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("categories", term.slug, "index.html"),
                renderTermPage({
                    site,
                    termType: "categories",
                    term,
                    terms: categories,
                    posts: matching,
                    language: "zh-CN"
                })
            )
        );
    }

    for (const term of tags) {
        const matching = posts.filter((post) =>
            post.tags.some((tag) => tag.slug === term.slug)
        );
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join("tags", term.slug, "index.html"),
                renderTermPage({
                    site,
                    termType: "tags",
                    term,
                    terms: tags,
                    posts: matching,
                    language: "zh-CN"
                })
            )
        );
    }

    for (const term of englishCategories) {
        const matching = englishPosts.filter(
            (post) => post.categorySlug === term.slug
        );
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join(
                    "en",
                    "categories",
                    term.slug,
                    "index.html"
                ),
                renderTermPage({
                    site,
                    termType: "categories",
                    term,
                    terms: englishCategories,
                    posts: matching,
                    language: "en"
                })
            )
        );
    }

    for (const term of englishTags) {
        const matching = englishPosts.filter((post) =>
            post.tags.some((tag) => tag.slug === term.slug)
        );
        pageWrites.push(
            writeOutput(
                resolvedOut,
                path.join(
                    "en",
                    "tags",
                    term.slug,
                    "index.html"
                ),
                renderTermPage({
                    site,
                    termType: "tags",
                    term,
                    terms: englishTags,
                    posts: matching,
                    language: "en"
                })
            )
        );
    }

    await Promise.all(pageWrites);

    const sitemapPaths = [
        "/",
        "/notes/",
        "/about/",
        "/tags/",
        "/search/",
        ...posts.map((post) => post.path),
        ...categories.map(
            (term) => `/categories/${term.slug}/`
        ),
        ...tags.map((term) => `/tags/${term.slug}/`),
        "/en/",
        ...(aboutEn ? ["/en/about/"] : []),
        ...(englishPosts.length ? ["/en/tags/", "/en/search/"] : []),
        ...englishPosts.map((post) => post.path),
        ...englishCategories.map(
            (term) => `/en/categories/${term.slug}/`
        ),
        ...englishTags.map(
            (term) => `/en/tags/${term.slug}/`
        )
    ];
    const feedWrites = [
        writeOutput(
            resolvedOut,
            "feed.xml",
            renderRss({ site, posts })
        ),
        writeOutput(
            resolvedOut,
            "sitemap.xml",
            renderSitemap({ site, paths: sitemapPaths })
        ),
        writeOutput(
            resolvedOut,
            "robots.txt",
            renderRobots({ site })
        )
    ];
    if (englishPosts.length) {
        feedWrites.push(
            writeOutput(
                resolvedOut,
                path.join("en", "feed.xml"),
                renderRss({
                    site,
                    posts: englishPosts,
                    language: "en",
                    title: `${site.siteName} · English`,
                    description:
                        "luminm writes about neural networks, reasoning kernels, books, and daily life.",
                    channelPath: "/en/",
                    feedPath: "/en/feed.xml"
                })
            )
        );
    }
    await Promise.all(feedWrites);

    return {
        outDir: resolvedOut,
        postCount: posts.length,
        englishPostCount: englishPosts.length,
        noteCount: notes.length,
        categoryCount: categories.length,
        tagCount: tags.length,
        englishCategoryCount: englishCategories.length,
        englishTagCount: englishTags.length,
        htmlCount: pageWrites.length
    };
}

function parseArguments(argv) {
    let outDir = "dist";
    let quiet = false;
    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === "--quiet") {
            quiet = true;
        } else if (argument === "--out") {
            if (!argv[index + 1]) {
                throw new Error("--out 后面需要提供目录");
            }
            outDir = argv[index + 1];
            index += 1;
        } else if (argument.startsWith("--out=")) {
            outDir = argument.slice("--out=".length);
        } else {
            throw new Error(`未知参数：${argument}`);
        }
    }
    return { outDir, quiet };
}

const isEntryPoint =
    process.argv[1] &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryPoint) {
    try {
        const args = parseArguments(process.argv.slice(2));
        const summary = await buildSite({ outDir: args.outDir });
        if (!args.quiet) {
            console.log(
                `已生成 ${summary.htmlCount} 个页面，` +
                    `${summary.postCount} 篇文章，` +
                    `${summary.tagCount} 个标签 -> ${summary.outDir}`
            );
        }
    } catch (error) {
        console.error(`构建失败：${error.message}`);
        process.exitCode = 1;
    }
}
