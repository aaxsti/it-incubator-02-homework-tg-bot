import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

export default {
  fetch: withSupabase({ auth: "none" }, (req: Request) => {
    if (req.method !== "GET") {
      return Promise.resolve(
        Response.json(
          { error: "Method not allowed" },
          {
            status: 405,
            headers: { Allow: "GET" },
          },
        ),
      );
    }

    return Promise.resolve(Response.json({ status: "ok" }));
  }),
};
