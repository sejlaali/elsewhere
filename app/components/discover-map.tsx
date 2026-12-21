"use client";

import { useEffect, useRef, useState } from "react";
import type { FeatureCollection, Point } from "geojson";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export type MapPlace = {
  slug: string;
  country: string;
  flag: string;
  latitude: number;
  longitude: number;
  averageHighC: number | null;
  averageRainMm: number;
  wetDayPercent: number;
  weatherAvailable: boolean;
  stay?: number;
  advisoryLevel?: number;
  guideUrl: string;
};

type Props = {
  places: MapPlace[];
  monthLabel: string;
  /** How many of the first places are highlighted as top picks. */
  topCount?: number;
  onOpenGuide: (url: string) => void;
};

const SOURCE_ID = "recommended-places";
// Free OpenStreetMap-based tiles from OpenFreeMap: no account or key. The style carries its own attribution.
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

function toFeatureCollection(places: MapPlace[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: places.map((place, index) => ({
      type: "Feature",
      id: index,
      geometry: { type: "Point", coordinates: [place.longitude, place.latitude] },
      properties: { slug: place.slug, rank: index + 1 },
    })),
  };
}

// Built with DOM APIs (not innerHTML) so place names are always treated as text.
function popupContent(place: MapPlace, monthLabel: string, onOpenGuide: (url: string) => void) {
  const root = document.createElement("div");
  root.className = "map-popup";
  const title = document.createElement("b");
  title.textContent = `${place.flag} ${place.country}`;
  root.append(title);

  const weather = document.createElement("p");
  weather.textContent = place.weatherAvailable
    ? [place.averageHighC != null ? `${place.averageHighC}°C highs` : null, `${place.averageRainMm} mm rain`, `${place.wetDayPercent}% wet days`].filter(Boolean).join(" · ")
    : "Weather data unavailable";
  root.append(weather);

  if (place.advisoryLevel === 3) {
    const advisory = document.createElement("p");
    advisory.className = "map-popup-advisory";
    advisory.textContent = "⚠ US advisory: Reconsider travel";
    root.append(advisory);
  }
  const stay = document.createElement("p");
  stay.textContent = place.stay != null ? `Est. stay ~$${place.stay} / night` : "Stay prices: check rates";
  root.append(stay);

  const link = document.createElement("a");
  link.href = place.guideUrl;
  link.textContent = `${monthLabel} guide ↗`;
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onOpenGuide(place.guideUrl);
  });
  root.append(link);
  return root;
}

export default function DiscoverMap({ places, monthLabel, topCount = 12, onOpenGuide }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  // Handlers registered once read the latest props through refs.
  const placesRef = useRef(places);
  const monthRef = useRef(monthLabel);
  const openRef = useRef(onOpenGuide);
  placesRef.current = places;
  monthRef.current = monthLabel;
  openRef.current = onOpenGuide;

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    import("maplibre-gl").then((maplibregl) => {
      if (cancelled || !container.current) return;
      // MapLibre 6 builds its worker URL at runtime, which the bundler can't follow, so we
      // have webpack emit the self-contained worker file and point MapLibre at it.
      maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
      map = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE_URL,
        center: [15, 25],
        // Narrow screens start further out so the whole world fits.
        zoom: container.current.clientWidth < 600 ? 0 : 1,
        minZoom: 0,
        maxZoom: 9,
        cooperativeGestures: true,
        renderWorldCopies: false,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "240px", offset: 10 });

      // If the free tile service can't be reached before the map loads, point people to the list.
      let loaded = false;
      map.on("error", () => {
        if (!loaded) setError("The map couldn’t load right now. The list view still has every result.");
      });

      map.on("load", () => {
        if (!map) return;
        loaded = true;
        map.addSource(SOURCE_ID, { type: "geojson", data: toFeatureCollection(placesRef.current) });
        map.addLayer({
          id: `${SOURCE_ID}-pins`,
          type: "circle",
          source: SOURCE_ID,
          paint: {
            "circle-color": ["case", ["<=", ["get", "rank"], topCount], "#c66b45", "#315d4b"],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["case", ["<=", ["get", "rank"], topCount], 6, 4.5], 5, ["case", ["<=", ["get", "rank"], topCount], 10, 8]],
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 2.5, 1.5],
            "circle-opacity": 0.92,
          },
        });

        let hoveredId: string | number | undefined;
        map.on("mousemove", `${SOURCE_ID}-pins`, (event) => {
          if (!map) return;
          map.getCanvas().style.cursor = "pointer";
          const id = event.features?.[0]?.id;
          if (id === undefined || id === hoveredId) return;
          if (hoveredId !== undefined) map.setFeatureState({ source: SOURCE_ID, id: hoveredId }, { hover: false });
          hoveredId = id;
          map.setFeatureState({ source: SOURCE_ID, id }, { hover: true });
        });
        map.on("mouseleave", `${SOURCE_ID}-pins`, () => {
          if (!map) return;
          map.getCanvas().style.cursor = "";
          if (hoveredId !== undefined) map.setFeatureState({ source: SOURCE_ID, id: hoveredId }, { hover: false });
          hoveredId = undefined;
        });
        map.on("click", `${SOURCE_ID}-pins`, (event) => {
          if (!map) return;
          const slug = event.features?.[0]?.properties?.slug;
          const place = placesRef.current.find((item) => item.slug === slug);
          if (!place) return;
          popup.setLngLat([place.longitude, place.latitude])
            .setDOMContent(popupContent(place, monthRef.current, openRef.current))
            .addTo(map);
        });
        setReady(true);
      });
    }).catch(() => setError("The map couldn’t load. Try the list view."));

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    (mapRef.current?.getSource(SOURCE_ID) as GeoJSONSource | undefined)?.setData(toFeatureCollection(places));
  }, [places, ready]);

  return (
    <div className="discover-map-wrap">
      <div ref={container} className="discover-map" role="region" aria-label={`Map of ${places.length} recommended countries for ${monthLabel}`} />
      <div className="discover-map-legend" aria-hidden="true"><span><i className="is-top" /> Top {topCount} picks</span><span><i /> Other matches</span></div>
      {error ? <p className="season-error" role="alert">{error}</p> : null}
    </div>
  );
}
