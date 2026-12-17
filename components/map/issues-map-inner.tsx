"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { BHOPAL_CENTER, DEFAULT_ZOOM, STATUS_META } from "@/lib/constants";
import type { IssueWithRelations } from "@/lib/types";
import { ticketId } from "@/lib/utils";

function pinForStatus(hex: string, selected: boolean) {
  const size = selected ? 38 : 30;
  return L.divIcon({
    className: "civi-pin",
    iconSize: [size, size + 8],
    iconAnchor: [size / 2, size + 4],
    popupAnchor: [0, -size],
    html: `
      <svg viewBox="0 0 36 44" width="${size}" height="${size + 8}" style="filter:drop-shadow(0 5px 10px rgba(10,20,40,0.32));">
        <path d="M18 2C9.7 2 3 8.6 3 16.8c0 10.6 12.6 21.8 14.1 23.1a1.4 1.4 0 0 0 1.8 0C20.4 38.6 33 27.4 33 16.8 33 8.6 26.3 2 18 2Z" fill="${hex}" stroke="#ffffff" stroke-width="${selected ? 3 : 2.2}"/>
        <circle cx="18" cy="16.5" r="5.2" fill="#ffffff"/>
      </svg>
    `,
  });
}

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Direct imperative Leaflet wrapper that cleanly initializes and disposes its map instance.
 * Avoids react-leaflet v5 MapContainer double-init ("Map container is being reused by another instance")
 * under React 19 + Next.js 16 Partial Prefetching route transitions.
 */
export default function IssuesMapInner({
  issues,
  selectedId,
  onSelect,
  center,
  zoom,
  interactive = true,
}: {
  issues: IssueWithRelations[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  center?: [number, number];
  zoom?: number;
  interactive?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Initialize and cleanly destroy Leaflet map instance
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    // Clear any stale _leaflet_id left by fast React 19 concurrent remounts
    if ("_leaflet_id" in el) {
      delete (el as HTMLDivElement & { _leaflet_id?: number })._leaflet_id;
    }

    const map = L.map(el, {
      center: center ?? BHOPAL_CENTER,
      zoom: zoom ?? DEFAULT_ZOOM,
      scrollWheelZoom: interactive,
      dragging: interactive,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    return () => {
      group.clearLayers();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync markers whenever issues or selectedId changes
  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const issue of issues) {
      const meta = STATUS_META[issue.status];
      const isSel = issue.id === selectedId;
      const marker = L.marker([issue.lat, issue.lng], {
        icon: pinForStatus(meta.hex, isSel),
      });

      const popupHtml = `
        <div style="min-width:205px;font-family:inherit;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <span style="font-family:monospace;font-size:11px;font-weight:700;color:#B4233C;">${escapeHtml(ticketId(issue.id))}</span>
            <span style="border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:700;color:#fff;background:${meta.hex};">${escapeHtml(meta.label)}</span>
          </div>
          <div style="font-size:13.5px;font-weight:700;color:#30151B;line-height:1.3;margin-bottom:3px;">${escapeHtml(issue.title)}</div>
          <div style="font-size:11.5px;color:#765B62;margin-bottom:6px;">${escapeHtml(issue.address || issue.ward || "Bhopal")}</div>
          <a href="/issues/${encodeURIComponent(issue.id)}" style="font-size:12px;font-weight:700;color:#B4233C;text-decoration:none;">Open complaint &rarr;</a>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        onSelectRef.current?.(issue.id);
      });
      marker.addTo(group);
    }
  }, [issues, selectedId]);

  // Smoothly fly to selected issue
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const found = issues.find((i) => i.id === selectedId);
    if (found) {
      map.flyTo([found.lat, found.lng], Math.max(map.getZoom(), 14), { duration: 0.6 });
    }
  }, [selectedId, issues]);

  return <div ref={hostRef} className="z-0 h-full w-full" />;
}
