export type Metric = 'pm25' | 'pm10';
export type Language = 'en' | 'pl';
export type Station = {
  id: string;
  name: string;
  provider: string;
  city?: string;
  address?: string;
  lat: number;
  lon: number;
  values: Record<string, number>;
  fetchedAt: number | null;
  measuredAt: number | null;
  stale: boolean;
  error?: string | null;
};
export type Observation = { fetchedAt: number; values: Record<string, number> };
export type Feed = {
  stations: Station[];
  generatedAt: number;
  providers: Record<
    string,
    { state: string; lastSuccess?: number; catalogPages?: number }
  >;
};
