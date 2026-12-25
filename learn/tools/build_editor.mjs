// 打包編輯器。用法：先在 tools/ 執行 npm ci，再執行 node tools/build_editor.mjs
import { createRequire } from "node:module";
import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), mods = path.resolve(process.argv[2] || path.join(root, "tools", "node_modules"));
const { build } = createRequire(mods + "/")("esbuild");
await build({ entryPoints: [path.join(root, "tools/editor.src.js")], bundle: true, format: "esm", minify: true, target: "es2021", nodePaths: [mods], outfile: path.join(root, "vendor/editor.js"), banner: { js: "// CodeMirror 6（MIT，見 codemirror-LICENSE.txt）。原始碼：tools/editor.src.js" }, legalComments: "none" });
