import { fetchWithTimeout } from './fetch-with-timeout.ts';

export const jokeApiClient = {
  async fetchJoke(category = 'Any') {
    const url = `https://v2.jokeapi.dev/joke/${encodeURIComponent(category)}?safe-mode`;
    const response = await fetchWithTimeout(url);
    if (!response.ok && response.status !== 400 && response.status !== 404) {
      throw new Error(`JokeAPI request failed with status ${response.status}`);
    }

    const raw = await response.json();
    if (raw?.error === true && raw.code === 106 && raw.internalError !== true) return null;
    if (!response.ok || raw?.error !== false || raw.safe === false) {
      throw new Error('JokeAPI returned an error or an invalid response');
    }

    if (raw.type === 'single' && typeof raw.joke === 'string' && raw.joke.trim()) {
      return { category: raw.category ?? category, lines: [raw.joke] };
    }
    if (raw.type === 'twopart' && typeof raw.setup === 'string' && raw.setup.trim()
      && typeof raw.delivery === 'string' && raw.delivery.trim()) {
      return { category: raw.category ?? category, lines: [raw.setup, raw.delivery] };
    }

    throw new Error('JokeAPI returned an unsupported joke format');
  },
};
