// Local-only test runner. No GitHub Actions, remote runners or production calls.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const skipBrowser = process.argv.includes("--skip-browser");
if (process.argv.slice(2).some(arg => arg !== "--skip-browser")) throw new Error("Usage: node tools/local-ci.mjs [--skip-browser]");
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? walk(path) : /\.(?:m?js)$/.test(entry.name) ? [path] : [];
  });
}
for (const dir of ["public", "server", "tools", "test", "tests"]) {
  for (const file of walk(resolve(root, dir))) run(process.execPath, ["--check", file]);
}
if (process.platform !== "win32") {
  for (const file of readdirSync(resolve(root, "tools")).filter(name => name.endsWith(".sh"))) run("bash", ["-n", resolve(root, "tools", file)]);
}
run(process.execPath, ["--test"]);
if (skipBrowser) {
  console.log("PARTIAL LOCAL CHECK: Node tests and syntax passed; browser smoke explicitly skipped.");
} else {
  run(process.execPath, ["tools/browser-components.mjs"]);
  run(process.execPath, ["tools/browser-smoke.mjs"]);
  console.log("FULL LOCAL CHECK PASSED: syntax, Node tests, browser components and browser smoke.");
}
