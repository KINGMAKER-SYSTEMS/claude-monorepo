import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const repoDir = fileURLToPath(new URL("../../../", import.meta.url));
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function install(databaseUrl?: string): string {
  const dir = mkdtempSync(join(repoDir, ".launchagent-test-"));
  tempDirs.push(dir);
  const bin = join(dir, "bin");
  const home = join(dir, "home");
  mkdirSync(bin);
  mkdirSync(home);

  // Never invoke the host's launchctl or require macOS to test rendering.
  for (const [name, body] of Object.entries({
    uname: "echo Darwin",
    pnpm: "exit 0",
    plutil: "exit 0",
    launchctl: "exit 0",
  })) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  }

  execFileSync("/bin/bash", [join(repoDir, "scripts/install-launchagent.sh")], {
    env: {
      HOME: home,
      PATH: `${bin}:/usr/bin:/bin`,
      ...(databaseUrl === undefined ? {} : { DATABASE_URL: databaseUrl }),
    },
  });
  return readFileSync(join(home, "Library/LaunchAgents/com.brain.daemon.plist"), "utf8");
}

describe("LaunchAgent database configuration", () => {
  it.each([undefined, ""])("uses the Compose default when DATABASE_URL is %s", (value) => {
    expect(install(value)).toContain(
      "<key>DATABASE_URL</key>\n      <string>postgres://brain:brain@localhost:5433/brain</string>",
    );
  });

  it("preserves an explicitly supplied DATABASE_URL", () => {
    const url = "postgres://custom:secret@db.example.com:6543/custom";
    expect(install(url)).toContain(`<key>DATABASE_URL</key>\n      <string>${url}</string>`);
  });
});
