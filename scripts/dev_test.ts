import { deepStrictEqual, rejects } from "node:assert/strict";
import { ensureWindowsDocker } from "./dev.ts";

function fakeDocker(
  ...results: { code: number; stdout?: string; stderr?: string }[]
) {
  const calls: string[][] = [];
  const encoder = new TextEncoder();
  return {
    calls,
    run(args: string[]) {
      calls.push(args);
      const { code, stdout = "", stderr = "" } = results[calls.length - 1];
      return Promise.resolve({
        code,
        success: code === 0,
        signal: null,
        stdout: encoder.encode(stdout),
        stderr: encoder.encode(stderr),
      });
    },
  };
}

const probe = ["info", "--format", "{{.OSType}}"];

Deno.test("dev:start reuses a running Linux Docker engine", async () => {
  const docker = fakeDocker({ code: 0, stdout: "linux\r\n" });

  await ensureWindowsDocker(new AbortController().signal, docker.run);

  deepStrictEqual(docker.calls, [probe]);
});

Deno.test("dev:start waits for the Linux Docker engine after starting Desktop", async () => {
  const docker = fakeDocker(
    { code: 1 },
    { code: 0 },
    { code: 1 },
    { code: 0, stdout: "linux\n" },
  );

  await ensureWindowsDocker(new AbortController().signal, docker.run);

  deepStrictEqual(docker.calls, [probe, ["desktop", "start"], probe, probe]);
});

Deno.test("dev:start explains how to switch from Windows containers", async () => {
  const docker = fakeDocker({ code: 0, stdout: "windows\n" });

  await rejects(
    ensureWindowsDocker(new AbortController().signal, docker.run),
    /Switch to Linux containers/,
  );
  deepStrictEqual(docker.calls, [probe]);
});

Deno.test("dev:start reports a Docker Desktop startup error", async () => {
  const docker = fakeDocker(
    { code: 1 },
    { code: 1, stderr: "Docker Desktop is unavailable" },
  );

  await rejects(
    ensureWindowsDocker(new AbortController().signal, docker.run),
    /Docker Desktop is unavailable/,
  );
  deepStrictEqual(docker.calls, [probe, ["desktop", "start"]]);
});
