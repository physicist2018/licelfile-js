// Writes package.json markers into the dual-build output directories so Node
// interprets dist/cjs as CommonJS and dist/esm as ES modules.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const targets = [
  { dir: "dist/cjs", type: "commonjs" },
  { dir: "dist/esm", type: "module" },
];

for (const { dir, type } of targets) {
  const outDir = path.join(root, dir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "package.json"),
    JSON.stringify({ type }, null, 2) + "\n",
  );
}

console.log("postbuild: wrote type markers for dist/cjs and dist/esm");
