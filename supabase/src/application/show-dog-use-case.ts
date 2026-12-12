import { dogApiClient } from "../adapters/dog-api-client.ts";

export const showDogUseCase = {
  async execute() {
    try {
      const photoUrl = await dogApiClient.fetchRandomImage();
      return {
        ok: true,
        data: { photoUrl },
      } as const;
    } catch {
      return {
        ok: false,
        error: "SERVICE_UNAVAILABLE",
      } as const;
    }
  },
};
