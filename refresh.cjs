"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { compileCatalogue } = require("./catalog.cjs");

const runGit = promisify(execFile);
const tag = /(<script type="application\/json" id="base-data">)([\s\S]*?)(<\/script>)/;

async function request(url) {
  for (let attempt = 1; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Wraeclast-Toolkit-Pages" },
        signal: AbortSignal.timeout(25000)
      });
      if (!response.ok) throw Error(response.status + " " + url);
      return await response.text();
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn("Retry " + attempt + ": " + error.message);
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    }
  }
}

function compareVersions(first, second) {
  const left = first.split(".").map(Number);
  const right = second.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

async function refresh(file) {
  const previousHtml = await fs.readFile(file, "utf8");
  const match = tag.exec(previousHtml);
  assert.ok(match, "The HTML file has no embedded Base Items catalogue.");
  const previous = JSON.parse(match[2]);
  const { stdout } = await runGit("git", [
    "ls-remote", "--exit-code", "https://github.com/repoe-fork/poe2.git", "refs/heads/master"
  ], { timeout: 25000 });
  const [commit] = stdout.trim().split("\t");
  assert.match(commit, /^[a-f0-9]{40}$/);
  const source = "https://raw.githubusercontent.com/repoe-fork/poe2/" + commit + "/";
  const version = (await request(source + "exported-version.txt")).trim();
  assert.match(version, /^\d+(?:\.\d+){2,}$/);
  assert.ok(compareVersions(version, previous.version) >= 0, "Upstream version moved backwards.");
  const files = ["base_items", "mods", "item_classes", "skill_gems", "skills", "uniques", "augments"];
  const [bases, mods, classNames, skills, details, uniques, augments] = await Promise.all(files.map(async name =>
    JSON.parse(await request(source + "data/" + name + ".json"))));
  const catalogue = compileCatalogue({ bases, mods, classNames, skills, details, uniques, augments, version }, previous);
  const payload = JSON.stringify(catalogue).replaceAll("<", "\\u003c");
  const nextHtml = previousHtml.replace(tag, (_, start, content, end) => start + payload + end);
  await fs.writeFile(file + ".tmp", nextHtml, "utf8");
  await fs.rename(file + ".tmp", file);
  console.log("Base Items · RePoE " + version + " · " + catalogue.rows.length + " records");
}

refresh(path.resolve(process.argv[2] || "index.html")).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
