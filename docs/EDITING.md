# 编辑与部署指南

## 1. 修改站点信息

编辑 `content/site.json`：

```json
{
    "siteName": "luminm",
    "author": "luminm",
    "tagline": "技术、生活，与一些没写完的念头。",
    "description": "luminm，记录技术实践、阅读和日常生活的个人博客。",
    "siteUrl": "https://blog.luminm.com",
    "customDomain": "blog.luminm.com",
    "language": "zh-CN",
    "avatar": "/assets/images/luminm-avatar.jpg",
    "email": "x@luminm.com",
    "credit": {
        "prefix": "Blog 前端灵感来自",
        "name": "雨夹雪",
        "url": "https://mizore.blog/",
        "suffix": "老师的博客."
    }
}
```

- `siteUrl` 必须与最终访问地址一致；它用于 RSS、站点地图与社交分享卡片。
- `customDomain` 会在构建时生成 `dist/CNAME`，域名必须与 `siteUrl` 的主机名一致。如果更换域名，这两个字段要一起改。
- `avatar` 指向 `assets/images/` 下的头像图片；替换图片后保持路径一致，或同步修改该字段。
- `email` 生成右下角的 `mailto:` 链接，点击后会调用系统默认邮箱软件并自动填入地址。
- `credit` 生成底部居中的说明文字，其中 `name` 是可点击的署名，`url` 是跳转地址，`suffix` 末尾保留小点。

## 2. 写一篇新文章

复制 `content/posts/_template.md`，文件名改成英文短横线形式，例如 `my-first-trip.md`。文件名决定固定链接：

```text
content/posts/my-first-trip.md
-> /posts/my-first-trip/
```

中文文章放在 `content/posts/`，英文版放在 `content/posts/en/`。一对翻译使用相同的文件名，例如 `content/posts/how-intelligence-emerges.md` 与 `content/posts/en/how-intelligence-emerges.md`，页面右上角的 `EN / 中文` 会直接切换到对应翻译。

新增不带下划线前缀的 `.md` 文件并重新构建后，对应语言的首页、搜索、分类、标签、RSS 与站点地图会自动更新；`_template.md` 不会被发布。

文章开头必须保留这段 front matter：

```markdown
---
title: "文章标题"
date: "2026-12-31"
description: "一句话摘要，会显示在首页搜索、搜索引擎和 RSS 中。"
category: "随笔"
tags: ["生活", "记录"]
---
```

| 字段 | 要求 |
| --- | --- |
| `title` | 必填，文章标题 |
| `date` | 必填，格式必须是 `YYYY-MM-DD` |
| `description` | 必填，一两句话摘要 |
| `category` | 必填，只能有一个，例如“技术” |
| `tags` | 必填，至少一个，用双引号包围 |

阅读时长会按正文长度自动计算。

### 正文语法

- 段落直接写，段与段之间空一行。
- 使用 `##` 和 `###` 作为标题；页面主标题由 `title` 自动生成。
- 支持 **加粗**、*斜体*、~~删除线~~、`行内代码`。
- 链接：`[文字](https://example.com)`。
- 图片：`![说明](/assets/images/photo.jpg "可选标题")`；单独一行的图片会自动显示为带图注的插图。
- 公式：行内使用 `$E = mc^2$` 或 `\(a^2 + b^2 = c^2\)`；独立公式使用 `$$...$$` 或 `\[...\]`。
- 引用：`> 一段引用`。
- 列表：`- 项目` 或 `1. 项目`。
- 表格：用 `|` 分列，第二行用 `---` 分隔。
- 代码块：

````markdown
```js title="example.js"
console.log("hello");
```
````

`title` 可省略；代码块会自动出现语言标记和复制按钮。原始 HTML 会被转义，请使用上面的 Markdown 写法。

### 数学公式

行内公式放在两个美元符号或 `\(...\)` 之间；需要单独成块并居中显示的公式使用 `$$...$$` 或 `\[...\]`：

```markdown
质能方程：$E = mc^2$，勾股定理也可以写成 \(a^2 + b^2 = c^2\)。

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

\[
\sum_{i=1}^n i = \frac{n(n+1)}{2}
\]
```

公式由 KaTeX 在构建时转换为带 MathML 的静态 HTML，样式与字体随站点发布在 `assets/katex/` 中，浏览器不需要加载外部脚本或远程字体。反引号中的内容始终按行内代码显示，围栏代码块也不会解析，不会自动识别为公式；旧稿中的数学记号需要改成上面的 LaTeX 定界符。公式语法错误时会显示错误源码，不会中断构建。正文需要显示美元符号时可写成 `\$`。

图片可以放到 `assets/images/`，Markdown 中使用 `/assets/images/...`。构建时会自动改写为适合当前页面层级的相对路径。

也支持把栅格图片直接写进 Markdown，例如 `![图注](data:image/png;base64,...)`。当前允许 `png`、`jpeg`、`gif`、`webp` 的 Base64 数据；出于安全考虑，`data:image/svg+xml` 不会渲染。

## 3. 修改小记和关于页

小记写在 `content/notes.json`，每条包含 `date` 与 `text`。日期格式同样为 `YYYY-MM-DD`，页面会自动按时间倒序排列；小记页与关于页仍会生成，可通过 `/notes/` 和 `/about/` 访问。

关于页写在 `content/pages/about.md`，可以继续使用文章语法。顶部只需要 `title` 与 `description`。

## 4. 调整颜色、字体与版式

打开 `assets/styles.css`，优先改最上方的变量：

```css
:root {
  --paper: #fbfcfe;
  --ink: #202c39;
  --body: #354453;
  --muted: #596b7d;
  --line: #d8e4ee;
  --accent: #28678f;
  --primary: #85c3ed;
  --secondary: #f1abca;
}
```

深色模式变量在后面的 `:root[data-theme="dark"]` 中。页面宽度、标题字号和窄屏规则也都在本文件下半部分。

如需改导航文字或页面结构，编辑 `src/templates.mjs`。模板保留原始 HTML 结构，每个函数对应一种页面。

当前页头右上角只保留 `Blog` 与主题切换，页脚只保留右侧邮箱和底部来源说明。如果以后恢复更多导航项，直接修改 `renderHeader()`；页脚内容在 `renderFooter()` 与 `content/site.json` 中维护。

## 5. 本地检查

需要 Node.js 22.12 或更高版本。首次使用或依赖变更后，先安装锁定版本的依赖：

```powershell
npm ci
```

启动本地预览：

```powershell
npm run dev
```

保存内容文件后，终端会显示重新生成结果，刷新浏览器即可。结束预览时按 `Ctrl+C`。

提交或部署前运行：

```powershell
npm run check
npm run build
```

`npm run check` 会执行语法检查与自动测试；`dist/` 是可直接部署的静态文件。

## 6. 发布到 GitHub Pages 并绑定 `blog.luminm.com`

### DNS 记录

在管理 `luminm.com` 的域名服务商处新增：

| 类型 | 主机记录 | 记录值 | TTL |
| --- | --- | --- | --- |
| `CNAME` | `blog` | `<GitHub用户名>.github.io` | 自动或 300 秒 |

记录值不要带 `https://`，也不要填写仓库名。例如 GitHub 用户名为 `luminm` 时，记录值就是 `luminm.github.io`。

### GitHub 仓库

1. 新建仓库并推送源码到 `main` 分支。
2. 打开 `Settings -> Pages`，把 `Build and deployment` 的 `Source` 设置为 `GitHub Actions`。
3. 在 `Custom domain` 填入 `blog.luminm.com` 并点击 `Save`。
4. 等待 DNS 检查通过后，开启 `Enforce HTTPS`。
5. 推送到 `main` 会触发 `.github/workflows/pages.yml`，构建测试通过后自动发布。

`content/site.json` 中已经写入 `siteUrl: https://blog.luminm.com` 与 `customDomain: blog.luminm.com`，`npm run build` 会自动生成 `dist/CNAME`。如果修改子域，必须同步更新这两个字段。

如果默认生产分支不是 `main`，同步修改 `.github/workflows/pages.yml` 顶部的分支名。

## 7. 手动部署

不使用 Actions 时，也可以把 `dist/` 的内容发布到任意静态托管服务或 `gh-pages` 分支。不要只上传源码目录，因为线上需要的是生成后的 `dist/`。

## 8. 回退与备份

所有内容都是普通文本，可直接用 Git 提交历史回退。建议每次改动只提交一个主题，例如“新增文章”或“调整配色”，并保留清晰的提交信息。
