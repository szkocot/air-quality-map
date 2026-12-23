import type { Language } from './types';
export const copy = {
  en: {
    title: 'Air, around you.',
    subtitle: 'A closer look at the air we share.',
    map: 'Air quality map',
    search: 'Search a city, street or station',
    stations: 'Stations',
    heatmap: 'Heatmap',
    sources: 'Sensor networks',
    inpost: 'InPost',
    allegro: 'Allegro One',
    unavailable: 'Feed unavailable',
    unavailableDetail:
      'Allegro sensor access is not yet available. No Allegro readings are shown.',
    readings: 'Current readings',
    fresh: 'recent readings',
    catalog: 'sensors discovered',
    collecting: 'Discovering sensors and collecting readings…',
    empty: 'No matching stations',
    emptyHint: 'Try another location or enable a sensor network.',
    networkError: 'Unable to refresh readings. Last retrieved data is shown.',
    loading: 'Loading stations…',
    retry: 'Try again',
    explore: 'Explore stations',
    nearby: 'Stations in view',
    all: 'All stations',
    viewAll: 'Show all',
    metric: 'Pollutant',
    layer: 'Map view',
    language: 'Language',
    low: 'Lower',
    high: 'Higher',
    intensity: 'Relative particulate intensity',
    heatNote:
      'Weighted by readings and sensor density. Not a concentration forecast between stations.',
    pointNote:
      'Station readings in µg/m³. Gray markers have no recent reading.',
    noHeat: 'Collecting numeric readings for this area.',
    retrieved: 'Retrieved',
    ago: 'ago',
    minutes: 'min',
    hours: 'h',
    justNow: 'just now',
    unknownTime: 'Source sampling time is not provided.',
    measurementWindow: 'Source measurement interval',
    collectionPaused: 'Collection paused; last published readings are shown',
    stale: 'Out of date',
    pending: 'Awaiting reading',
    details: 'Station details',
    close: 'Close station details',
    history: 'Last 7 days',
    historyNote:
      'History builds while your instance is running. Gaps mean no observation was collected.',
    noHistory: 'History will appear as readings are collected.',
    historyError: 'History could not be loaded.',
    temperature: 'Temperature',
    humidity: 'Humidity',
    pressure: 'Pressure',
    current: 'Current',
    average: '7-day average',
    maximum: '7-day peak',
    location: 'My location',
    locationError: 'Location could not be accessed. Search for a city instead.',
    reset: 'Show Poland',
    mapError:
      'The basemap could not be loaded. Station data is still available in the list.',
    live: 'Collecting live data',
    awaitingSnapshot: 'Waiting for the first published snapshot',
    snapshotHint: 'The InPost collector has not published measurements yet.',
    snapshotPublished: 'Snapshot published',
    snapshotHistoryNote:
      'History is published by the collector. Gaps mean no observation was collected.',
    updated: 'Data retrieved',
    readingsCount: 'observations',
    sensor: 'sensor',
    lowerCaption: 'Concentration',
    openList: 'Browse stations',
    back: 'Back',
  },
  pl: {
    title: 'Powietrze wokół Ciebie.',
    subtitle: 'Sprawdź, czym oddychasz w swojej okolicy.',
    map: 'Mapa jakości powietrza',
    search: 'Szukaj miasta, ulicy lub czujnika',
    stations: 'Czujniki',
    heatmap: 'Mapa cieplna',
    sources: 'Sieci czujników',
    inpost: 'InPost',
    allegro: 'Allegro One',
    unavailable: 'Brak dostępu do danych',
    unavailableDetail:
      'Dostęp do czujników Allegro nie jest jeszcze dostępny. Mapa nie pokazuje pomiarów Allegro.',
    readings: 'Aktualne odczyty',
    fresh: 'aktualnych odczytów',
    catalog: 'odkrytych czujników',
    collecting: 'Wyszukiwanie czujników i pobieranie odczytów…',
    empty: 'Brak pasujących czujników',
    emptyHint: 'Zmień lokalizację lub włącz sieć czujników.',
    networkError:
      'Nie udało się odświeżyć danych. Wyświetlamy ostatnio pobrane odczyty.',
    loading: 'Wczytywanie czujników…',
    retry: 'Spróbuj ponownie',
    explore: 'Przeglądaj czujniki',
    nearby: 'Czujniki na mapie',
    all: 'Wszystkie czujniki',
    viewAll: 'Pokaż wszystkie',
    metric: 'Zanieczyszczenie',
    layer: 'Widok mapy',
    language: 'Język',
    low: 'Niższe',
    high: 'Wyższe',
    intensity: 'Względne natężenie pyłów',
    heatNote:
      'Uwzględnia odczyty i zagęszczenie czujników. Nie prognozuje stężeń pomiędzy punktami.',
    pointNote:
      'Odczyty czujników w µg/m³. Szare punkty nie mają aktualnych danych.',
    noHeat: 'Zbieramy odczyty liczbowe dla tego obszaru.',
    retrieved: 'Pobrano',
    ago: 'temu',
    minutes: 'min',
    hours: 'godz.',
    justNow: 'przed chwilą',
    unknownTime: 'Źródło nie podaje czasu wykonania pomiaru.',
    measurementWindow: 'Przedział pomiarowy źródła',
    collectionPaused: 'Zbieranie wstrzymane; ostatnie opublikowane pomiary',
    stale: 'Nieaktualne',
    pending: 'Oczekiwanie na odczyt',
    details: 'Szczegóły czujnika',
    close: 'Zamknij szczegóły czujnika',
    history: 'Ostatnie 7 dni',
    historyNote:
      'Historia powstaje podczas działania aplikacji. Przerwy oznaczają brak zebranych obserwacji.',
    noHistory: 'Historia pojawi się wraz z kolejnymi odczytami.',
    historyError: 'Nie udało się wczytać historii.',
    temperature: 'Temperatura',
    humidity: 'Wilgotność',
    pressure: 'Ciśnienie',
    current: 'Teraz',
    average: 'Średnia z 7 dni',
    maximum: 'Maksimum z 7 dni',
    location: 'Moja lokalizacja',
    locationError: 'Nie udało się odczytać lokalizacji. Wyszukaj miasto.',
    reset: 'Pokaż Polskę',
    mapError:
      'Nie udało się wczytać podkładu mapy. Odczyty są nadal dostępne na liście.',
    live: 'Zbieranie aktualnych danych',
    awaitingSnapshot: 'Oczekiwanie na pierwszą publikację danych',
    snapshotHint: 'Kolektor InPost nie opublikował jeszcze pomiarów.',
    snapshotPublished: 'Publikacja danych',
    snapshotHistoryNote:
      'Historię publikuje kolektor. Przerwy oznaczają brak zebranych obserwacji.',
    updated: 'Dane pobrane',
    readingsCount: 'obserwacji',
    sensor: 'czujnik',
    lowerCaption: 'Stężenie',
    openList: 'Przeglądaj czujniki',
    back: 'Wstecz',
  },
};
export function formatValue(value: number | undefined, lang: Language) {
  return value === undefined || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
}
export function age(timestamp: number | null, lang: Language) {
  const t = copy[lang];
  if (!timestamp) return t.pending;
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return t.justNow;
  return minutes < 60
    ? `${minutes} ${t.minutes} ${t.ago}`
    : `${Math.floor(minutes / 60)} ${t.hours} ${t.ago}`;
}
export function colorFor(value: number | undefined) {
  if (value === undefined) return '#9ba7a2';
  if (value <= 10) return '#36a78a';
  if (value <= 25) return '#93bb64';
  if (value <= 50) return '#e7ba4b';
  if (value <= 75) return '#e98c51';
  if (value <= 100) return '#d95359';
  return '#954a7c';
}
