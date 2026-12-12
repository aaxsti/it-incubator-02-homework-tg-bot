const gateway = "http://127.0.0.1:54321";
export const webhookPath = "/functions/v1/telegram-webhook";
const funnelPort = 443;
const proxyPort = 3002;
const proxyUrl = `http://127.0.0.1:${proxyPort}`;
const secretHeader = "x-telegram-bot-api-secret-token";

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

async function waitForHttp(
  url: string,
  status: number,
  signal: AbortSignal,
  method = "GET",
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)]);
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
      // Supabase or Tailscale Funnel may still be starting.
    }
    if (!deadline.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`Timed out waiting for ${url}`);
}

type FunnelStatus = {
  TCP?: Record<string, unknown>;
  Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
  AllowFunnel?: Record<string, boolean>;
  Foreground?: Record<string, FunnelStatus>;
};

export function canReuseFunnel(host: string, status: FunnelStatus | null) {
  const endpoint = `${host}:${funnelPort}`;
  const configs = [status, ...Object.values(status?.Foreground ?? {})];
  for (const config of configs) {
    if (!config) continue;
    if (
      config.AllowFunnel?.[endpoint] &&
      config.Web?.[endpoint]?.Handlers?.["/"]?.Proxy === proxyUrl
    ) return true;
    if (config.TCP?.[funnelPort] || config.Web?.[endpoint]) {
      throw new Error(
        `Tailscale port ${funnelPort} is already configured for another route`,
      );
    }
  }
  return false;
}

async function tailscaleStatus<T>(
  args: string[],
  signal: AbortSignal,
): Promise<T> {
  const result = await new Deno.Command("tailscale", { args, signal }).output();
  const decoder = new TextDecoder();
  if (!result.success) {
    throw new Error(
      decoder.decode(result.stderr).trim() || "Tailscale status failed",
    );
  }
  return JSON.parse(decoder.decode(result.stdout));
}

async function runSession(startStack: boolean) {
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  Deno.addSignalListener("SIGINT", stop);
  if (Deno.build.os !== "windows") Deno.addSignalListener("SIGTERM", stop);

  const running: Promise<unknown>[] = [];
  const exited: Promise<never>[] = [];
  function watch(child: Deno.ChildProcess, name: string) {
    running.push(child.status);
    exited.push(child.status.then(({ code }) => {
      throw new Error(`${name} exited with code ${code}`);
    }));
  }

  try {
    const node = await tailscaleStatus<{
      BackendState?: string;
      Self?: { DNSName?: string };
    }>(["status", "--json"], signal);
    const host = node.Self?.DNSName?.replace(/\.$/, "");
    if (node.BackendState !== "Running" || !host) {
      throw new Error("Connect Tailscale before starting the Telegram tunnel");
    }
    const funnelStatus = await tailscaleStatus<FunnelStatus | null>(
      ["funnel", "status", "--json"],
      signal,
    );
    const reuseFunnel = canReuseFunnel(host, funnelStatus);

    if (startStack) {
      await Deno.stat(".env.local");
      await runTask(["start"], signal);
      watch(
        spawn(
          "supabase",
          ["functions", "serve", "--env-file", ".env.local"],
          signal,
        ),
        "Supabase Edge Functions",
      );
      await Promise.race([
        ...exited,
        waitForHttp(gateway + "/functions/v1/health", 200, signal),
      ]);
    }

    signal.throwIfAborted();
    const proxy = Deno.serve({
      hostname: "127.0.0.1",
      port: proxyPort,
      signal,
      onListen() {},
    }, (request) => forwardWebhook(request));
    running.push(proxy.finished);
    if (!reuseFunnel) {
      watch(
        spawn(
          "tailscale",
          ["funnel", `--https=${funnelPort}`, proxyUrl],
          signal,
        ),
        "Tailscale Funnel",
      );
    }
    const publicUrl = `https://${host}`;
    await Promise.race([
      ...exited,
      waitForHttp(publicUrl + webhookPath, 405, signal, "HEAD"),
    ]);
    console.log(`Telegram tunnel ready at ${publicUrl}`);
    if (startStack) {
      await Promise.race([
        ...exited,
        runTask(["webhook:set", publicUrl], signal),
      ]);
    }
    await Promise.race([...exited, proxy.finished]);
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
    throw new Error("Usage: deno task webhook:set <https://tunnel-host>");
  }
  const { config } = await import("../supabase/src/config.ts");
  const { telegramApiClient } = await import(
    "../supabase/src/adapters/telegram-api-client.ts"
  );
  try {
    await registerWebhook(publicUrl, config.webhookSecret, telegramApiClient);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replaceAll(config.telegramToken, "[redacted]"));
  }
}

if (import.meta.main) {
  try {
    await main(Deno.args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    Deno.exitCode = 1;
  }
}
