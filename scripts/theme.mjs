// Run from the repository root. The checked-in HTML is the deployment artifact.
import { globSync, readFileSync, writeFileSync } from "node:fs";

const mode = process.argv[2];
if (!["winter", "coastal", "--check"].includes(mode)) {
  throw new Error("Usage: node scripts/theme.mjs winter|coastal|--check");
}
const check = mode === "--check";
const winter = check
  ? readFileSync("index.html", "utf8").includes('href="/css/winter.css"')
  : mode === "winter";

function assets(resume) {
  if (winter) return `    <link rel="stylesheet" href="/css/winter.css" />
    <script src="/js/winter.js" defer></script>`;

  // Restore a recent same-tab palette before the body paints.
  return `    <link rel="modulepreload" href="/js/coastal-theme.js" />
    <link rel="modulepreload" href="/js/solar.js" />
    <link rel="stylesheet" href="/css/coastal-palette.css" />
    <link rel="stylesheet" href="/css/${resume ? "resume" : "coastal"}-theme.css" />
    <script>
      try {
        const saved = JSON.parse(sessionStorage.getItem("coastal-theme"));
        const dark = matchMedia("(prefers-color-scheme: dark)").matches;
        const age = Date.now() - saved?.t;
        if (saved?.v === 2 && age >= 0 && age < 900000 && saved.d === dark &&
            saved.offset === new Date().getTimezoneOffset()) {
          const root = document.documentElement;
          root.dataset.dark = saved.k;
          root.style.colorScheme = saved.k === "true" ? "dark" : "light";
          for (const [key, value] of Object.entries(saved.vars)) root.style.setProperty(key, value);
          document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.content = saved.tc);
        }
      } catch {}
    </script>
    <script type="module">
      import { startCoastalGold } from "/js/coastal-theme.js";
      startCoastalGold();
    </script>`;
}

const block = /    <!-- theme:start -->[\s\S]*?    <!-- theme:end -->/g;
const pages = globSync(["**/index.html", "404.html"], { exclude: ["node_modules/**", ".git/**"] });
const changes = new Map();
for (const file of pages) {
  const html = readFileSync(file, "utf8");
  if (html.match(block)?.length !== 1) throw new Error(`Check theme markers in ${file}`);
  const next = html.replace(block, () =>
    `    <!-- theme:start -->\n${assets(file === "resume/index.html")}\n    <!-- theme:end -->`
  );
  if (next !== html) changes.set(file, next);
}
if (check && changes.size) throw new Error(`Stale theme blocks: ${[...changes.keys()].join(", ")}`);
for (const [file, html] of changes) writeFileSync(file, html);
