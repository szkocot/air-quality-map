import type { Feed, Observation } from './types';

export const pagesMode = import.meta.env.MODE === 'pages';
export const stationFeedUrl = pagesMode
  ? import.meta.env.BASE_URL + 'data/stations.json'
  : '/api/stations';

export function historyUrl(id: string) {
  return pagesMode
    ? import.meta.env.BASE_URL +
        'data/history/' +
        encodeURIComponent(id.replace(':', '-')) +
        '.json'
    : '/api/stations/' + encodeURIComponent(id) + '/history';
}

async function getJson(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('Data unavailable');
  return response.json();
}

export async function fetchFeed(signal?: AbortSignal): Promise<Feed> {
  const feed = await getJson(stationFeedUrl, signal);
  if (
    !Array.isArray(feed?.stations) ||
    !feed.providers ||
    typeof feed.generatedAt !== 'number'
  )
    throw new Error('Invalid station feed');
  return feed;
}
export async function fetchHistory(
  id: string,
  signal: AbortSignal,
): Promise<Observation[]> {
  const feed = await getJson(historyUrl(id), signal);
  if (!Array.isArray(feed?.observations))
    throw new Error('Invalid station history');
  return feed.observations.filter(
    (o: Observation) => o.fetchedAt >= Date.now() - 7 * 86400000,
  );
}
