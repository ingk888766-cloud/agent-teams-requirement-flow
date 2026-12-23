/**
 * Optional VCS metrics: code-line statistics from `git log --numstat`, used by
 * `reqflow metrics <ID> --git`. Git is only invoked when the flag is given and
 * the workspace is inside a git repository; the pipeline itself never needs it.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { VcsStats } from "./types.ts";

export function isGitRepo(dir: string): boolean {
  if (existsSync(join(dir, ".git"))) return true;
  try {
    return (
      execFileSync("git", ["-C", dir, "rev-parse", "--is-inside-work-tree"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() === "true"
    );
  } catch {
    return false;
  }
}

/** Commit / insertion / deletion / files-changed totals since an optional ISO time. */
export function gitStats(dir: string, since?: string): VcsStats {
  if (!isGitRepo(dir)) throw new Error(`not a git repository: ${dir}`);
  const args = ["-C", dir, "log", "--numstat", "--format=@@@%H"];
  if (since) args.push(`--since=${since}`);
  const out = execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
  let commits = 0;
  let insertions = 0;
  let deletions = 0;
  let filesChanged = 0;
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith("@@@")) {
      commits += 1;
      continue;
    }
    const m = /^(\d+|-)\t(\d+|-)\t/.exec(line);
    if (m) {
      filesChanged += 1;
      if (m[1] !== "-") insertions += Number(m[1]);
      if (m[2] !== "-") deletions += Number(m[2]);
    }
  }
  return {
    repo: dir,
    since: since ?? null,
    commits,
    insertions,
    deletions,
    filesChanged,
    generatedAt: new Date().toISOString(),
  };
}
