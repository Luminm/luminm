import { watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "../src/build.mjs";
import { startServer } from "./serve.mjs";

const rootDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    ".."
);

function logBuild(summary) {
    console.log(
        `已生成 ${summary.htmlCount} 个页面，` +
            `${summary.postCount} 篇文章 -> ${summary.outDir}`
    );
}

const initial = await buildSite({ rootDir });
logBuild(initial);

const server = await startServer({
    rootDir: path.join(rootDir, "dist"),
    port: Number(process.env.PORT) || 4173
});
const address = server.address();
const port = address && typeof address === "object" ? address.port : 4173;
console.log(`本地预览：http://127.0.0.1:${port}`);
console.log("正在监听 content 与 assets，修改并保存后会自动重新构建。");

let rebuildTimer;
let building = false;
let pending = false;

async function rebuild(reason) {
    if (building) {
        pending = true;
        return;
    }
    building = true;
    try {
        const summary = await buildSite({ rootDir });
        console.log(`检测到 ${reason} 变化，页面已重新生成。`);
        logBuild(summary);
    } catch (error) {
        console.error(`重新构建失败：${error.message}`);
    } finally {
        building = false;
        if (pending) {
            pending = false;
            await rebuild(reason);
        }
    }
}

function scheduleBuild(reason) {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => {
        void rebuild(reason);
    }, 120);
}

const watchers = [
    watch(path.join(rootDir, "content"), { recursive: true }, (_event, file) =>
        scheduleBuild(path.join("content", file || ""))
    ),
    watch(path.join(rootDir, "assets"), { recursive: true }, (_event, file) =>
        scheduleBuild(path.join("assets", file || ""))
    )
];

function close() {
    clearTimeout(rebuildTimer);
    watchers.forEach((watcher) => watcher.close());
    server.close(() => process.exit(0));
}

process.on("SIGINT", close);
process.on("SIGTERM", close);
