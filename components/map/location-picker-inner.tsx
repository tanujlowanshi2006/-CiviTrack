"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { BHOPAL_CENTER, DEFAULT_ZOOM } from "@/lib/constants";

function createPickerIcon() {
  return L.divIcon({
    className: "civi-pin",
    iconSize: [44, 54],
    iconAnchor: [22, 50],
    html: `
      <div style="position:relative;width:44px;height:54px;display:flex;align-items:flex-start;justify-content:center;">
        <span style="position:absolute;bottom:2px;width:18px;height:7px;border-radius:9999px;background:rgba(10,20,40,0.28);filter:blur(2px);"></span>
        <svg viewBox="0 0 44 52" width="44" height="52" style="filter:drop-shadow(0 8px 16px rgba(12,25,51,0.42));">
          <defs>
            <linearGradient id="pickerGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#7F1D2D"/>
              <stop offset="60%" stop-color="#B4233C"/>
              <stop offset="100%" stop-color="#E85D75"/>
            </linearGradient>
          </defs>
          <path d="M22 2C11.5 2 3 10.3 3 20.6c0 13.1 15.8 26.8 17.8 28.5a1.9 1.9 0 0 0 2.4 0C25.2 47.4 41 33.7 41 20.6 41 10.3 32.5 2 22 2Z" fill="url(#pickerGrad)" stroke="#ffffff" stroke-width="2.5"/>
          <circle cx="22" cy="20" r="7" fill="#FFFFFF"/>
          <circle cx="22" cy="20" r="3.2" fill="#B4233C"/>
        </svg>
      </div>
    `,
  });
}

export interface LocationPickerInnerProps {
  lat: number;
  lng: number;
  flyKey: number;
  onChange: (lat: number, lng: number) => void;
}

export default function LocationPickerInner({ lat, lng, flyKey, onChange }: LocationPickerInnerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const prevFlyRef = useRef(flyKey);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    if ("_leaflet_id" in el) {
      delete (el as HTMLDivElement & { _leaflet_id?: number })._leaflet_id;
    }

    const startLat = lat || BHOPAL_CENTER[0];
    const startLng = lng || BHOPAL_CENTER[1];

    const map = L.map(el, {
      center: [startLat, startLng],
      zoom: DEFAULT_ZOOM + 1,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createPickerIcon(),
    }).addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      onChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      onChangeRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    markerRef.current?.setLatLng([lat, lng]);
  }, [lat, lng]);

  useEffect(() => {
    if (flyKey !== prevFlyRef.current) {
      prevFlyRef.current = flyKey;
      const map = mapRef.current;
      if (map) {
        map.flyTo([lat, lng], Math.max(map.getZoom(), 15), { duration: 0.75 });
      }
    }
  }, [flyKey, lat, lng]);

  return <div ref={hostRef} className="z-0 h-full w-full" />;
}
