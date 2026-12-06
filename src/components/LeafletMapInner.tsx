'use client';

import React, { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Incident } from '@/lib/schema';
import { PRIORITY_META } from '@/lib/constants';

function FitVerifiedBounds({ incidents }: { incidents: Incident[] }) {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 60);
    const pts = incidents
      .filter((i) => i.location.lat !== null && i.location.lng !== null)
      .map((i) => [i.location.lat!, i.location.lng!] as [number, number]);
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 11 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 11);
    }
    return () => clearTimeout(timer);
  }, [incidents, map]);
  return null;
}

export default function LeafletMapInner({
  incidents,
  onFocusIncident,
}: {
  incidents: Incident[];
  onFocusIncident: (id: string) => void;
}) {
  return (
    <MapContainer
      center={[22.12, 88.12]}
      zoom={9}
      scrollWheelZoom
      className="h-[320px] w-full rounded-lg border border-slate-800 sm:h-[360px]"
      aria-label="Verified incident locations map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitVerifiedBounds incidents={incidents} />
      {incidents.map((inc) => {
        if (inc.location.lat === null || inc.location.lng === null) return null;
        const meta = PRIORITY_META[inc.priority];
        return (
          <CircleMarker
            key={inc.id}
            center={[inc.location.lat, inc.location.lng]}
            radius={inc.priority === 'Critical' ? 12 : inc.priority === 'High' ? 10 : 8}
            pathOptions={{
              color: '#f8fafc',
              weight: 1.5,
              fillColor: meta.hex,
              fillOpacity: 0.88,
            }}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-bold" style={{ color: meta.hex }}>
                  {inc.priority} · score {inc.score}
                </p>
                <p className="font-semibold text-slate-100">{inc.title}</p>
                <p className="text-slate-300">
                  People: {inc.peopleCount ?? 'Unknown'} · Reports: {inc.reportCount}
                </p>
                <p className="line-clamp-3 text-slate-400">{inc.reason}</p>
                <button
                  type="button"
                  onClick={() => onFocusIncident(inc.id)}
                  className="mt-1 rounded bg-sky-500 px-2 py-1 text-[11px] font-bold text-slate-950"
                >
                  Focus in action queue →
                </button>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
