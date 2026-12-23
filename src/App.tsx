import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  lazy,
  Suspense,
  type CSSProperties,
} from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleDot,
  Clock3,
  Droplets,
  Gauge,
  Layers3,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type { Map as MapInstance } from 'maplibre-gl';
const AirMap = lazy(() => import('./Map'));
const History = lazy(() => import('./History'));
import { age, colorFor, copy, formatValue } from './i18n';
import { fetchFeed, pagesMode } from './api';
import type { Feed, Language, Metric, Station } from './types';

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem('airmap-language');
    if (saved === 'en' || saved === 'pl') return saved;
  } catch {}
  return navigator.language.startsWith('pl') ? 'pl' : 'en';
}
const normalize = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('ł', 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export default function App() {
  const [lang, setLang] = useState<Language>(initialLanguage),
    [feed, setFeed] = useState<Feed | null>(null),
    [error, setError] = useState(false);
  const [query, setQuery] = useState(''),
    [metric, setMetric] = useState<Metric>('pm25'),
    [heat, setHeat] = useState(true),
    [inpost, setInpost] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [bounds, setBounds] = useState<number[] | null>(null),
    [mobileList, setMobileList] = useState(false),
    [locationError, setLocationError] = useState(false);
  const [limit, setLimit] = useState(50),
    [now, setNow] = useState(Date.now);
  const map = useRef<MapInstance | null>(null),
    t = copy[lang];
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await fetchFeed(signal);
      setFeed(data);
      setError(false);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(true);
    }
  }, []);
  useEffect(() => {
    const c = new AbortController();
    void refresh(c.signal);
    const timer = setInterval(() => {
      void refresh(c.signal);
      setNow(Date.now());
    }, 30000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'pl'
        ? 'AirMap — Mapa jakości powietrza'
        : 'AirMap — Air quality map';
    try {
      localStorage.setItem('airmap-language', lang);
    } catch {}
  }, [lang]);
  const stations = useMemo(
    () =>
      inpost
        ? (feed?.stations || []).map((s) => ({
            ...s,
            stale:
              s.stale ||
              !s.fetchedAt ||
              now - Math.min(s.fetchedAt, s.measuredTo ?? s.fetchedAt) >
                3600000,
          }))
        : [],
    [feed, inpost, now],
  );
  const selected = stations.find((s) => s.id === selectedId) || null;
  const recent = stations.filter(
    (s) => !s.stale && Number.isFinite(s.values[metric]),
  );
  const paused = pagesMode && feed?.providers.inpost?.state === 'paused';
  const awaitingSnapshot = pagesMode && !feed?.generatedAt;
  const collectedStatus = pagesMode
    ? paused
      ? t.collectionPaused
      : awaitingSnapshot || !feed?.generatedAt
        ? t.awaitingSnapshot
        : `${t.snapshotPublished}: ${age(feed.generatedAt, lang)}`
    : recent.length
      ? t.live
      : t.collecting;
  const results = useMemo(
    () =>
      stations
        .filter((s) =>
          query
            ? normalize(`${s.city} ${s.address} ${s.name}`).includes(
                normalize(query),
              )
            : !bounds ||
              (s.lon >= bounds[0] &&
                s.lat >= bounds[1] &&
                s.lon <= bounds[2] &&
                s.lat <= bounds[3]),
        )
        .sort(
          (a, b) =>
            Number(a.stale) - Number(b.stale) ||
            (a.city || '').localeCompare(b.city || '', lang),
        ),
    [stations, query, bounds, lang],
  );
  const select = (id: string) => {
    const station = stations.find((s) => s.id === id);
    if (!station) return;
    setSelectedId(id);
    setMobileList(false);
    map.current?.flyTo({
      center: [station.lon, station.lat],
      zoom: Math.max(map.current.getZoom(), 11),
      essential: false,
    });
  };
  const locate = () => {
    setLocationError(false);
    if (!navigator.geolocation) {
      setLocationError(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        map.current?.flyTo({
          center: [p.coords.longitude, p.coords.latitude],
          zoom: 12,
        }),
      () => setLocationError(true),
      { timeout: 10000 },
    );
  };
  const reset = () => {
    map.current?.flyTo({ center: [19.1, 52.05], zoom: 5.6 });
    setQuery('');
    setSelectedId(null);
    setMobileList(false);
  };
  function row(s: Station) {
    return (
      <button
        className={`station-row ${s.id === selectedId ? 'selected' : ''}`}
        key={s.id}
        onClick={() => select(s.id)}
      >
        <span
          className="station-dot"
          style={{
            background: s.stale ? '#a6afa9' : colorFor(s.values[metric]),
          }}
        />
        <span className="station-description">
          <strong>{s.city || s.name}</strong>
          <span>{s.address || s.name}</span>
          <small>
            {s.name} · {s.fetchedAt ? age(s.fetchedAt, lang) : t.pending}
          </small>
        </span>
        <span
          className="station-value"
          style={{ color: s.stale ? '#919a94' : colorFor(s.values[metric]) }}
        >
          {formatValue(s.values[metric], lang)}
          <small>µg/m³</small>
        </span>
        <ChevronRight size={14} />
      </button>
    );
  }
  return (
    <div className="app">
      <header className="topbar">
        <a
          className="brand"
          href={import.meta.env.BASE_URL}
          aria-label="AirMap"
        >
          <span className="brand-symbol">
            <Wind size={23} />
          </span>
          <span>
            air<span className="brand-light">map</span>
            <i />
          </span>
        </a>
        <div className="header-context">
          <span className="header-dot" />
          {t.map}
          <span className="header-divider" />
          {lang === 'pl' ? 'Polska' : 'Poland'}
        </div>
        <fieldset className="language-switch" aria-label={t.language}>
          <button onClick={() => setLang('en')} aria-pressed={lang === 'en'}>
            EN
          </button>
          <button onClick={() => setLang('pl')} aria-pressed={lang === 'pl'}>
            PL
          </button>
        </fieldset>
      </header>
      <main>
        <aside className={`sidebar ${mobileList ? 'list-open' : ''}`}>
          <div className="sidebar-intro">
            <span className="eyebrow">
              <span />
              {t.readings}
            </span>
            <h1>{t.title}</h1>
            <p>{t.subtitle}</p>
          </div>
          <div className="searchbox">
            <Search size={18} />
            <input
              aria-label={t.search}
              placeholder={t.search}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(50);
                setMobileList(true);
              }}
            />
            {query && (
              <button
                aria-label={
                  lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'
                }
                onClick={() => setQuery('')}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <div className="network-section">
            <h2>{t.sources}</h2>
            <label className="source-option">
              <span className="provider-mark inpost">
                in<span>post</span>
              </span>
              <span className="source-name">InPost</span>
              <input
                type="checkbox"
                checked={inpost}
                onChange={(e) => setInpost(e.target.checked)}
              />
              <span className="check-box">{inpost && <Check size={12} />}</span>
            </label>
            <div
              className="source-option unavailable"
              title={t.unavailableDetail}
            >
              <span className="provider-mark allegro">a</span>
              <span className="source-name">
                Allegro One<small>{t.unavailable}</small>
              </span>
              <span className="unavailable-dash">—</span>
            </div>
          </div>
          <div className="coverage">
            <div>
              <strong>{feed ? recent.length.toLocaleString(lang) : '—'}</strong>
              <span>{t.fresh}</span>
            </div>
            <span className="coverage-detail">
              {stations.length.toLocaleString(lang)}
              <br />
              {t.catalog}
            </span>
            <span className="coverage-line" />
          </div>
          <div className="list-heading">
            <h2>
              {query ? t.explore : t.nearby} <span>{results.length}</span>
            </h2>
            <button
              className="mobile-list-toggle"
              aria-label={t.openList}
              aria-expanded={mobileList}
              onClick={() => setMobileList(!mobileList)}
            >
              {mobileList ? <Minus size={16} /> : <Plus size={16} />}
            </button>
          </div>
          <div className="station-list" aria-label={t.stations}>
            {!feed ? (
              <div className="empty-state">
                <CircleDot size={25} />
                <p>{error ? t.networkError : t.loading}</p>
                {error && (
                  <button onClick={() => void refresh()}>{t.retry}</button>
                )}
              </div>
            ) : !results.length ? (
              <div className="empty-state">
                <Search size={25} />
                <p>
                  {awaitingSnapshot
                    ? paused
                      ? t.collectionPaused
                      : t.awaitingSnapshot
                    : t.empty}
                </p>
                <small>{awaitingSnapshot ? t.snapshotHint : t.emptyHint}</small>
                <button onClick={reset}>{t.reset}</button>
              </div>
            ) : (
              <>
                {results.slice(0, limit).map(row)}
                {results.length > limit && (
                  <button
                    className="show-more"
                    onClick={() => setLimit((v) => v + 50)}
                  >
                    {lang === 'pl' ? 'Pokaż więcej' : 'Show more'}{' '}
                    <ChevronRight size={15} />
                  </button>
                )}
              </>
            )}
          </div>
          <div className="sidebar-footer">
            <span className={`status-dot ${recent.length ? 'live' : ''}`} />
            <span>{collectedStatus}</span>
            <Wind size={15} />
          </div>
        </aside>
        <section className="map-section">
          <Suspense
            fallback={<output className="map-loading">{t.loading}</output>}
          >
            <AirMap
              stations={stations}
              metric={metric}
              heat={heat}
              lang={lang}
              selected={selected}
              onSelect={select}
              onBounds={setBounds}
              onReady={(m) => {
                map.current = m;
              }}
            />
          </Suspense>
          <div className="map-toolbar">
            <fieldset className="segmented" aria-label={t.layer}>
              <button aria-pressed={!heat} onClick={() => setHeat(false)}>
                <CircleDot size={16} />
                {t.stations}
              </button>
              <button aria-pressed={heat} onClick={() => setHeat(true)}>
                <Layers3 size={16} />
                {t.heatmap}
              </button>
            </fieldset>
            <fieldset className="segmented metric-switch" aria-label={t.metric}>
              <button
                aria-pressed={metric === 'pm25'}
                onClick={() => setMetric('pm25')}
              >
                PM2.5
              </button>
              <button
                aria-pressed={metric === 'pm10'}
                onClick={() => setMetric('pm10')}
              >
                PM10
              </button>
            </fieldset>
          </div>
          {error && (
            <div className="feed-error" role="alert">
              {t.networkError}
              <button onClick={() => void refresh()}>{t.retry}</button>
            </div>
          )}
          <div className="map-controls">
            <button aria-label={t.location} title={t.location} onClick={locate}>
              <LocateFixed size={20} />
            </button>
            <div>
              <button
                aria-label={lang === 'pl' ? 'Przybliż' : 'Zoom in'}
                onClick={() => map.current?.zoomIn()}
              >
                <Plus size={20} />
              </button>
              <button
                aria-label={lang === 'pl' ? 'Oddal' : 'Zoom out'}
                onClick={() => map.current?.zoomOut()}
              >
                <Minus size={20} />
              </button>
            </div>
            <button aria-label={t.reset} title={t.reset} onClick={reset}>
              <MapPin size={19} />
            </button>
          </div>
          {locationError && (
            <div className="location-error" role="alert">
              {t.locationError}
              <button
                aria-label={lang === 'pl' ? 'Zamknij' : 'Close'}
                onClick={() => setLocationError(false)}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <div className="legend">
            <div className="legend-title">
              <span>
                {heat
                  ? t.intensity
                  : `${metric === 'pm25' ? 'PM2.5' : 'PM10'} · µg/m³`}
              </span>
              <span className="legend-icon">
                {heat ? <Layers3 size={14} /> : <CircleDot size={14} />}
              </span>
            </div>
            <div className="color-ramp" />
            <div className="legend-labels">
              {heat ? (
                <>
                  <span>{t.low}</span>
                  <span>{t.high}</span>
                </>
              ) : (
                <>
                  <span>0</span>
                  <span>25</span>
                  <span>50</span>
                  <span>75</span>
                  <span>100+</span>
                </>
              )}
            </div>
            <p>{heat ? t.heatNote : t.pointNote}</p>
          </div>
          <div className="map-caption">
            <span />
            {recent.length
              ? `${recent.length.toLocaleString(lang)} ${t.fresh}`
              : collectedStatus}
          </div>
          {selected && (
            <section className="detail-panel" aria-label={t.details}>
              <div className="detail-header">
                <span className="eyebrow">
                  <MapPin size={12} />
                  INPOST · {selected.name}
                </span>
                <button
                  aria-label={t.close}
                  onClick={() => setSelectedId(null)}
                >
                  <X size={19} />
                </button>
              </div>
              <h2>{selected.city || selected.name}</h2>
              <p className="detail-address">{selected.address}</p>
              <div
                className="reading-hero"
                style={
                  {
                    '--reading-color': selected.stale
                      ? '#8c9890'
                      : colorFor(selected.values[metric]),
                  } as CSSProperties
                }
              >
                <span className="reading-label">
                  {metric === 'pm25' ? 'PM2.5' : 'PM10'} <span>µg/m³</span>
                </span>
                <div>
                  <strong>{formatValue(selected.values[metric], lang)}</strong>
                  <Wind size={40} strokeWidth={1} />
                </div>
                <span className="reading-status">
                  <span />
                  {selected.stale
                    ? selected.fetchedAt
                      ? t.stale
                      : t.pending
                    : t.lowerCaption}
                </span>
              </div>
              <div className="retrieved">
                <Clock3 size={13} />
                <span>
                  {selected.fetchedAt
                    ? `${t.retrieved} ${age(selected.fetchedAt, lang)}`
                    : t.pending}
                </span>
              </div>
              <p className="sampling-note">
                {selected.measuredFrom && selected.measuredTo
                  ? `${t.measurementWindow}: ${new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(selected.measuredFrom)} – ${new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(selected.measuredTo)}`
                  : t.unknownTime}
              </p>
              <div className="weather">
                <div>
                  <Thermometer size={17} />
                  <strong>
                    {formatValue(selected.values.temperature, lang)}
                    <small> °C</small>
                  </strong>
                  <span>{t.temperature}</span>
                </div>
                <div>
                  <Droplets size={17} />
                  <strong>
                    {formatValue(selected.values.humidity, lang)}
                    <small> %</small>
                  </strong>
                  <span>{t.humidity}</span>
                </div>
                <div>
                  <Gauge size={17} />
                  <strong>{formatValue(selected.values.pressure, lang)}</strong>
                  <span>hPa · {t.pressure}</span>
                </div>
              </div>
              <Suspense fallback={<p className="footnote">{t.loading}</p>}>
                <History
                  key={`${selected.id}:${selected.fetchedAt}`}
                  id={selected.id}
                  metric={metric}
                  lang={lang}
                />
              </Suspense>
              <div className="detail-coordinates">
                {selected.lat.toFixed(5)}° N, {selected.lon.toFixed(5)}° E{' '}
                <ArrowUpRight size={12} />
              </div>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}
