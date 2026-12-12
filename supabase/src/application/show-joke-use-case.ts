import { jokeApiClient, jokeCategories } from "../adapters/joke-api-client.ts";

export const showJokeUseCase = {
  categories: jokeCategories,

  async execute(categoryInput = "Any") {
    const clean = String(categoryInput ?? "").trim();
    if (/\s/.test(clean)) return { ok: false, error: "INVALID_INPUT" } as const;

    const categoryInputLower = (clean || "Any").toLowerCase();
    const category = jokeCategories.find(
      (value) => value.toLowerCase() === categoryInputLower,
    );
    if (!category) {
      return {
        ok: false,
        error: "NO_JOKES",
        category: clean,
      } as const;
    }

    try {
      const joke = await jokeApiClient.fetchJoke(category);
      if (!joke)
        return {
          ok: false,
          error: "NO_JOKES",
          category: clean || category,
        } as const;

      return {
        ok: true,
        data: joke,
      } as const;
    } catch {
      return {
        ok: false,
        error: "SERVICE_UNAVAILABLE",
      } as const;
    }
  },
};
