"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { BHOPAL_CENTER, DEFAULT_ZOOM, STATUS_META, WARD_PRIORITY_META } from "@/lib/constants";
import type { IssueWithRelations, WardSummaryRow } from "@/lib/types";
import { ticketId } from "@/lib/utils";

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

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

function hotspotIcon(ward: WardSummaryRow, selected: boolean) {
  const meta = WARD_PRIORITY_META[ward.priority];
  const base = Math.min(54, Math.max(34, 30 + Math.round(Math.sqrt(ward.total) * 5)));
  const size = selected ? base + 8 : base;
  const labelText = ward.pending > 0 ? String(ward.pending) : String(ward.total);

  return L.divIcon({
    className: "civi-ward-hotspot",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:9999px;
        background:${meta.hex};
        color:#ffffff;
        display:flex;
        align-items:center;
        justify-content:center;
        font-weight:800;
        font-size:${size >= 44 ? 14 : 12}px;
        border:${selected ? "3.5px solid #B4233C" : "2.5px solid #ffffff"};
        box-shadow:0 0 ${selected ? "22px" : "14px"} ${meta.hex}88, 0 6px 18px rgba(3,7,18,0.65);
        transition:transform 0.2s ease;
      ">${escapeHtml(labelText)}</div>
    `,
  });
}

export interface WardMapInnerProps {
  mode: "hotspots" | "pins";
  wards: WardSummaryRow[];
  issues: IssueWithRelations[];
  selectedWardKey: string | null;
  selectedIssueId: string | null;
  onSelectWard: (wardKey: string) => void;
  onSelectIssue: (issueId: string) => void;
}

export default function WardMapInner({
  mode,
  wards,
  issues,
  selectedWardKey,
  selectedIssueId,
  onSelectWard,
  onSelectIssue,
}: WardMapInnerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectWardRef = useRef(onSelectWard);
  const onSelectIssueRef = useRef(onSelectIssue);

  useEffect(() => {
    onSelectWardRef.current = onSelectWard;
    onSelectIssueRef.current = onSelectIssue;
  }, [onSelectWard, onSelectIssue]);

  // Initialize Leaflet map imperatively (React 19 safe)
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    if ("_leaflet_id" in el) {
      delete (el as HTMLDivElement & { _leaflet_id?: number })._leaflet_id;
    }

    const map = L.map(el, {
      center: BHOPAL_CENTER,
      zoom: DEFAULT_ZOOM,
      scrollWheelZoom: true,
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
  }, []);

  // Render active layer (Ward Hotspots or Complaint Pins)
  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    if (mode === "hotspots") {
      for (const ward of wards) {
        const meta = WARD_PRIORITY_META[ward.priority];
        const isSel = ward.wardKey === selectedWardKey;

        // Soft radius halo scaled by complaint count
        const haloRadius = Math.min(1100, 260 + ward.total * 70);
        L.circle([ward.centerLat, ward.centerLng], {
          radius: haloRadius,
          color: meta.hex,
          weight: isSel ? 2.5 : 1.2,
          fillColor: meta.hex,
          fillOpacity: isSel ? 0.24 : 0.14,
        }).addTo(group);

        const marker = L.marker([ward.centerLat, ward.centerLng], {
          icon: hotspotIcon(ward, isSel),
        });

        const popupHtml = `
          <div style="min-width:215px;font-family:inherit;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <strong style="font-size:13.5px;color:#30151B;">${escapeHtml(ward.wardName)}</strong>
              <span style="border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:700;color:#fff;background:${meta.hex};">${escapeHtml(meta.label)}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;font-size:11.5px;color:#765B62;margin-bottom:6px;">
              <div>Total: <strong style="color:#30151B;">${ward.total}</strong></div>
              <div>Pending: <strong style="color:${meta.hex};">${ward.pending}</strong></div>
              <div>In Progress: <strong style="color:#30151B;">${ward.inProgress}</strong></div>
              <div>Resolved: <strong style="color:#059669;">${ward.resolved}</strong></div>
            </div>
            <div style="font-size:11px;color:#765B62;">Resolution rate: <strong style="color:#B4233C;">${ward.resolutionRate}%</strong></div>
          </div>
        `;

        marker.bindPopup(popupHtml);
        marker.on("click", () => {
          onSelectWardRef.current(ward.wardKey);
        });
        marker.addTo(group);
      }
      return;
    }

    // Complaint Pins mode
    for (const issue of issues) {
      const meta = STATUS_META[issue.status];
      const isSel = issue.id === selectedIssueId;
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
          <div style="font-size:11.5px;color:#765B62;margin-bottom:6px;">${escapeHtml(issue.ward || issue.address || "Bhopal")}</div>
          <a href="/issues/${encodeURIComponent(issue.id)}" style="font-size:12px;font-weight:700;color:#B4233C;text-decoration:none;">Open complaint &rarr;</a>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        onSelectIssueRef.current(issue.id);
      });
      marker.addTo(group);
    }
  }, [mode, wards, issues, selectedWardKey, selectedIssueId]);

  // Smoothly fly to selected ward
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedWardKey) {
      map.flyTo(BHOPAL_CENTER, DEFAULT_ZOOM, { duration: 0.6 });
      return;
    }
    const found = wards.find((w) => w.wardKey === selectedWardKey);
    if (found) {
      map.flyTo([found.centerLat, found.centerLng], Math.max(map.getZoom(), 14), { duration: 0.65 });
    }
  }, [selectedWardKey, wards]);

  return <div ref={hostRef} className="z-0 h-full w-full" />;
}
