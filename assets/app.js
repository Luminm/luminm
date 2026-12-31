(() => {
    "use strict";

    const root = document.documentElement;
    const themeToggle = document.querySelector(".theme-toggle");
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

    const effectiveTheme = () =>
        root.dataset.theme || (systemDark.matches ? "dark" : "light");

    if (themeToggle) {
        themeToggle.addEventListener("click", () => {
            const nextTheme =
                effectiveTheme() === "dark" ? "light" : "dark";
            root.dataset.theme = nextTheme;
            try {
                localStorage.setItem("theme", nextTheme);
            } catch {
                // Storage can be blocked in strict privacy modes.
            }
        });
    }

    async function copyText(text) {
        if (navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch {
                // Fall back to a temporary selection below.
            }
        }
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.append(textarea);
        textarea.select();
        let copied = false;
        try {
            copied = document.execCommand("copy");
        } catch {
            copied = false;
        }
        textarea.remove();
        return copied;
    }

    document.querySelectorAll("[data-copy-code]").forEach((button) => {
        button.addEventListener("click", async () => {
            const block = button.closest(".code-block");
            const code = block?.querySelector("pre code");
            if (!code) {
                return;
            }
            const copied = await copyText(code.textContent || "");
            button.textContent = copied ? "已复制" : "复制失败";
            button.dataset.state = copied ? "copied" : "failed";
            window.setTimeout(() => {
                button.textContent = "复制";
                delete button.dataset.state;
            }, 1600);
        });
    });

    const progress = document.querySelector(".progress");
    const toTop = document.querySelector(".to-top");
    const tocLinks = [
        ...document.querySelectorAll('.toc a[href^="#"]')
    ];
    const headings = tocLinks
        .map((link) => {
            const id = decodeURIComponent(link.hash.slice(1));
            return document.getElementById(id);
        })
        .filter(Boolean);
    let scrollQueued = false;

    function updateScrollState() {
        scrollQueued = false;
        const scrollTop = window.scrollY;
        const scrollRange =
            document.documentElement.scrollHeight - window.innerHeight;
        const ratio =
            scrollRange > 0
                ? Math.min(1, Math.max(0, scrollTop / scrollRange))
                : 0;
        if (progress) {
            progress.style.transform = `scaleX(${ratio})`;
        }
        toTop?.classList.toggle("is-visible", scrollTop > 320);

        if (tocLinks.length && headings.length) {
            let activeId = headings[0].id;
            for (const heading of headings) {
                if (heading.getBoundingClientRect().top <= 140) {
                    activeId = heading.id;
                } else {
                    break;
                }
            }
            tocLinks.forEach((link) => {
                const id = decodeURIComponent(link.hash.slice(1));
                if (id === activeId) {
                    link.setAttribute("aria-current", "true");
                } else {
                    link.removeAttribute("aria-current");
                }
            });
        }
    }

    function queueScrollUpdate() {
        if (!scrollQueued) {
            scrollQueued = true;
            window.requestAnimationFrame(updateScrollState);
        }
    }

    window.addEventListener("scroll", queueScrollUpdate, {
        passive: true
    });
    window.addEventListener("resize", queueScrollUpdate);
    updateScrollState();

    const searchData = document.getElementById("search-data");
    const searchInput = document.getElementById("search-input");
    const searchStatus = document.getElementById("search-status");
    const searchResults = document.getElementById("search-results");

    if (!searchData || !searchInput || !searchStatus || !searchResults) {
        return;
    }

    let posts = [];
    const isEnglish = root.lang === "en";
    const messages = isEnglish
        ? {
              emptyStatus: "No posts yet",
              emptyBody: "The first post will appear here.",
              noMatches: (query) =>
                  `No posts found for “${query}”`,
              hint: "Try a shorter keyword.",
              found: (count) => `${count} matching posts`,
              total: (count) => `${count} posts`
          }
        : {
              emptyStatus: "还没有文章",
              emptyBody: "写下第一篇文章后，它会出现在这里。",
              noMatches: (query) =>
                  `没有找到与“${query}”相关的文章`,
              hint: "换一个更短的关键词试试，例如“阅读”或“工具”。",
              found: (count) => `找到 ${count} 篇相关文章`,
              total: (count) => `共 ${count} 篇文章`
          };
    try {
        posts = JSON.parse(searchData.textContent || "[]");
    } catch {
        searchStatus.textContent = "搜索索引读取失败。";
        return;
    }

    const escapePattern = (value) =>
        value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    function appendHighlighted(parent, text, terms) {
        if (!terms.length) {
            parent.append(document.createTextNode(text));
            return;
        }
        const pattern = new RegExp(
            `(${terms.map(escapePattern).join("|")})`,
            "gi"
        );
        const parts = String(text).split(pattern);
        const lowered = terms.map((term) => term.toLocaleLowerCase());
        parts.forEach((part) => {
            if (!part) {
                return;
            }
            if (lowered.includes(part.toLocaleLowerCase())) {
                const mark = document.createElement("mark");
                mark.textContent = part;
                parent.append(mark);
            } else {
                parent.append(document.createTextNode(part));
            }
        });
    }

    function normalizeSearchText(value) {
        return String(value).toLocaleLowerCase().normalize("NFKC");
    }

    function searchPosts(query) {
        const normalized = normalizeSearchText(query.trim());
        if (!normalized) {
            return posts
                .map((post) => ({ post, score: 0 }))
                .sort((left, right) =>
                    right.post.date.localeCompare(left.post.date)
                );
        }
        const terms = normalized.split(/\s+/).filter(Boolean);
        return posts
            .map((post) => {
                const fields = [
                    [post.title, 8],
                    [post.description, 4],
                    [post.tags.join(" "), 3],
                    [post.category, 2],
                    [post.content, 1]
                ].map(([text, weight]) => [
                    normalizeSearchText(text || ""),
                    weight
                ]);
                if (
                    !terms.every((term) =>
                        fields.some(([text]) => text.includes(term))
                    )
                ) {
                    return null;
                }
                const score = terms.reduce((total, term) => {
                    return (
                        total +
                        fields.reduce((fieldTotal, [text, weight]) => {
                            if (!text.includes(term)) {
                                return fieldTotal;
                            }
                            return fieldTotal + weight;
                        }, 0)
                    );
                }, 0);
                return { post, score };
            })
            .filter(Boolean)
            .sort(
                (left, right) =>
                    right.score - left.score ||
                    right.post.date.localeCompare(left.post.date)
            );
    }

    function renderSearch(query) {
        const trimmed = query.trim();
        const terms = [...new Set(trimmed.split(/\s+/).filter(Boolean))];
        if (!posts.length) {
            searchStatus.textContent = messages.emptyStatus;
            searchResults.replaceChildren();
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = messages.emptyBody;
            searchResults.append(empty);
            return;
        }
        const matches = searchPosts(trimmed);
        searchResults.replaceChildren();

        if (!matches.length) {
            searchStatus.textContent = messages.noMatches(trimmed);
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = messages.hint;
            searchResults.append(empty);
            return;
        }

        searchStatus.textContent = trimmed
            ? messages.found(matches.length)
            : messages.total(matches.length);

        matches.forEach(({ post }) => {
            const article = document.createElement("article");
            article.className = "search-result";

            const time = document.createElement("time");
            time.dateTime = post.date;
            time.textContent = post.date;

            const heading = document.createElement("h2");
            const link = document.createElement("a");
            link.href = post.url;
            appendHighlighted(link, post.title, terms);
            heading.append(link);

            const description = document.createElement("p");
            appendHighlighted(description, post.description, terms);

            article.append(time, heading, description);
            searchResults.append(article);
        });
    }

    const initialQuery =
        new URLSearchParams(window.location.search).get("q") || "";
    searchInput.value = initialQuery;
    renderSearch(initialQuery);

    searchInput.addEventListener("input", () => {
        const query = searchInput.value;
        renderSearch(query);
        const url = new URL(window.location.href);
        if (query.trim()) {
            url.searchParams.set("q", query.trim());
        } else {
            url.searchParams.delete("q");
        }
        window.history.replaceState(null, "", url);
    });
})();
