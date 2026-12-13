import { setTimeout as delay } from "node:timers/promises";
import { parseEnv, stripVTControlCharacters } from "node:util";

const gateway = "http://127.0.0.1:54321";
const healthUrl = gateway + "/functions/v1/health";
export const webhookPath = "/functions/v1/telegram-webhook";
const proxyHost = "127.0.0.1";
const proxyPort = 80;
const secretHeader = "x-telegram-bot-api-secret-token";
const localEnvFile = ".env.local";

type WebhookClient = {
  getWebhookInfo(): Promise<{ url: string }>;
  setWebhook(url: string, secret: string): Promise<unknown>;
};

export async function registerWebhook(
  publicUrl: string,
  secret: string,
  telegram: WebhookClient,
) {
  const origin = new URL(publicUrl);
  if (origin.protocol !== "https:" || origin.username || origin.password) {
    throw new Error("Pass an HTTPS tunnel URL without credentials");
  }
  const webhookUrl = new URL(webhookPath, origin).href;
  const currentWebhook = await telegram.getWebhookInfo();
  if (currentWebhook.url === webhookUrl) {
    console.log(`Telegram webhook is already registered at ${webhookUrl}`);
    return;
  }
  await telegram.setWebhook(webhookUrl, secret);
  console.log(`Telegram webhook registered at ${webhookUrl}`);
}

export async function forwardWebhook(request: Request, upstream = fetch) {
  if (new URL(request.url).pathname !== webhookPath) {
    return new Response(null, { status: 404 });
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }

  const headers = new Headers();
  for (const name of ["content-type", secretHeader]) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  try {
    return await upstream(gateway + webhookPath, {
      method: "POST",
      headers,
      body: request.body,
      redirect: "manual",
      signal: request.signal,
    });
  } catch {
    return new Response("Local Edge Function unavailable", { status: 502 });
  }
}

function spawn(command: string, args: string[], signal: AbortSignal) {
  signal.throwIfAborted();
  return new Deno.Command(command, { args, signal }).spawn();
}

async function runTask(args: string[], signal: AbortSignal) {
  const { code } = await spawn("deno", ["task", ...args], signal).status;
  if (code !== 0) {
    throw new Error(`Deno task ${args[0]} exited with code ${code}`);
  }
}

export async function ensureWindowsDocker(
  signal: AbortSignal,
  runDocker = (args: string[], signal: AbortSignal) =>
    new Deno.Command("docker", { args, signal }).output(),
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
  const decoder = new TextDecoder();

  async function linuxEngineReady() {
    deadline.throwIfAborted();
    const info = await runDocker(["info", "--format", "{{.OSType}}"], deadline);
    deadline.throwIfAborted();
    if (!info.success) return false;
    if (decoder.decode(info.stdout).trim() !== "linux") {
      throw new Error(
        'Supabase needs Linux containers. Select "Switch to Linux containers" in the Docker Desktop menu.',
      );
    }
    return true;
  }

  try {
    if (await linuxEngineReady()) return;

    console.log("[Docker] Starting Docker Desktop");
    const start = await runDocker(["desktop", "start"], deadline);
    deadline.throwIfAborted();
    if (!start.success) {
      const details = decoder.decode(start.stderr).trim();
      throw new Error(
        `Docker Desktop could not start (exit code ${start.code}). ` +
          "Open Docker Desktop manually and retry." +
          (details ? `\n${details}` : ""),
      );
    }

    while (!(await linuxEngineReady())) {
      await delay(1_000, undefined, { signal: deadline });
    }
  } catch (error) {
    signal.throwIfAborted();
    if (deadline.aborted) {
      throw new Error(
        "Docker's Linux engine did not respond within 2 minutes. Check Docker Desktop and retry.",
      );
    }
    if (error instanceof Deno.errors.NotFound) {
      throw new Error(
        "Docker CLI was not found. Install Docker Desktop and make sure docker is on PATH.",
      );
    }
    throw error;
  }
}

async function waitForHttp(
  url: string,
  status: number,
  signal: AbortSignal,
  method = "GET",
  timeout = 45_000,
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  while (!deadline.aborted) {
    try {
      const response = await fetch(url, {
        method,
        redirect: "manual",
        signal: AbortSignal.any([deadline, AbortSignal.timeout(3_000)]),
      });
      await response.body?.cancel();
      if (response.status === status) return;
    } catch {
      // Supabase or the public route may still be starting.
    }
    if (!deadline.aborted) {
      await delay(500, undefined, { signal: deadline }).catch(() => {});
    }
  }
  signal.throwIfAborted();
  throw new Error(`Timed out waiting for ${url}`);
}

export function serveoSshArgs(key = "", hostname = "") {
  if (
    hostname &&
    (hostname.length > 253 ||
      hostname
        .split(".")
        .some(
          (label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label),
        ))
  ) {
    throw new Error(
      "SERVEO_HOSTNAME must be a hostname without a scheme or port",
    );
  }
  if (hostname && !key) {
    throw new Error("Set SERVEO_SSH_KEY to use a reserved SERVEO_HOSTNAME");
  }

  const authArgs = key
    ? ["-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-i", key]
    : [
      "-o",
      "BatchMode=no",
      "-o",
      "PubkeyAuthentication=no",
      "-o",
      "IdentityFile=none",
      "-o",
      "IdentityAgent=none",
      "-o",
      "KbdInteractiveAuthentication=yes",
      "-o",
      "PreferredAuthentications=keyboard-interactive",
    ];

  return [
    "-T",
    "-p",
    "443",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    "ConnectTimeout=10",
    "-o",
    "ServerAliveInterval=30",
    "-o",
    "ServerAliveCountMax=3",
    "-o",
    "ExitOnForwardFailure=yes",
    ...authArgs,
    "-R",
    [hostname, "80", proxyHost, proxyPort].filter(Boolean).join(":"),
    "serveo.net",
  ];
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function keepServeoConnected(
  signal: AbortSignal,
  connect: (signal: AbortSignal, markReady: () => void) => Promise<never>,
  wait: (ms: number) => Promise<void> = (ms) =>
    delay(ms, undefined, { signal }),
) {
  let retryMs = 1_000;
  for (let attempt = 1; !signal.aborted; attempt++) {
    console.log(`[Serveo] Connecting (attempt ${attempt})`);
    try {
      await connect(signal, () => {
        retryMs = 1_000;
      });
    } catch (error) {
      if (signal.aborted) return;
      console.warn(
        `[Serveo] ${errorMessage(error)}. Reconnecting in ${retryMs / 1_000}s`,
      );
    }

    try {
      await wait(retryMs);
    } catch (error) {
      if (!signal.aborted) throw error;
    }
    retryMs = Math.min(retryMs * 2, 30_000);
  }
}

export async function readServeoOutput(
  output: ReadableStream<Uint8Array>,
  onUrl: (url: string) => void,
  log: (line: string) => void,
) {
  function handleLine(raw: string) {
    const line = stripVTControlCharacters(raw).trim();
    if (!line) return;
    log(line);
    const match = line.match(
      /^Forwarding HTTPS? traffic from (https:\/\/[^\s]+)/i,
    );
    const url = match ? URL.parse(match[1]) : null;
    if (url && !url.username && !url.password) onUrl(url.origin);
  }

  let pending = "";
  for await (const chunk of output.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) handleLine(line);
  }
  handleLine(pending);
}

async function waitForServeo(url: Promise<string>, failure: Promise<never>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Timed out waiting for the Serveo HTTPS URL")),
      45_000,
    );
  });
  try {
    return await Promise.race([url, failure, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function waitForTunnelReady(route: string, signal: AbortSignal) {
  await Promise.all([
    waitForHttp(route, 405, signal, "HEAD"),
    waitForHttp(healthUrl, 200, signal),
  ]);
}

async function monitorServeo(url: string, signal: AbortSignal): Promise<never> {
  while (true) {
    await delay(10_000, undefined, { signal });
    await waitForHttp(url, 405, signal, "HEAD", 10_000);
  }
}

async function registerTunnelWebhook(publicUrl: string, signal: AbortSignal) {
  while (true) {
    signal.throwIfAborted();
    try {
      await runTask(
        ["dev:webhook:set", publicUrl],
        AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      );
      return;
    } catch (error) {
      signal.throwIfAborted();
      console.warn(`[Serveo] ${errorMessage(error)}. Retrying webhook in 5s`);
      await delay(5_000, undefined, { signal });
    }
  }
}

async function connectServeo(
  args: string[],
  hostname: string,
  startStack: boolean,
  sessionSignal: AbortSignal,
  markReady: () => void,
): Promise<never> {
  const controller = new AbortController();
  const signal = AbortSignal.any([sessionSignal, controller.signal]);
  signal.throwIfAborted();
  const ssh = new Deno.Command("ssh", {
    args,
    signal,
    // Let Serveo use keyboard-interactive without allowing terminal prompts.
    env: { SSH_ASKPASS_REQUIRE: "force", SSH_ASKPASS: "" },
    stdin: "null",
    stdout: "piped",
    stderr: "piped",
  }).spawn();
  const ended = Promise.withResolvers<never>();
  const serveo = Promise.withResolvers<string>();
  function log(line: string) {
    console.log(`[Serveo SSH] ${line}`);
    if (/port forwarding expired/i.test(line)) {
      ended.reject(new Error("Anonymous HTTP tunnel expired"));
    }
  }
  const running: Promise<unknown>[] = [
    ssh.status.then(({ code }) => {
      ended.reject(new Error(`SSH session closed (exit code ${code})`));
    }, ended.reject),
    readServeoOutput(ssh.stdout, serveo.resolve, log).catch(ended.reject),
    readServeoOutput(ssh.stderr, serveo.resolve, log).catch(ended.reject),
  ];

  try {
    const publicUrl = await waitForServeo(serveo.promise, ended.promise);
    if (hostname && new URL(publicUrl).hostname !== hostname.toLowerCase()) {
      throw new Error(
        `Expected hostname ${hostname}, but Serveo assigned ${publicUrl}`,
      );
    }
    const route = publicUrl + webhookPath;
    await Promise.race([
      ended.promise,
      waitForTunnelReady(route, signal),
    ]);
    markReady();
    console.log(`[Serveo] Tunnel ready at ${publicUrl}`);

    const monitor = monitorServeo(route, signal);
    running.push(monitor);
    const connection = Promise.race([ended.promise, monitor]);
    if (startStack) {
      const registration = registerTunnelWebhook(publicUrl, signal);
      running.push(registration);
      await Promise.race([connection, registration]);
    }
    return await connection;
  } finally {
    controller.abort();
    await Promise.allSettled(running);
  }
}

async function runSession(startStack: boolean) {
  const contents = await Deno.readTextFile(localEnvFile).catch((error) => {
    if (!startStack && error instanceof Deno.errors.NotFound) return "";
    throw error;
  });
  const env = parseEnv(contents);
  const key = env.SERVEO_SSH_KEY?.trim() ?? "";
  const hostname = env.SERVEO_HOSTNAME?.trim() ?? "";
  const sshArgs = serveoSshArgs(key, hostname);
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  Deno.addSignalListener("SIGINT", stop);
  if (Deno.build.os !== "windows") Deno.addSignalListener("SIGTERM", stop);

  const running: Promise<unknown>[] = [];
  const failure = Promise.withResolvers<never>();
  function watch(child: Deno.ChildProcess, name: string) {
    running.push(
      child.status.then(({ code }) => {
        failure.reject(new Error(`${name} exited with code ${code}`));
      }, failure.reject),
    );
  }

  try {
    if (startStack) {
      if (Deno.build.os === "windows") await ensureWindowsDocker(signal);
      await runTask(["dev:up"], signal);
      watch(
        spawn(
          "supabase",
          ["functions", "serve", "--env-file", localEnvFile],
          signal,
        ),
        "Supabase Edge Functions",
      );
      await Promise.race([
        failure.promise,
        waitForHttp(healthUrl, 200, signal),
      ]);
    }

    signal.throwIfAborted();
    const proxy = Deno.serve(
      {
        hostname: proxyHost,
        port: proxyPort,
        signal,
        onListen() {},
      },
      (request) => forwardWebhook(request),
    );
    running.push(proxy.finished);
    console.log(
      key
        ? `[Serveo] Using SSH key${hostname ? ` for ${hostname}` : ""}`
        : "[Serveo] Anonymous SSH tunnel (expires after 10 minutes)",
    );
    const tunnel = keepServeoConnected(signal, (signal, markReady) =>
      connectServeo(sshArgs, hostname, startStack, signal, markReady),
    );
    running.push(tunnel);
    await Promise.race([failure.promise, proxy.finished, tunnel]);
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    stop();
    await Promise.allSettled(running);
    Deno.removeSignalListener("SIGINT", stop);
    if (Deno.build.os !== "windows") Deno.removeSignalListener("SIGTERM", stop);
  }
}

async function main([action, publicUrl]: string[]) {
  if (action === "start" || action === "tunnel") {
    await runSession(action === "start");
    return;
  }
  if (action !== "webhook" || !publicUrl) {
    throw new Error("Usage: deno task dev:webhook:set <https://tunnel-host>");
  }
  const { config } = await import("../supabase/src/config.ts");
  const { telegramApiClient } =
    await import("../supabase/src/adapters/telegram-api-client.ts");
  try {
    await registerWebhook(publicUrl, config.webhookSecret, telegramApiClient);
  } catch (error) {
    const message = errorMessage(error);
    throw new Error(message.replaceAll(config.telegramToken, "[redacted]"));
  }
}

if (import.meta.main) {
  try {
    await main(Deno.args);
  } catch (error) {
    console.error(errorMessage(error));
    Deno.exitCode = 1;
  }
}
