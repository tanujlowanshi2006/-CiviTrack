"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, LocateFixed, LoaderCircle, MapPin, Navigation, Search } from "lucide-react";
import { BHOPAL_BOUNDS, isInBhopal, POPULAR_LOCALITIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const LocationPickerInner = dynamic(() => import("./location-picker-inner"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#FFF1F3] text-sm font-medium text-[#765B62]">
      <span className="inline-flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin text-[#B4233C]" /> Loading Bhopal street map…
      </span>
    </div>
  ),
});

interface NominatimHit {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    quarter?: string;
    city_district?: string;
    road?: string;
  };
}

export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
  ward: string;
}

export function LocationPicker({
  value,
  onChange,
  error,
}: {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
  error?: string;
}) {
  const [flyKey, setFlyKey] = useState(0);
  const [locating, setLocating] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<NominatimHit[]>([]);
  const [resolvingAddr, setResolvingAddr] = useState(false);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRef = useRef(value);

  useEffect(() => {
    latestRef.current = value;
  }, [value]);

  const reverseLookup = useCallback(
    (lat: number, lng: number) => {
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      reverseTimer.current = setTimeout(async () => {
        try {
          setResolvingAddr(true);
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
          const res = await fetch(url, { headers: { "Accept-Language": "en-IN,en" } });
          if (!res.ok) return;
          const data = (await res.json()) as NominatimHit;
          if (!data?.display_name) return;
          const ward =
            data.address?.suburb ||
            data.address?.neighbourhood ||
            data.address?.quarter ||
            data.address?.city_district ||
            latestRef.current.ward;
          const shortAddr = data.display_name.split(",").slice(0, 4).join(",").trim();
          onChange({
            lat,
            lng,
            address: shortAddr || latestRef.current.address,
            ward: ward || latestRef.current.ward,
          });
        } catch {
          // Offline or rate-limited; user can still edit address manually
        } finally {
          setResolvingAddr(false);
        }
      }, 450);
    },
    [onChange],
  );

  useEffect(() => {
    return () => {
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
    };
  }, []);

  const handleMapPick = useCallback(
    (lat: number, lng: number) => {
      setGeoMsg(null);
      onChange({ ...latestRef.current, lat, lng });
      reverseLookup(lat, lng);
    },
    [onChange, reverseLookup],
  );

  const jumpTo = (lat: number, lng: number, ward?: string, address?: string) => {
    setGeoMsg(null);
    setResults([]);
    onChange({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      ward: ward ?? latestRef.current.ward,
      address: address ?? (ward ? `${ward}, Bhopal` : latestRef.current.address),
    });
    setFlyKey((k) => k + 1);
    if (!address) reverseLookup(lat, lng);
  };

  const handleUseMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoMsg("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    setGeoMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (!isInBhopal(lat, lng)) {
          setGeoMsg("Your GPS location appears outside Bhopal. Pick a spot on the Bhopal map instead.");
          return;
        }
        jumpTo(lat, lng);
      },
      () => {
        setLocating(false);
        setGeoMsg("Could not read GPS location. Check browser permission or tap directly on the map.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const runSearch = async () => {
    const q = searchQ.trim();
    if (q.length < 2) return;
    setSearching(true);
    setGeoMsg(null);
    try {
      const viewbox = `${BHOPAL_BOUNDS.west},${BHOPAL_BOUNDS.north},${BHOPAL_BOUNDS.east},${BHOPAL_BOUNDS.south}`;
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        `${q}, Bhopal`,
      )}&viewbox=${viewbox}&bounded=1&addressdetails=1&limit=5`;
      const res = await fetch(url, { headers: { "Accept-Language": "en-IN,en" } });
      if (res.ok) {
        const list = (await res.json()) as NominatimHit[];
        setResults(list);
        if (list.length === 0) setGeoMsg("No matching place found inside Bhopal. Try another landmark.");
      }
    } catch {
      setGeoMsg("Place search is temporarily unavailable. Use the locality chips or click on the map.");
    } finally {
      setSearching(false);
    }
  };

  const outsideBhopal = !isInBhopal(value.lat, value.lng);

  return (
    <div className="space-y-3">
      {/* Search + GPS toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#765B62]" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch();
              }
            }}
            placeholder="Search landmark or street in Bhopal (e.g. Jyoti Talkies, VIP Road)…"
            className="h-11 w-full rounded-xl bg-white/90 pr-20 pl-10 text-sm text-[#30151B] shadow-sm ring-1 ring-inset ring-[rgba(180,35,60,0.16)] placeholder:text-[#765B62] focus:ring-2 focus:ring-[#B4233C] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void runSearch()}
            disabled={searching}
            className="absolute top-1.5 right-1.5 h-8 rounded-lg bg-gradient-to-r from-[#B4233C] to-[#E85D75] px-3 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {searching ? "…" : "Find"}
          </button>

          {results.length > 0 && (
            <ul className="absolute z-[500] mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl bg-[#FFF1F3] p-1.5 shadow-2xl ring-1 ring-[rgba(180,35,60,0.16)]">
              {results.map((hit) => {
                const ward =
                  hit.address?.suburb || hit.address?.neighbourhood || hit.address?.quarter || hit.address?.city_district || "";
                const label = hit.display_name.split(",").slice(0, 4).join(", ");
                return (
                  <li key={hit.place_id}>
                    <button
                      type="button"
                      onClick={() => jumpTo(Number(hit.lat), Number(hit.lon), ward, label)}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-[#30151B] transition hover:bg-[rgba(220,38,60,0.07)]"
                    >
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#B4233C]" />
                      <span className="line-clamp-2">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white/75 px-4 text-sm font-semibold text-[#30151B] shadow-sm ring-1 ring-inset ring-[rgba(180,35,60,0.16)] transition hover:bg-[#FFF1F3] disabled:opacity-60"
        >
          {locating ? <LoaderCircle className="size-4 animate-spin text-[#B4233C]" /> : <LocateFixed className="size-4 text-[#B4233C]" />}
          Use GPS
        </button>
      </div>

      {/* Quick Bhopal locality chips */}
      <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="mr-1 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#765B62]">
          <Navigation className="size-3" /> Quick jump:
        </span>
        {POPULAR_LOCALITIES.map((loc) => {
          const active = value.ward?.toLowerCase() === loc.name.toLowerCase();
          return (
            <button
              key={loc.name}
              type="button"
              onClick={() => jumpTo(loc.lat, loc.lng, loc.name, `${loc.name}, Bhopal`)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition",
                active
                  ? "bg-gradient-to-r from-[#B4233C] to-[#E85D75] text-white shadow-sm"
                  : "bg-white/75 text-[#765B62] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] hover:text-[#30151B]",
              )}
            >
              {loc.name}
            </button>
          );
        })}
      </div>

      {/* Map canvas */}
      <div className="relative h-80 overflow-hidden rounded-2xl ring-1 ring-[rgba(180,35,60,0.16)] sm:h-96">
        <LocationPickerInner lat={value.lat} lng={value.lng} flyKey={flyKey} onChange={handleMapPick} />

        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-2 rounded-xl bg-white/92 px-3 py-1.5 text-xs text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)] shadow-md backdrop-blur">
          <span className="inline-block size-2 rounded-full bg-saffron-400" />
          <span className="font-mono">
            {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          </span>
          <span className="hidden text-[#765B62] sm:inline">· Click map or drag pin</span>
          {resolvingAddr && <LoaderCircle className="size-3.5 animate-spin text-[#B4233C]" />}
        </div>
      </div>

      {(outsideBhopal || error || geoMsg) && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ring-1 ring-inset",
            outsideBhopal || error
              ? "bg-rose-50 text-rose-700 ring-rose-200"
              : "bg-saffron-50 text-saffron-800 ring-saffron-200",
          )}
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            {error ||
              (outsideBhopal
                ? "Pin is outside Bhopal municipal limits. Move the pin back into Bhopal before submitting."
                : geoMsg)}
          </span>
        </div>
      )}
    </div>
  );
}
