// frontend/src/components/customer/DeliveryTrackingMap.jsx

import { useEffect, useRef, useState, useMemo } from 'react';

const BIKE_SVG = `<svg width="34" height="34" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
  <circle cx="24" cy="24" r="22" fill="#16a34a" stroke="#fff" stroke-width="3"/>
  <g transform="translate(24,24)">
    <g transform="translate(-12,-10)">
      <path d="M12 2 L16 2 L17 6 L15 7 L13 6 Z" fill="#fff"/>
      <circle cx="6"  cy="18" r="3.2" fill="none" stroke="#fff" stroke-width="2"/>
      <circle cx="18" cy="18" r="3.2" fill="none" stroke="#fff" stroke-width="2"/>
      <path d="M6 18 L10 9 L15 7 M10 9 L18 18 M10 9 L13 6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>
</svg>`;

function bearing(from, to) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const dLng  = toRad(to.lng - from.lng);
  const y     = Math.sin(dLng) * Math.cos(toRad(to.lat));
  const x     = Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -                 
                Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

let leafletLoadPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;
  leafletLoadPromise = new Promise((resolve) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const link = document.createElement('link');
      link.rel  = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.setAttribute('data-leaflet', 'true');
      document.head.appendChild(link);
    }
    let script = document.querySelector('script[data-leaflet]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.setAttribute('data-leaflet', 'true');
      script.onload = () => resolve(window.L);
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', () => resolve(window.L), { once: true });
    }
  });
  return leafletLoadPromise;
}

export default function DeliveryTrackingMap({
  routeCoords = [], driverPos, restaurantPos, customerPos, progress = 0,
}) {
  const mapElRef    = useRef(null);
  const mapRef      = useRef(null);
  const layersRef   = useRef({});
  const prevPosRef  = useRef(null);
  const headingRef  = useRef(0);
  const fitDoneRef  = useRef(false); 
  const [mapReady, setMapReady] = useState(false);

  // 🚀 OPTIMIZATION: Memoize stringified coordinates to prevent array-reference render loops
  const routeCoordsSerialized = useMemo(() => {
    return JSON.stringify(routeCoords);
  }, [routeCoords]);

  // ── Init map once ────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !L || !mapElRef.current || mapRef.current) return;
      const center = driverPos || restaurantPos || customerPos || { lat: 20.5937, lng: 78.9629 };
      try {
        const map = L.map(mapElRef.current, {
          center: [center.lat, center.lng],
          zoom: 14,
          zoomControl: true,
          attributionControl: true,
        });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);
        mapRef.current = map;
        layersRef.current = {};
        
        setTimeout(() => {
          if (mapRef.current) mapRef.current.invalidateSize();
        }, 200);
        setMapReady(true);
      } catch (e) {
        console.error('Leaflet init failed:', e);
      }
    });
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layersRef.current = {};
      }
      fitDoneRef.current = false;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Draw / update pins + route, fit bounds ONCE ────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    const L   = window.L;
    if (!map || !L || !mapReady) return;

    // Safely extract coordinates back from the primitive string check
    const activeRouteCoords = JSON.parse(routeCoordsSerialized || '[]');

    try {
      if (restaurantPos) {
        if (!layersRef.current.restaurant) {
          const icon = L.divIcon({
            html: `<div style="
              background:#f97316;color:#fff;width:34px;height:34px;
              border-radius:50% 50% 50% 0;transform:rotate(-45deg);
              border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);
              display:flex;align-items:center;justify-content:center;">
              <span style="transform:rotate(45deg);font-size:15px;">🍽</span>
            </div>`,
            iconSize: [34, 34], iconAnchor: [17, 34], className: '',
          });
          layersRef.current.restaurant = L.marker(
            [restaurantPos.lat, restaurantPos.lng], { icon, interactive: false }
          ).addTo(map).bindPopup('Restaurant');
        } else {
          layersRef.current.restaurant.setLatLng([restaurantPos.lat, restaurantPos.lng]);
        }
      }

      if (customerPos) {
        if (!layersRef.current.customer) {
          const icon = L.divIcon({
            html: `<div style="
              background:#2563eb;color:#fff;width:34px;height:34px;
              border-radius:50% 50% 50% 0;transform:rotate(-45deg);
              border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);
              display:flex;align-items:center;justify-content:center;">
              <span style="transform:rotate(45deg);font-size:15px;">🏠</span>
            </div>`,
            iconSize: [34, 34], iconAnchor: [17, 34], className: '',
          });
          layersRef.current.customer = L.marker(
            [customerPos.lat, customerPos.lng], { icon, interactive: false }
          ).addTo(map).bindPopup('Delivery location');
        } else {
          layersRef.current.customer.setLatLng([customerPos.lat, customerPos.lng]);
        }
      }

      if (activeRouteCoords?.length > 1 && !layersRef.current.fullRoute) {
        const latlngs = activeRouteCoords.map(([lng, lat]) => [lat, lng]);
        layersRef.current.fullRoute = L.polyline(latlngs, {
          color: '#d1d5db', weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round',
        }).addTo(map);
      }

      if (!fitDoneRef.current) {
        if (activeRouteCoords?.length > 1) {
          const latlngs = activeRouteCoords.map(([lng, lat]) => [lat, lng]);
          const bounds  = L.latLngBounds(latlngs);
          if (restaurantPos) bounds.extend([restaurantPos.lat, restaurantPos.lng]);
          if (customerPos)   bounds.extend([customerPos.lat,   customerPos.lng]);
          map.fitBounds(bounds, { padding: [40, 40] });
          fitDoneRef.current = true;
        } else if (restaurantPos && customerPos) {
          map.fitBounds(
            L.latLngBounds([[restaurantPos.lat, restaurantPos.lng], [customerPos.lat, customerPos.lng]]),
            { padding: [50, 50] }
          );
          fitDoneRef.current = true;
        } else if (restaurantPos || customerPos) {
          const p = restaurantPos || customerPos;
          map.setView([p.lat, p.lng], 15);
          fitDoneRef.current = true;
        }
      }
    } catch (e) {
      console.error('Map draw error:', e);
    }
  }, [mapReady, routeCoordsSerialized, restaurantPos?.lat, restaurantPos?.lng, customerPos?.lat, customerPos?.lng]);

  // ── Travelled portion of route (green) ────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    const L   = window.L;
    if (!map || !L || !mapReady || !routeCoordsSerialized) return;

    try {
      const activeRouteCoords = JSON.parse(routeCoordsSerialized);
      if (!activeRouteCoords.length) return;

      const end = Math.floor((progress / 100) * activeRouteCoords.length);
      if (end <= 0) {
        if (layersRef.current.travelledRoute) {
          map.removeLayer(layersRef.current.travelledRoute);
          layersRef.current.travelledRoute = null;
        }
        return;
      }
      const latlngs = activeRouteCoords.slice(0, end + 1).map(([lng, lat]) => [lat, lng]);
      if (layersRef.current.travelledRoute) {
        layersRef.current.travelledRoute.setLatLngs(latlngs);
      } else {
        layersRef.current.travelledRoute = L.polyline(latlngs, {
          color: '#16a34a', weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round',
        }).addTo(map);
      }
    } catch (e) {
      console.error('Travelled route draw error:', e);
    }
  }, [mapReady, routeCoordsSerialized, progress]);

  // ── Driver marker — custom bike icon, rotates toward direction of travel ──
  useEffect(() => {
    const map = mapRef.current;
    const L   = window.L;
    if (!map || !L || !mapReady || !driverPos?.lat || !driverPos?.lng) return;
    try {
      if (prevPosRef.current) {
        const dist = Math.abs(driverPos.lat - prevPosRef.current.lat) +                     
                     Math.abs(driverPos.lng - prevPosRef.current.lng);
        if (dist > 1e-7) {
          headingRef.current = bearing(prevPosRef.current, driverPos);
        }
      }
      prevPosRef.current = driverPos;
      const heading = headingRef.current;
      if (!layersRef.current.driver) {
        const icon = L.divIcon({
          html: `<div style="transform:rotate(${heading}deg);transition:transform 0.4s linear;                              
                              width:34px;height:34px;">${BIKE_SVG}</div>`,
          iconSize: [34, 34], iconAnchor: [17, 17], className: '',
        });
        layersRef.current.driver = L.marker(
          [driverPos.lat, driverPos.lng], { icon, zIndexOffset: 1000 }
        ).addTo(map).bindPopup('Your delivery partner');
      } else {
        layersRef.current.driver.setLatLng([driverPos.lat, driverPos.lng]);
        const markerEl = layersRef.current.driver.getElement();
        if (markerEl) {
          const inner = markerEl.querySelector('div');
          if (inner) inner.style.transform = `rotate(${heading}deg)`;
        }
      }
      if (!map.getBounds().contains([driverPos.lat, driverPos.lng])) {
        map.panTo([driverPos.lat, driverPos.lng], { animate: true });
      }
    } catch (e) {
      console.error('Driver marker draw error:', e);
    }
  }, [mapReady, driverPos?.lat, driverPos?.lng]);

  return (
    <div
      ref={mapElRef}
      className="w-full rounded-2xl border border-green-100 shadow-sm overflow-hidden"
      style={{ height: '340px', minHeight: '340px', background: '#f0fdf4' }}
    />
  );
}