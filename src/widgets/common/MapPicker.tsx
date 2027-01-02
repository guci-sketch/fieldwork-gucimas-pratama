import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { MapPin } from 'lucide-react';
import { shouldSyncMapCenter, runMapInternalMove, OSM_TILE_ATTRIBUTION } from './mapPickerSync';

// Global guard against Leaflet zoom-transition race when map container unmounts mid-transition
if (typeof L !== 'undefined' && L.Map && L.Map.prototype) {
  const proto = L.Map.prototype as any;
  if (!proto.__safePanePosPatched) {
    proto.__safePanePosPatched = true;
    const origGetMapPanePos = proto._getMapPanePos;
    if (typeof origGetMapPanePos === 'function') {
      proto._getMapPanePos = function () {
        if (!this._mapPane) return new L.Point(0, 0);
        return origGetMapPanePos.call(this);
      };
    }
    const origOnZoomEnd = proto._onZoomTransitionEnd;
    if (typeof origOnZoomEnd === 'function') {
      proto._onZoomTransitionEnd = function () {
        if (!this._mapPane) return;
        return origOnZoomEnd.call(this);
      };
    }
  }
}

interface MapPickerProps {
  latitude: number;
  longitude: number;
  onChange?: (lat: number, lng: number) => void;
  readOnly?: boolean;
  className?: string;
}

export const MapPicker: React.FC<MapPickerProps> = ({
  latitude,
  longitude,
  onChange,
  readOnly = false,
  className = 'h-56 w-full rounded-xl overflow-hidden z-10',
}) => {
  const safeLat = typeof latitude === 'number' && Number.isFinite(latitude) ? latitude : -6.200000;
  const safeLng = typeof longitude === 'number' && Number.isFinite(longitude) ? longitude : 106.816666;

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const isInternalMove = useRef(false);
  // Leaflet's same-zoom pan rounds to pixels; reset preserves the exact selected center.
  const resetViewOptions: L.ZoomPanOptions & {reset:boolean} = {animate:false,reset:true};
  const currentSelection = useRef({ lat: safeLat, lng: safeLng, onChange, readOnly });
  currentSelection.current = { lat: safeLat, lng: safeLng, onChange, readOnly };

  // Inisialisasi peta Leaflet murni sekali pada saat mount
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      try {
        mapInstanceRef.current.off();
        mapInstanceRef.current.remove();
      } catch {
        // ignore
      }
      mapInstanceRef.current = null;
    }

    try {
      const map = L.map(mapContainerRef.current, {
        center: [safeLat, safeLng],
        zoom: 15,
        zoomControl: false,
        dragging: !readOnly,
        scrollWheelZoom: "center",
        doubleClickZoom: "center",
        touchZoom: "center",
        trackResize: false,
        inertia: false,
        attributionControl: true,
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
      });

      L.control.zoom({ position: 'topright' }).addTo(map);
      map.attributionControl.setPosition('bottomleft');

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: OSM_TILE_ATTRIBUTION,
      }).addTo(map);

      map.on('moveend', () => {
        if (!isInternalMove.current) {
          const center = map.getCenter();
          const selected = currentSelection.current;
          if (!selected.readOnly && shouldSyncMapCenter(map.distance(center, [selected.lat, selected.lng]))) {
            selected.onChange?.(center.lat, center.lng);
          }
        }
      });

      mapInstanceRef.current = map;

      // Invalidate size to ensure proper tile layout in modals
      const resize = () => {
        try {
          runMapInternalMove(isInternalMove,()=>{
            map.invalidateSize({ animate: false, pan: false });
            const {lat,lng}=currentSelection.current;
            map.setView([lat,lng],map.getZoom(),resetViewOptions);
          });
        } catch {}
      };
      const t = setTimeout(resize,150);
      const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);
      observer?.observe(mapContainerRef.current);

      return () => {
        clearTimeout(t);
        observer?.disconnect();
        if (mapInstanceRef.current) {
          try {
            mapInstanceRef.current.off();
            mapInstanceRef.current.remove();
          } catch {}
          mapInstanceRef.current = null;
        }
      };
    } catch (e) {
      console.error('Failed to initialize Leaflet MapPicker:', e);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sinkronisasi view peta saat koordinat berubah dari luar (mis. pilihan alamat autocomplete)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    try {
      const current = map.getCenter();
      const distance = map.distance(current, [safeLat, safeLng]);
      if (shouldSyncMapCenter(distance)) {
        runMapInternalMove(isInternalMove,()=>map.setView([safeLat, safeLng], map.getZoom(), resetViewOptions));
      }
    } catch {}
  }, [safeLat, safeLng]);

  useEffect(()=>{
    const map=mapInstanceRef.current;
    if(map){if(readOnly)map.dragging.disable();else map.dragging.enable();}
  },[readOnly]);

  return (
    <div className={`relative ${className} bg-slate-100`}>
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* The tip, not the icon center, sits on the selected map coordinate. */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full pointer-events-none z-[400]" aria-hidden="true">
        <MapPin size={30} className="text-rose-600 drop-shadow-md" fill="white" />
      </div>

    </div>
  );
};
