/**
 * Minimal JUnit XML summary (zero dependencies, attribute-level parsing).
 * Used by `reqflow metrics <ID> --junit <file>` to attach test counts to the
 * metrics report; the file is only read when the flag is given.
 */
import { readFileSync } from "node:fs";
import type { TestSummary } from "./types.ts";

export function parseJunit(xml: string, source = "(inline)"): TestSummary {
  const suites: TestSummary = { source, suites: 0, tests: 0, failures: 0, errors: 0, skipped: 0 };
  for (const m of xml.matchAll(/<testsuite\b[^>]*>/g)) {
    const tag = m[0];
    suites.suites += 1;
    const num = (name: string): number => {
      const a = new RegExp(`\\b${name}="(\\d+)"`).exec(tag);
      return a ? Number(a[1]) : 0;
    };
    suites.tests += num("tests");
    suites.failures += num("failures");
    suites.errors += num("errors");
    suites.skipped += num("skipped");
  }
  return suites;
}

export function junitFromFile(file: string): TestSummary {
  return parseJunit(readFileSync(file, "utf8"), file);
}
