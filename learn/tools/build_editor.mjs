// 打包編輯器。用法：node tools/build_editor.mjs <裝了 codemirror 和 esbuild 的 node_modules 路徑>
import { createRequire } from "node:module";
import path from "node:path";
const mods = path.resolve(process.argv[2]), root = path.resolve(import.meta.dirname, "..");
const { build } = createRequire(mods + "/")("esbuild");
await build({ entryPoints: [path.join(root, "tools/editor.src.js")], bundle: true, format: "esm", minify: true, target: "es2021", nodePaths: [mods], outfile: path.join(root, "vendor/editor.js"), banner: { js: "// CodeMirror 6（MIT，見 codemirror-LICENSE.txt）。原始碼：tools/editor.src.js" }, legalComments: "none" });
