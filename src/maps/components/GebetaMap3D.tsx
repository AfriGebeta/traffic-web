import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { GebetaMaps, Marker, Popup } from "@gebeta/js";
import type { MapMouseEvent } from "@gebeta/js";
import { LandmarksLayer } from "@gebeta/js/landmarks";
import "@gebeta/js/style.css";

const STANDARD_STYLE = "https://tiles.gebeta.app/styles/standard/style.json";
const MODELS_URL = "https://tiles.gebeta.app/static/models/models.json";
const PITCH_3D = 60;
const ZOOM_3D = 15.5;

const THEMES_3D = {
  "3d-modern": "modern",
  "3d-light": "light",
  "3d-dark": "dark",
} as const;

const options3D = (theme: (typeof THEMES_3D)[keyof typeof THEMES_3D]) => ({
  theme,
  adaptiveResolution: false,
  laneLines: false,
  laneArrows: false,
  bridges: { laneLines: false },
});

export interface GebetaMap3DRef {
  getMapInstance: () => ReturnType<GebetaMaps["getMap"]>;
  setMapStyle: (style: string) => void;
  addImageMarker: (
    lngLat: [number, number],
    imageUrl: string,
    size?: [number, number],
    onClick?: () => void,
    zIndex?: number,
    popupHtml?: string,
  ) => void;
  clearMarkers: () => void;
  addPath: (
    path: [number, number][],
    options?: { color?: string; width?: number },
  ) => void;
  clearPaths: () => void;
  clearRoute: () => void;
}

interface GebetaMap3DProps {
  apiKey: string;
  center: [number, number];
  zoom: number;
  onMapClick?: (lngLat: [number, number], event: MapMouseEvent) => void;
}

export const GebetaMap3D = forwardRef<GebetaMap3DRef, GebetaMap3DProps>(
  function GebetaMap3D({ apiKey, center, zoom, onMapClick }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const sdkRef = useRef<GebetaMaps | null>(null);
    const landmarksRef = useRef<LandmarksLayer | null>(null);
    const is3DRef = useRef(false);
    const markersRef = useRef<Marker[]>([]);
    const pathIdsRef = useRef<string[]>([]);
    const onMapClickRef = useRef(onMapClick);
    const initialViewRef = useRef({ center, zoom });

    useEffect(() => {
      onMapClickRef.current = onMapClick;
    }, [onMapClick]);

    useEffect(() => {
      if (!containerRef.current) return;
      const sdk = new GebetaMaps({ apiKey });
      const map = sdk.init({
        container: containerRef.current,
        ...initialViewRef.current,
        maxPitch: 70,
        navigationControl: true,
      });
      map.on("click", (event) =>
        onMapClickRef.current?.([event.lngLat.lng, event.lngLat.lat], event),
      );
      sdkRef.current = sdk;

      return () => {
        landmarksRef.current?.destroy();
        landmarksRef.current = null;
        is3DRef.current = false;
        markersRef.current = [];
        pathIdsRef.current = [];
        sdkRef.current = null;
        map.remove();
      };
    }, [apiKey]);

    useImperativeHandle(ref, () => {
      const getMap = () => sdkRef.current?.getMap() ?? null;

      return {
        getMapInstance: getMap,

        setMapStyle(style) {
          const sdk = sdkRef.current;
          const map = getMap();
          if (!sdk || !map) return;

          if (style in THEMES_3D) {
            const theme = THEMES_3D[style as keyof typeof THEMES_3D];
            sdk.setBuildings3D(options3D(theme));
            // Models draw under the labels, so a landmark never cuts a place's name in half.
            landmarksRef.current ??= new LandmarksLayer(map, {
              modelsUrl: MODELS_URL,
              hotspots: true,
              occludeLabels: false,
            });
            if (!is3DRef.current) {
              map.easeTo({
                pitch: PITCH_3D,
                zoom: Math.max(map.getZoom(), ZOOM_3D),
              });
            }
            is3DRef.current = true;
            return;
          }

          if (is3DRef.current) {
            landmarksRef.current?.destroy();
            landmarksRef.current = null;
            sdk.setBuildings3D(false);
            map.easeTo({ pitch: 0, bearing: 0 });
            is3DRef.current = false;
          }
          map.setStyle(style === "default" ? STANDARD_STYLE : style, {
            diff: false,
          });
        },

        addImageMarker(
          lngLat,
          imageUrl,
          size = [32, 32],
          onClick,
          zIndex = 10,
          popupHtml,
        ) {
          const map = getMap();
          if (!map) return;
          const element = document.createElement("div");
          Object.assign(element.style, {
            background: `url('${imageUrl}') no-repeat`,
            backgroundSize: "contain",
            width: `${size[0]}px`,
            height: `${size[1]}px`,
            cursor: "pointer",
            zIndex: String(zIndex),
          });
          const marker = new Marker({ element }).setLngLat(lngLat).addTo(map);
          if (popupHtml) {
            marker.setPopup(new Popup({ offset: 18 }).setHTML(popupHtml));
          }
          if (onClick) {
            element.addEventListener("click", (event) => {
              event.stopPropagation();
              onClick();
            });
          }
          markersRef.current.push(marker);
        },

        clearMarkers() {
          markersRef.current.forEach((marker) => marker.remove());
          markersRef.current = [];
        },

        addPath(path, { color = "#007cbf", width = 4 } = {}) {
          const map = getMap();
          if (!map) return;
          const id = `path-${crypto.randomUUID()}`;
          map.addSource(id, {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: path },
            },
          });
          map.addLayer({
            id,
            type: "line",
            source: id,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": color,
              "line-width": width,
              "line-opacity": 0.8,
            },
          });
          pathIdsRef.current.push(id);
        },

        clearPaths() {
          const map = getMap();
          pathIdsRef.current.forEach((id) => {
            if (map?.getLayer(id)) map.removeLayer(id);
            if (map?.getSource(id)) map.removeSource(id);
          });
          pathIdsRef.current = [];
        },

        clearRoute: () => sdkRef.current?.clearRoute(),
      };
    }, []);

    return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
  },
);
