import {
  forwardWebhook,
  keepServeoConnected,
  readServeoOutput,
  registerWebhook,
  serveoSshArgs,
  webhookPath,
} from "./dev.ts";

Deno.test("reconnects Serveo until the development session is stopped", async () => {
  const controller = new AbortController();
  const delays: number[] = [];
  let attempts = 0;
  await keepServeoConnected(controller.signal, (_signal, markReady) => {
    attempts++;
    if (attempts === 2) markReady();
    if (attempts === 4) controller.abort();
    return Promise.reject(new Error("SSH disconnected"));
  }, (delay) => {
    delays.push(delay);
    return Promise.resolve();
  });
  if (attempts !== 4 || delays.join() !== "1000,1000,2000") {
    throw new Error("Expected retries, backoff reset, and a clean stop");
  }
});

Deno.test("builds anonymous and authenticated Serveo SSH commands", () => {
  const anonymous = serveoSshArgs();
  const key = "C:/Users/Example User/.ssh/serveo";
  const authenticated = serveoSshArgs(key, "my-app.serveousercontent.com");
  if (
    anonymous.includes("-i") ||
    anonymous.includes("BatchMode=yes") ||
    !anonymous.includes("80:127.0.0.1:80") ||
    !authenticated.includes("BatchMode=yes") ||
    authenticated[authenticated.indexOf("-i") + 1] !== key ||
    !authenticated.includes("my-app.serveousercontent.com:80:127.0.0.1:80")
  ) {
    throw new Error("Expected anonymous forwarding and explicit key selection");
  }
});

Deno.test("rejects a Serveo hostname containing a URL or remote-forward syntax", () => {
  for (const hostname of ["https://my-app.example", "my-app.example:22"]) {
    try {
      serveoSshArgs("key", hostname);
    } catch {
      continue;
    }
    throw new Error(`Unexpectedly accepted ${hostname}`);
  }
});

Deno.test("reads the assigned HTTPS origin from the Serveo SSH stream", async () => {
  for (
    const [protocol, host] of [
      ["HTTP", "first.serveo.net"],
      ["HTTPS", "second.serveousercontent.com"],
    ] as const
  ) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(
          "See https://serveo.net/docs/\r\n\x1b[32mForwarding " +
            protocol + " traffic from https://",
        ));
        controller.enqueue(encoder.encode(host + "/\x1b[0m\r\n"));
        controller.enqueue(encoder.encode("Tunnel closed\n"));
        controller.close();
      },
    });
    const urls: string[] = [];
    const lines: string[] = [];
    await readServeoOutput(stream, (url) => urls.push(url), (line) => {
      lines.push(line);
    });
    if (urls.length !== 1 || urls[0] !== `https://${host}`) {
      throw new Error(`Expected the assigned HTTPS origin for ${host}`);
    }
    if (lines.at(-1) !== "Tunnel closed") {
      throw new Error(
        "Expected SSH output to be drained after finding the URL",
      );
    }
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
