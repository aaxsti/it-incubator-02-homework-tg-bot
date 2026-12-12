import {
  canReuseFunnel,
  forwardWebhook,
  registerWebhook,
  webhookPath,
} from "./dev.ts";

Deno.test("reuses the existing public Tailscale proxy and protects other routes", () => {
  const host = "dev.example.ts.net";
  const endpoint = host + ":443";
  const config = {
    TCP: { 443: { HTTPS: true } },
    Web: {
      [endpoint]: { Handlers: { "/": { Proxy: "http://127.0.0.1:3002" } } },
    },
    AllowFunnel: { [endpoint]: true },
  };
  if (!canReuseFunnel(host, config) || canReuseFunnel(host, null)) {
    throw new Error("Expected to reuse only the configured Funnel");
  }

  for (
    const conflict of [
      { ...config, AllowFunnel: {} },
      {
        ...config,
        Web: {
          [endpoint]: { Handlers: { "/": { Proxy: "http://127.0.0.1:4000" } } },
        },
      },
    ]
  ) {
    try {
      canReuseFunnel(host, conflict);
    } catch (error) {
      if (
        error instanceof Error && error.message.includes("already configured")
      ) continue;
      throw error;
    }
    throw new Error("Expected a conflicting Tailscale route to be rejected");
  }
});

Deno.test("registers the webhook only when Telegram has a different URL", async () => {
  const calls: string[] = [];
  let url = "https://previous.example" + webhookPath;
  const client = {
    getWebhookInfo: () => Promise.resolve({ url }),
    setWebhook(next: string, secret: string) {
      calls.push(secret);
      url = next;
      return Promise.resolve(true);
    },
  };

  await registerWebhook("https://current.example", "test-secret", client);
  await registerWebhook("https://current.example/", "test-secret", client);
  if (
    calls.join() !== "test-secret" ||
    url !== "https://current.example" + webhookPath
  ) {
    throw new Error("Expected one registration with the new URL and secret");
  }
});

Deno.test("forwards only Telegram webhook POSTs to the local gateway", async () => {
  let body: string | undefined;
  let target: string | undefined;
  const upstream: typeof fetch = async (input, init) => {
    target = String(input);
    const request = new Request(input, init);
    if (
      request.headers.get("x-telegram-bot-api-secret-token") !== "test-secret"
    ) {
      throw new Error("Telegram secret header was lost");
    }
    body = await request.text();
    return new Response(null, { status: 204 });
  };

  for (
    const [path, status] of [["/functions/v1/set-webhook", 404], [
      webhookPath,
      405,
    ]] as const
  ) {
    const response = await forwardWebhook(
      new Request("https://tunnel.example" + path),
      upstream,
    );
    if (response.status !== status || target !== undefined) {
      throw new Error("Request reached the local gateway unexpectedly");
    }
  }

  const response = await forwardWebhook(
    new Request("https://tunnel.example" + webhookPath, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "test-secret",
      },
      body: '{"update_id":42}',
    }),
    upstream,
  );
  if (
    response.status !== 204 ||
    target !== "http://127.0.0.1:54321" + webhookPath ||
    body !== '{"update_id":42}'
  ) {
    throw new Error("Webhook request or upstream response was lost");
  }
});
