import { factApiClient } from '../adapters/fact-api-client.ts';

export const showFactUseCase = {
  async execute() {
    try {
      const text = await factApiClient.fetchRandomFact();
      return { ok: true, data: { text } } as const;
    } catch {
      return { ok: false, error: 'SERVICE_UNAVAILABLE' } as const;
    }
  },
};
