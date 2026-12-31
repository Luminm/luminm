import { escapeHtml } from "./markdown.mjs";

function trimTrailingSlash(value) {
    return String(value).replace(/\/+$/, "");
}

function absoluteUrl(site, pathname = "/") {
    const base = trimTrailingSlash(site.siteUrl);
    if (pathname === "/" || pathname === "") {
        return `${base}/`;
    }
    return `${base}/${String(pathname).replace(/^\/+/, "")}`;
}

function assetUrl(pathname, prefix) {
    if (!pathname) {
        return `${prefix}assets/images/luminm-avatar.jpg`;
    }
    if (/^(?:https?:)?\/\//i.test(pathname) || pathname.startsWith("data:")) {
        return pathname;
    }
    return `${prefix}${String(pathname).replace(/^\/+/, "")}`;
}

function formatDisplayDate(date) {
    const [year, month, day] = String(date).split("-");
    return `${year}.${month}.${day}`;
}

function monthDay(date) {
    const [, month, day] = String(date).split("-");
    return `${month}.${day}`;
}

function renderThemeButton() {
    return (
        '<button class="theme-toggle" type="button" ' +
        'aria-label="切换深浅色" title="切换深浅色">' +
        '<svg viewBox="0 0 16 16" width="16" height="16" ' +
        'aria-hidden="true">' +
        '<circle cx="8" cy="8" r="6.25" fill="none" ' +
        'stroke="currentColor" stroke-width="1.5"></circle>' +
        '<path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" ' +
        'fill="currentColor"></path></svg></button>'
    );
}

function renderHead({
    site,
    title,
    description,
    canonicalPath,
    prefix,
    type = "website"
}) {
    const fullTitle =
        title === site.siteName ? site.siteName : `${title} · ${site.siteName}`;
    const canonical = absoluteUrl(site, canonicalPath);
    const avatar = /^(?:https?:)?\/\//i.test(site.avatar || "")
        ? site.avatar
        : absoluteUrl(
              site,
              assetUrl(site.avatar, "./").replace(/^\.\//, "/")
          );
    return `<!doctype html>
<html lang="${escapeHtml(site.language || "zh-CN")}" data-prefix="${prefix}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(site.author)}">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#fbfcfe" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#121820" media="(prefers-color-scheme: dark)">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(
      site.siteName
  )}" href="${prefix}feed.xml">
  <meta property="og:site_name" content="${escapeHtml(site.siteName)}">
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${escapeHtml(avatar)}">
  <meta name="twitter:card" content="summary">
  <script>
    try {
      const savedTheme = localStorage.getItem("theme");
      if (savedTheme) {
        document.documentElement.dataset.theme = savedTheme;
      }
    } catch {}
  </script>
  <link rel="stylesheet" href="${prefix}assets/styles.css">
</head>`;
}

function renderHeader(site, active, prefix) {
    const current =
        active === "home" ? ' aria-current="page"' : "";
    return `<header class="site-header">
  <a class="brand" href="${prefix}">
    <img
      src="${escapeHtml(assetUrl(site.avatar, prefix))}"
      alt=""
      width="30"
      height="30"
    >
    <span>${escapeHtml(site.siteName)}</span>
  </a>
  <nav aria-label="站点导航">
    <a href="${prefix}"${current}>Blog</a>
    ${renderThemeButton()}
  </nav>
</header>`;
}

function renderFooter(site) {
    const email = site.email
        ? `<a href="mailto:${escapeHtml(site.email)}">Email</a>`
        : "";
    const credit = site.credit
        ? `<p class="footer-credit">${escapeHtml(
              site.credit.prefix
          )}<a href="${escapeHtml(
              site.credit.url
          )}" rel="noopener noreferrer" target="_blank">${escapeHtml(
              site.credit.name
          )}</a>${escapeHtml(site.credit.suffix)}</p>`
        : "";
    return `<footer class="site-footer">
  <div class="footer-contact">${email}</div>
  ${credit}
</footer>`;
}

function renderLayout({
    site,
    title,
    description = site.description,
    canonicalPath = "/",
    prefix = "./",
    active = "",
    type = "website",
    main,
    showProgress = false,
    showToTop = false
}) {
    return `${renderHead({
        site,
        title,
        description,
        canonicalPath,
        prefix,
        type
    })}
<body id="top">
  <a class="skip-link" href="#main">跳到正文</a>
  ${showProgress ? '<div class="progress" aria-hidden="true"></div>' : ""}
  <div class="shell">
    ${renderHeader(site, active, prefix)}
    <main id="main">
${main}
    </main>
    ${renderFooter(site)}
  </div>
  ${
      showToTop
          ? `<a class="to-top" href="#top" aria-label="回到顶部">
    <span aria-hidden="true">↑</span>
  </a>`
          : ""
  }
  <script src="${prefix}assets/app.js" defer></script>
</body>
</html>
`;
}

function renderArchiveRows(posts, prefix) {
    let currentYear = "";
    let previousMonth = "";
    const chunks = [];

    for (const post of posts) {
        const year = post.date.slice(0, 4);
        const month = post.date.slice(0, 7);
        if (year !== currentYear) {
            currentYear = year;
            previousMonth = "";
            chunks.push(`<h2 class="year">${escapeHtml(year)}</h2>`);
        }
        const monthClass = month !== previousMonth ? " month" : "";
        previousMonth = month;
        chunks.push(`<article class="post-row${monthClass}">
  <time datetime="${escapeHtml(post.date)}">${escapeHtml(
      monthDay(post.date)
  )}</time>
  <h3><a href="${prefix}posts/${escapeHtml(post.slug)}/">${escapeHtml(
      post.title
  )}</a></h3>
</article>`);
    }

    return chunks.join("\n");
}

export function renderHomePage({ site, posts }) {
    const archive = posts.length
        ? renderArchiveRows(posts, "./")
        : '<p class="empty-state archive-empty">还没有文章。</p>';
    const main = `      <section class="archive" aria-labelledby="archive-title">
        <h1 id="archive-title" class="sr-only">${escapeHtml(
            site.siteName
        )} · Blog</h1>
        ${archive}
      </section>`;
    return renderLayout({
        site,
        title: site.siteName,
        description: site.description,
        canonicalPath: "/",
        prefix: "./",
        active: "home",
        main
    });
}

function renderTocItems(toc) {
    return toc
        .map(
            (item) =>
                `<li class="level-${item.level}"><a href="#${escapeHtml(
                    item.id
                )}">${escapeHtml(item.text)}</a></li>`
        )
        .join("");
}

function renderPostToc(toc) {
    if (!toc.length) {
        return {
            mobile: "",
            desktop: ""
        };
    }
    const items = renderTocItems(toc);
    return {
        mobile: `<details class="toc-mobile">
  <summary>目录</summary>
  <nav aria-label="文章目录"><ol>${items}</ol></nav>
</details>`,
        desktop: `<aside class="toc" aria-label="文章目录">
  <p>目录</p>
  <nav><ol>${items}</ol></nav>
</aside>`
    };
}

function renderPagination(previous, next, prefix) {
    if (!previous && !next) {
        return "";
    }
    const older = previous
        ? `<a class="previous" rel="prev" href="${prefix}posts/${escapeHtml(
              previous.slug
          )}/"><span>← 上一篇</span>${escapeHtml(previous.title)}</a>`
        : "";
    const newer = next
        ? `<a class="next" rel="next" href="${prefix}posts/${escapeHtml(
              next.slug
          )}/"><span>下一篇 →</span>${escapeHtml(next.title)}</a>`
        : "";
    return `<nav class="post-pagination" aria-label="相邻文章">${older}${newer}</nav>`;
}

export function renderPostPage({
    site,
    post,
    html,
    toc,
    previous,
    next
}) {
    const prefix = "../../";
    const tocMarkup = renderPostToc(toc);
    const tags = [
        `<a href="${prefix}categories/${escapeHtml(post.categorySlug)}/">${escapeHtml(
            post.category
        )}</a>`,
        ...post.tags.map(
            (tag) =>
                `<a href="${prefix}tags/${escapeHtml(
                    tag.slug
                )}/">#${escapeHtml(tag.name)}</a>`
        )
    ].join("");
    const main = `      <article class="article post-article">
        <header class="article-header">
          <h1>${escapeHtml(post.title)}</h1>
          <p class="subtitle">${escapeHtml(post.description)}</p>
          <p class="article-meta">
            <a rel="author" href="${prefix}about/">${escapeHtml(site.author)}</a>
            <time datetime="${escapeHtml(post.date)}">${escapeHtml(
                formatDisplayDate(post.date)
            )}</time>
            <span>${post.readingTime} 分钟阅读</span>
          </p>
        </header>
        ${tocMarkup.mobile}
        <div class="article-body">
          ${tocMarkup.desktop}
          <div class="prose">
${html}
          </div>
          <nav class="tags article-tags" aria-label="分类与标签">${tags}</nav>
          <footer class="colophon">
            <dl>
              <div><dt>作者</dt><dd><a href="${prefix}about/">${escapeHtml(
                  site.author
              )}</a></dd></div>
              <div><dt>发布</dt><dd><time datetime="${escapeHtml(
                  post.date
              )}">${escapeHtml(formatDisplayDate(post.date))}</time></dd></div>
              <div><dt>说明</dt><dd>原创内容，转载请注明作者与原文链接。</dd></div>
            </dl>
          </footer>
        </div>
        ${renderPagination(previous, next, prefix)}
      </article>`;
    return renderLayout({
        site,
        title: post.title,
        description: post.description,
        canonicalPath: post.path,
        prefix,
        type: "article",
        main,
        showProgress: true,
        showToTop: true
    });
}

export function renderNotesPage({ site, notes }) {
    const items = notes.length
        ? notes
              .map(
                  (note) => `<article class="note">
  <time class="stamp" datetime="${escapeHtml(note.date)}">${escapeHtml(
      formatDisplayDate(note.date)
  )}</time>
  <div class="prose"><p>${escapeHtml(note.text)}</p></div>
</article>`
              )
              .join("\n")
        : '<p class="empty-state">还没有小记。</p>';
    const main = `      <section class="notes-page">
        <header class="page-head">
          <p class="eyebrow">Note book</p>
          <h1>小记</h1>
          <p class="dek">一些没有必要单独写成文章的时刻。</p>
        </header>
        <div class="notes">
${items}
        </div>
      </section>`;
    return renderLayout({
        site,
        title: "小记",
        description: `${site.siteName}的短篇日常记录。`,
        canonicalPath: "/notes/",
        prefix: "../",
        active: "notes",
        main
    });
}

export function renderAboutPage({ site, page, html }) {
    const main = `      <article class="article about-page">
        <header class="article-header">
          <h1>${escapeHtml(page.title)}</h1>
          <p class="subtitle">${escapeHtml(page.description)}</p>
        </header>
        <div class="prose">
${html}
        </div>
      </article>`;
    return renderLayout({
        site,
        title: page.title,
        description: page.description,
        canonicalPath: "/about/",
        prefix: "../",
        active: "about",
        main
    });
}

function renderTermList(terms, type, prefix) {
    return terms
        .map(
            (term) => `<li>
  <a href="${prefix}${type}/${escapeHtml(term.slug)}/">
    <span>${escapeHtml(term.name)}</span>
    <span class="term-count">${term.count}</span>
  </a>
</li>`
        )
        .join("\n");
}

export function renderTagsPage({ site, categories, tags }) {
    const prefix = "../";
    const indexSections =
        categories.length || tags.length
            ? `<section class="terms" aria-labelledby="categories-title">
          <h2 id="categories-title">分类</h2>
          <ul class="term-list">
${renderTermList(categories, "categories", prefix)}
          </ul>
        </section>
        <section class="terms" aria-labelledby="tags-title">
          <h2 id="tags-title">标签</h2>
          <ul class="term-cloud">
${tags
    .map(
        (tag) =>
            `<li><a href="${prefix}tags/${escapeHtml(tag.slug)}/">#${escapeHtml(
                tag.name
            )}<span>${tag.count}</span></a></li>`
    )
    .join("\n")}
          </ul>
        </section>`
            : '<p class="empty-state">还没有文章分类与标签。</p>';
    const main = `      <section class="terms-page">
        <header class="page-head">
          <p class="eyebrow">Index</p>
          <h1>标签与分类</h1>
          <p class="dek">按主题浏览写过的东西。</p>
        </header>
        ${indexSections}
      </section>`;
    return renderLayout({
        site,
        title: "标签与分类",
        description: `${site.siteName}的全部文章分类与标签。`,
        canonicalPath: "/tags/",
        prefix,
        main
    });
}

export function renderTermPage({ site, termType, term, posts, terms }) {
    const prefix = "../../";
    const label = termType === "categories" ? "分类" : "标签";
    const archivePath = termType === "categories" ? "categories" : "tags";
    const activeTerm = terms.find((item) => item.slug === term.slug);
    const displayName = activeTerm ? activeTerm.name : term.name;
    const main = `      <section class="term-archive">
        <header class="page-head">
          <p class="eyebrow"><a href="${prefix}tags/">${label}</a></p>
          <h1>${escapeHtml(displayName)}</h1>
          <p class="dek">${posts.length} 篇文章</p>
        </header>
        <div class="archive term-posts" data-term-type="${escapeHtml(
            archivePath
        )}">
${renderArchiveRows(posts, prefix)}
        </div>
      </section>`;
    return renderLayout({
        site,
        title: `${label} · ${displayName}`,
        description: `${site.siteName}中关于${displayName}的文章。`,
        canonicalPath: `/${archivePath}/${term.slug}/`,
        prefix,
        main
    });
}

export function renderSearchPage({ site, posts }) {
    const prefix = "../";
    const searchData = posts.map((post) => ({
        title: post.title,
        description: post.description,
        date: post.date,
        category: post.category,
        tags: post.tags.map((tag) => tag.name),
        url: `${prefix}posts/${post.slug}/`,
        content: post.searchText
    }));
    const serialized = JSON.stringify(searchData).replaceAll(
        "<",
        "\\u003c"
    );
    const main = `      <section class="search-page">
        <header class="page-head">
          <p class="eyebrow">Search</p>
          <h1>搜索</h1>
          <p class="dek">在标题、标签和正文里找一找。</p>
        </header>
        <form class="search-form" role="search" action="">
          <label class="sr-only" for="search-input">搜索文章</label>
          <input id="search-input" name="q" type="search"
            placeholder="输入标题、标签或关键词…" autocomplete="off">
        </form>
        <p class="search-status" id="search-status" aria-live="polite"></p>
        <div class="search-results" id="search-results"></div>
        <noscript><p class="noscript-note">搜索需要启用 JavaScript，也可以直接浏览文章首页。</p></noscript>
        <script id="search-data" type="application/json">${serialized}</script>
      </section>`;
    return renderLayout({
        site,
        title: "搜索",
        description: `搜索${site.siteName}的全部文章。`,
        canonicalPath: "/search/",
        prefix,
        main
    });
}

export function renderNotFoundPage({ site }) {
    const home = absoluteUrl(site, "/");
    const main = `      <section class="not-found">
        <p class="eyebrow">404</p>
        <h1>这一页走丢了。</h1>
        <p class="dek">也许是地址变了，或者它只存在过草稿里。</p>
        <a class="text-link" href="${escapeHtml(home)}">回到首页 →</a>
      </section>`;
    return renderLayout({
        site,
        title: "页面未找到",
        description: "页面未找到",
        canonicalPath: "/404.html",
        prefix: "./",
        main
    });
}

function rssDate(date) {
    return new Date(`${date}T00:00:00+08:00`).toUTCString();
}

export function renderRss({ site, posts }) {
    const items = posts
        .map((post) => {
            const link = absoluteUrl(site, post.path);
            const categories = [post.category, ...post.tags.map((tag) => tag.name)]
                .map((name) => `<category>${escapeHtml(name)}</category>`)
                .join("");
            return `<item>
  <title>${escapeHtml(post.title)}</title>
  <link>${escapeHtml(link)}</link>
  <guid isPermaLink="true">${escapeHtml(link)}</guid>
  <pubDate>${rssDate(post.date)}</pubDate>
  <description>${escapeHtml(post.description)}</description>
  ${categories}
</item>`;
        })
        .join("\n");
    const updated = posts[0] ? rssDate(posts[0].date) : rssDate("2026-01-01");
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeHtml(site.siteName)}</title>
  <link>${escapeHtml(absoluteUrl(site, "/"))}</link>
  <description>${escapeHtml(site.description)}</description>
  <language>${escapeHtml(site.language || "zh-CN")}</language>
  <lastBuildDate>${updated}</lastBuildDate>
  <atom:link href="${escapeHtml(
      absoluteUrl(site, "/feed.xml")
  )}" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>
`;
}

export function renderSitemap({ site, paths }) {
    const urls = paths
        .map(
            (pathname) =>
                `  <url><loc>${escapeHtml(
                    absoluteUrl(site, pathname)
                )}</loc></url>`
        )
        .join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function renderRobots({ site }) {
    return `User-agent: *
Allow: /

Sitemap: ${absoluteUrl(site, "/sitemap.xml")}
`;
}
