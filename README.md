# luminm · GitHub Pages 博客样板

参考 [mizore.blog](https://mizore.blog/) 的页面气质重新实现的静态博客：窄栏归档、衬线标题、低饱和蓝白配色、深色模式、文章目录、标签、搜索与 RSS。

本仓库代码与插画均为新写，不依赖第三方运行时或 npm 包；现已收录三组中英文研究文章，并保留 `content/posts/_template.md` 供后续写作。

## 本地预览

需要 Node.js 20 或更高版本，无需 `npm install`。

```powershell
npm run dev
```

打开 <http://127.0.0.1:4173>。修改 `content/` 或 `assets/` 后会自动重建；改 `src/` 后请重启命令。

```powershell
npm test
npm run build
npm run preview
```

`npm run build` 会把完整网站输出到 `dist/`。

## 写第一篇

1. 复制 `content/posts/_template.md` 为 `content/posts/my-first-post.md`。
2. 修改文件顶部的标题、日期、摘要、分类、标签，再写正文。
3. 运行 `npm run dev` 预览；确认后运行 `npm run check` 并推送到 `main`，GitHub Actions 会自动部署到 `https://blog.luminm.com`。

英文版使用相同文件名放入 `content/posts/en/`，网页右上角的 `EN / 中文` 会在同篇文章之间切换。正文图片支持 `![说明](data:image/png;base64,...)` 内嵌格式。

## 常见修改入口

| 想改什么 | 改哪里 |
| --- | --- |
| 站点名、作者、简介、头像、邮箱、页脚署名 | `content/site.json` |
| 写中文文章或修改旧文章 | `content/posts/*.md` |
| 写英文版文章 | `content/posts/en/*.md`，与中文版使用相同文件名 |
| 写一条小记 | `content/notes.json` |
| 关于页 | `content/pages/about.md` |
| 配色、字体、间距、圆角等 | `assets/styles.css` 顶部变量 |
| 导航与页面结构 | `src/templates.mjs` |
| 正式域名与 Pages 的 `CNAME` | `content/site.json` 的 `siteUrl` 与 `customDomain` |

详细写法见 [docs/EDITING.md](docs/EDITING.md)。

## 发布到 GitHub Pages 并绑定 `blog.luminm.com`

项目已设置 `siteUrl: https://blog.luminm.com` 与 `customDomain: blog.luminm.com`，每次构建都会生成内容为 `blog.luminm.com` 的 `dist/CNAME`。

1. 新建 GitHub 仓库，把本项目源码推到 `main` 分支；`dist/` 不进入 Git。
2. 在域名服务商添加 `CNAME` 记录：主机记录 `blog`，记录值填写你的 GitHub 用户名对应的 `<用户名>.github.io`。
3. 在仓库进入 `Settings -> Pages -> Build and deployment`，把 `Source` 设为 `GitHub Actions`。
4. 在同一页的 `Custom domain` 填入 `blog.luminm.com` 并保存；DNS 检查通过后勾选 `Enforce HTTPS`。
5. 推送到 `main` 后，`.github/workflows/pages.yml` 会依次测试、构建并部署。

如果正式子域不是 `blog.luminm.com`，同时修改 `content/site.json` 的 `siteUrl` 与 `customDomain` 即可；两者域名必须一致。

## 设计参考与文件

- 页面设计参考：<https://mizore.blog/>
- 编辑说明：[docs/EDITING.md](docs/EDITING.md)
- 实现与进度：[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- 生成结果：`dist/`
