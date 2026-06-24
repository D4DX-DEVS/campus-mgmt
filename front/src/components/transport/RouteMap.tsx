import { useEffect, useRef } from 'react';
import { MapPin, ExternalLink } from 'lucide-react';
import { RouteStop } from '@/services/transportRouteService';

declare global {
  interface Window {
    google?: any;
    __gmapsLoader?: Promise<boolean>;
  }
}

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function loadGoogleMaps(): Promise<boolean> {
  if (!MAPS_KEY) return Promise.resolve(false);
  if (window.google?.maps) return Promise.resolve(true);
  if (window.__gmapsLoader) return window.__gmapsLoader;

  window.__gmapsLoader = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&libraries=marker`;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return window.__gmapsLoader;
}

interface RouteMapProps {
  stops: RouteStop[];
  height?: string;
  /** When provided, clicking the map calls back with the clicked coordinates. */
  onMapClick?: (lat: number, lng: number) => void;
}

export function RouteMap({ stops, height = '320px', onMapClick }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const polylineRef = useRef<any>(null);
  const clickHandlerRef = useRef(onMapClick);
  clickHandlerRef.current = onMapClick;

  const located = stops.filter(
    (s) => typeof s.lat === 'number' && typeof s.lng === 'number' && !(s.lat === 0 && s.lng === 0)
  );

  useEffect(() => {
    let cancelled = false;

    loadGoogleMaps().then((ok) => {
      if (!ok || cancelled || !containerRef.current) return;

      if (!mapRef.current) {
        mapRef.current = new window.google.maps.Map(containerRef.current, {
          center: located.length ? { lat: located[0].lat, lng: located[0].lng } : { lat: 20.59, lng: 78.96 },
          zoom: located.length ? 13 : 5,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });
        mapRef.current.addListener('click', (e: any) => {
          if (clickHandlerRef.current && e.latLng) {
            clickHandlerRef.current(e.latLng.lat(), e.latLng.lng());
          }
        });
      }

      // Clear previous markers/polyline
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];
      polylineRef.current?.setMap(null);

      if (located.length === 0) return;

      const bounds = new window.google.maps.LatLngBounds();
      located.forEach((stop, index) => {
        const position = { lat: stop.lat as number, lng: stop.lng as number };
        const marker = new window.google.maps.Marker({
          position,
          map: mapRef.current,
          label: { text: String(index + 1), color: '#ffffff', fontSize: '12px', fontWeight: '600' },
          title: stop.name,
        });
        const info = new window.google.maps.InfoWindow({
          content: `<div style="font-family:inherit"><strong>${stop.name}</strong>${
            stop.pickupTime ? `<br/>Pickup: ${stop.pickupTime}` : ''
          }${stop.dropTime ? `<br/>Drop: ${stop.dropTime}` : ''}</div>`,
        });
        marker.addListener('click', () => info.open({ map: mapRef.current, anchor: marker }));
        markersRef.current.push(marker);
        bounds.extend(position);
      });

      polylineRef.current = new window.google.maps.Polyline({
        path: located.map((s) => ({ lat: s.lat, lng: s.lng })),
        map: mapRef.current,
        strokeColor: '#4f54e8',
        strokeOpacity: 0.85,
        strokeWeight: 3,
      });

      if (located.length === 1) {
        mapRef.current.setCenter({ lat: located[0].lat, lng: located[0].lng });
        mapRef.current.setZoom(15);
      } else {
        mapRef.current.fitBounds(bounds, 48);
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(located)]);

  if (!MAPS_KEY) {
    return (
      <div className="rounded-lg border border-dashed bg-muted/30 p-6 text-center" style={{ minHeight: height }}>
        <MapPin className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
        <p className="text-sm font-medium">Map view is not configured</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Set VITE_GOOGLE_MAPS_API_KEY in the frontend environment to enable the interactive route map.
        </p>
        {located.length > 0 && (
          <div className="mx-auto mt-4 max-w-sm space-y-1 text-left">
            {located.map((stop, index) => (
              <a
                key={`${stop.name}-${index}`}
                href={`https://www.google.com/maps?q=${stop.lat},${stop.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-md border bg-background px-3 py-2 text-xs hover:bg-muted"
              >
                <span>
                  {index + 1}. {stop.name}
                </span>
                <ExternalLink className="h-3 w-3 text-muted-foreground" />
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <div ref={containerRef} style={{ height, width: '100%' }} />
    </div>
  );
}
