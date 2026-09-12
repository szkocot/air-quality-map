import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { type GeoJSONSource, type Map as MapInstance } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Station, Metric, Language } from './types';
import { copy, colorFor } from './i18n';
maplibregl.setWorkerUrl(workerUrl);

type Props = {
  stations: Station[];
  metric: Metric;
  heat: boolean;
  lang: Language;
  selected: Station | null;
  onSelect: (id: string) => void;
  onBounds: (bounds: number[]) => void;
  onReady: (map: MapInstance) => void;
};
export default function AirMap({
  stations,
  metric,
  heat,
  lang,
  selected,
  onSelect,
  onBounds,
  onReady,
}: Props) {
  const container = useRef<HTMLElement>(null),
    map = useRef<MapInstance | null>(null);
  const callbacks = useRef({ onSelect, onBounds, onReady });
  callbacks.current = { onSelect, onBounds, onReady };
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    let m: MapInstance;
    try {
      m = new maplibregl.Map({
        container: container.current,
        center: [19.1, 52.05],
        zoom: 5.6,
        minZoom: 3,
        maxZoom: 17,
        style: 'https://tiles.openfreemap.org/styles/positron',
        attributionControl: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = m;
    m.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right',
    );
    m.on('error', () => setFailed(true));
    m.on('load', () => {
      m.addSource('stations', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      m.addLayer({
        id: 'heat',
        type: 'heatmap',
        source: 'stations',
        filter: ['==', ['get', 'fresh'], true],
        paint: {
          'heatmap-weight': [
            'interpolate',
            ['linear'],
            ['get', 'value'],
            0,
            0,
            10,
            0.25,
            25,
            0.5,
            50,
            0.8,
            100,
            1,
          ],
          'heatmap-intensity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            1.2,
            10,
            1.4,
          ],
          'heatmap-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            18,
            7,
            32,
            11,
            48,
            15,
            65,
          ],
          'heatmap-opacity': 0.65,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(62,166,144,0)',
            0.12,
            'rgba(77,178,149,0.25)',
            0.3,
            '#88c78e',
            0.5,
            '#e9d47b',
            0.7,
            '#eea268',
            0.85,
            '#df6b69',
            1,
            '#9e557f',
          ],
        },
      });
      m.addLayer({
        id: 'dots',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            3.5,
            8,
            6,
            12,
            9,
          ],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.92,
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 1.5,
        },
      });
      m.addLayer({
        id: 'selected',
        type: 'circle',
        source: 'stations',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': 14,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#173e36',
          'circle-stroke-width': 2,
        },
      });
      m.on('click', 'dots', (event) => {
        const id = event.features?.[0]?.properties?.id;
        if (id) callbacks.current.onSelect(String(id));
      });
      m.on('mouseenter', 'dots', () => {
        m.getCanvas().style.cursor = 'pointer';
      });
      m.on('mouseleave', 'dots', () => {
        m.getCanvas().style.cursor = '';
      });
      setReady(true);
      callbacks.current.onReady(m);
      const b = m.getBounds();
      callbacks.current.onBounds([
        b.getWest(),
        b.getSouth(),
        b.getEast(),
        b.getNorth(),
      ]);
    });
    m.on('moveend', () => {
      const b = m.getBounds();
      callbacks.current.onBounds([
        b.getWest(),
        b.getSouth(),
        b.getEast(),
        b.getNorth(),
      ]);
    });
    m.on('idle', () => {
      if (container.current) container.current.dataset.mapReady = 'true';
    });
    return () => {
      setReady(false);
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !map.current) return;
    void (map.current.getSource('stations') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: stations.map((s) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
        properties: {
          id: s.id,
          value: s.values[metric] ?? 0,
          fresh: !s.stale && Number.isFinite(s.values[metric]),
          color: s.stale ? '#a0aba6' : colorFor(s.values[metric]),
        },
      })),
    });
    map.current.setLayoutProperty(
      'heat',
      'visibility',
      heat ? 'visible' : 'none',
    );
    map.current.setFilter('dots', heat ? ['==', ['get', 'fresh'], true] : null);
    map.current.setPaintProperty(
      'dots',
      'circle-radius',
      heat
        ? ['interpolate', ['linear'], ['zoom'], 4, 1.8, 8, 3, 12, 6]
        : ['interpolate', ['linear'], ['zoom'], 4, 3, 8, 5, 12, 8],
    );
    map.current.setPaintProperty('dots', 'circle-opacity', heat ? 0.7 : 0.95);
    map.current.setPaintProperty(
      'dots',
      'circle-stroke-width',
      heat ? 0.6 : 1.2,
    );
    map.current.setFilter('selected', [
      '==',
      ['get', 'id'],
      selected?.id || '',
    ]);
  }, [stations, metric, heat, selected, ready]);
  useEffect(() => {
    if (!ready || !map.current) return;
    for (const layer of map.current.getStyle().layers || []) {
      if (
        layer.type === 'symbol' &&
        /place|country|state|water_name/.test(layer.id) &&
        layer.layout?.['text-field']
      )
        map.current.setLayoutProperty(layer.id, 'text-field', [
          'coalesce',
          ['get', `name:${lang}`],
          ['get', 'name:latin'],
          ['get', 'name'],
        ]);
    }
  }, [ready, lang]);
  return (
    <>
      <section
        ref={container}
        className="map-canvas"
        aria-label={copy[lang].map}
      />
      {failed && <output className="map-error">{copy[lang].mapError}</output>}
    </>
  );
}
