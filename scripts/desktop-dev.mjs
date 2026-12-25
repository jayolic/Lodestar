import { spawn } from "node:child_process";
import http from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const electronPath = require("electron");

const url = "http://127.0.0.1:43147";

function waitForServer(timeoutMs = 60000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });
      request.on("error", retry);
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error("Lodestar dev server did not start"));
        return;
      }
      setTimeout(tick, 400);
    };
    tick();
  });
}

const nextAlreadyUp = await new Promise((resolve) => {
  const request = http.get(url, (response) => {
    response.resume();
    resolve(Boolean(response.statusCode && response.statusCode < 500));
  });
  request.on("error", () => resolve(false));
});

const children = [];
if (!nextAlreadyUp) {
  const next = spawn("npm", ["run", "dev"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      LODESTAR_SPOTIFY_REDIRECT: "http://127.0.0.1:43821/spotify/callback",
    },
  });
  children.push(next);
  await waitForServer();
}

const electron = spawn(electronPath, ["."], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, LODESTAR_DEV_URL: url },
});
children.push(electron);

function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
}

electron.on("exit", (code) => {
  shutdown();
  process.exit(code ?? 0);
});
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
