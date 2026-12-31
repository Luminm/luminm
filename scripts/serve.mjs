import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "dist"
);

const MIME_TYPES = new Map([
    [".css", "text/css; charset=utf-8"],
    [".gif", "image/gif"],
    [".html", "text/html; charset=utf-8"],
    [".ico", "image/x-icon"],
    [".jpeg", "image/jpeg"],
    [".jpg", "image/jpeg"],
    [".js", "text/javascript; charset=utf-8"],
    [".json", "application/json; charset=utf-8"],
    [".png", "image/png"],
    [".svg", "image/svg+xml; charset=utf-8"],
    [".txt", "text/plain; charset=utf-8"],
    [".webp", "image/webp"],
    [".xml", "application/xml; charset=utf-8"]
]);

function resolveRequestPath(rootDir, requestUrl) {
    let pathname;
    try {
        pathname = decodeURIComponent(
            new URL(requestUrl, "http://localhost").pathname
        );
    } catch {
        return { status: 400 };
    }

    const relative = pathname.replace(/^\/+/, "");
    let target = path.resolve(rootDir, relative);
    if (
        target !== rootDir &&
        !target.startsWith(`${rootDir}${path.sep}`)
    ) {
        return { status: 403 };
    }
    return { status: 200, target };
}

async function findFile(target) {
    try {
        const info = await stat(target);
        if (info.isDirectory()) {
            const index = path.join(target, "index.html");
            const indexInfo = await stat(index);
            return indexInfo.isFile() ? index : null;
        }
        return info.isFile() ? target : null;
    } catch {
        return null;
    }
}

export function startServer({
    rootDir = DEFAULT_ROOT,
    port = Number(process.env.PORT) || 4173,
    host = "127.0.0.1"
} = {}) {
    const resolvedRoot = path.resolve(rootDir);
    const server = http.createServer(async (request, response) => {
        if (request.method !== "GET" && request.method !== "HEAD") {
            response.writeHead(405, { Allow: "GET, HEAD" });
            response.end("Method Not Allowed");
            return;
        }

        const resolved = resolveRequestPath(
            resolvedRoot,
            request.url || "/"
        );
        if (resolved.status !== 200) {
            response.writeHead(resolved.status, {
                "Content-Type": "text/plain; charset=utf-8"
            });
            response.end(
                resolved.status === 400
                    ? "Bad Request"
                    : "Forbidden"
            );
            return;
        }

        let filePath = await findFile(resolved.target);
        let statusCode = 200;
        if (!filePath) {
            statusCode = 404;
            filePath = await findFile(path.join(resolvedRoot, "404.html"));
        }
        if (!filePath) {
            response.writeHead(404, {
                "Content-Type": "text/plain; charset=utf-8"
            });
            response.end("Not Found");
            return;
        }

        const extension = path.extname(filePath).toLowerCase();
        response.writeHead(statusCode, {
            "Content-Type":
                MIME_TYPES.get(extension) || "application/octet-stream",
            "Cache-Control": "no-store"
        });
        if (request.method === "HEAD") {
            response.end();
            return;
        }
        createReadStream(filePath).pipe(response);
    });

    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
            server.removeListener("error", reject);
            resolve(server);
        });
    });
}

const isEntryPoint =
    process.argv[1] &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryPoint) {
    try {
        const server = await startServer();
        const address = server.address();
        const port =
            address && typeof address === "object" ? address.port : 4173;
        console.log(`本地预览：http://127.0.0.1:${port}`);
        const close = () => server.close(() => process.exit(0));
        process.on("SIGINT", close);
        process.on("SIGTERM", close);
    } catch (error) {
        console.error(`预览服务启动失败：${error.message}`);
        process.exitCode = 1;
    }
}
