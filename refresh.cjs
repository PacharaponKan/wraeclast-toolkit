"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { compileCatalogue } = require("./catalog.cjs");

const {refreshTree,repo} = require("./passive.cjs");
const exec = promisify(execFile);
async function runGit(...args){
  for(let attempt=1; ;attempt++){
    try{return await exec(...args)}
    catch(error){
      if(attempt===3)throw error;
      await new Promise(resolve=>setTimeout(resolve,attempt*2000));
    }
  }
}
const tag = /(<script type="application\/json" id="base-data">)([\s\S]*?)(<\/script>)/;

async function request(url) {
  for (let attempt = 1; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Wraeclast-Toolkit-Pages",
          ...(new URL(url).hostname==="api.github.com" && process.env.GITHUB_TOKEN ? {Authorization:"Bearer "+process.env.GITHUB_TOKEN} : {}) },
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
  // Verify the actual calculation tables, not just the number of item bases.
  const models = gems => gems.filter(g=>g[9]?.parts?.length);
  const supports = gems => gems.filter(g=>g[9]?.rules?.length);
  for(const count of [models,supports]){
    const current=count(catalogue.sockets);
    assert(current.length>=count(previous.sockets).length*.9,"Incomplete "+count.name);
    console.log(count.name,current.length);
  }
  for(const gem of models(catalogue.sockets))for(const part of gem[9].parts){
    assert(Object.keys(part.levels).length && Number.isFinite(part.speed), "Invalid skill: "+gem[0]);
    for(const [factor,flat,,dot] of Object.values(part.levels)){
      const values=[factor,...Object.values(flat||{}).flat(),...Object.values(dot||{})];
      assert(values.every(Number.isFinite),"Invalid damage: "+gem[0]);
    }
  }
  catalogue.sourceCommit=commit;
  const {stdout:head}=await runGit("git",["ls-remote","--exit-code","https://github.com/"+repo+".git","HEAD"],{timeout:25000});
  const treeCommit=head.split(/\s/)[0];
  assert.match(treeCommit,/^[a-f0-9]{40}$/);
  if(process.env.GITHUB_OUTPUT)await fs.appendFile(process.env.GITHUB_OUTPUT,"revision="+treeCommit+"\n");
  const updated=await refreshTree(previousHtml,request,treeCommit);
  const payload = JSON.stringify(catalogue).replaceAll("<", "\\u003c");
  const nextHtml = updated.replace(tag, (_, start, content, end) => start + payload + end);
  await fs.writeFile(file + ".tmp", nextHtml, "utf8");
  await fs.rename(file + ".tmp", file);
  console.log("Base Items · RePoE " + version + " · " + catalogue.rows.length + " records");
}

refresh(path.resolve(process.argv[2] || "index.html")).catch(error => {
  console.error(process.env.GITHUB_ACTIONS ? "::error::"+error.message.split("\n")[0] : error.message);
  process.exitCode = 1;
});
