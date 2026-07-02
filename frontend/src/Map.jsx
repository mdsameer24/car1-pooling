import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Decode Google encoded polyline to [[lat, lng], ...]
function decodePolyline(encoded) {
  if (!encoded) return [];
  let index = 0, lat = 0, lng = 0, coordinates = [];
  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += dlng;

    coordinates.push([lat / 1e5, lng / 1e5]);
  }
  return coordinates;
}

export default function Map({ origin, destination, rideId }) {
  const mapRef = useRef(null);
  const routeLayerRef = useRef(null);
  const vehicleMarkerRef = useRef(null);
  const sseRef = useRef(null);

  function normalizeLatLng(p) {
    if (!p) return null;
    return { lat: Number(p.lat), lng: Number(p.lng ?? p.lon) };
  }

  useEffect(() => {
    if (!mapRef.current) {
      // Default center: India
      mapRef.current = L.map('leafletMap', { zoomControl: true }).setView([20.5937, 78.9629], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(mapRef.current);
    }
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    if (!origin || !destination) {
      // show India by default when no route is provided
      mapRef.current.setView([20.5937, 78.9629], 5);
      return;
    }

    // remove old route
    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
      routeLayerRef.current = null;
    }

    const o = normalizeLatLng(origin);
    const d = normalizeLatLng(destination);
    const payload = { origin: o, destination: d };

    fetch('/api/google/directions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then((r) => r.json())
      .then((data) => {
        let coords = null;
        if (data && data.routes && data.routes.length) {
          const enc = data.routes[0].overview_polyline?.points;
          if (enc) coords = decodePolyline(enc);
        }
        if (!coords) coords = [[origin.lat, origin.lng], [destination.lat, destination.lng]];

        routeLayerRef.current = L.polyline(coords, { color: '#3388ff', weight: 6 }).addTo(mapRef.current);
        mapRef.current.fitBounds(routeLayerRef.current.getBounds(), { padding: [40, 40] });

        L.marker([o.lat, o.lng]).addTo(mapRef.current);
        L.marker([d.lat, d.lng]).addTo(mapRef.current);

        // vehicle marker
        if (vehicleMarkerRef.current) {
          vehicleMarkerRef.current.remove();
          vehicleMarkerRef.current = null;
        }
        vehicleMarkerRef.current = L.circleMarker([o.lat, o.lng], { radius: 7, color: '#ff5722' }).addTo(mapRef.current);

        // subscribe to SSE for live updates if rideId provided
        if (rideId) {
          if (sseRef.current) {
            sseRef.current.close();
            sseRef.current = null;
          }
          const es = new EventSource(`/api/rides/${rideId}/stream`);
          sseRef.current = es;
          es.onmessage = (ev) => {
            try {
              const p = JSON.parse(ev.data);
              if (vehicleMarkerRef.current) vehicleMarkerRef.current.setLatLng([p.lat, p.lng]);
            } catch (e) {}
          };
          es.addEventListener('end', () => {
            if (sseRef.current) {
              sseRef.current.close();
              sseRef.current = null;
            }
          });
        }
      })
      .catch(() => {
        const straight = [[origin.lat, origin.lng], [destination.lat, destination.lng]];
        routeLayerRef.current = L.polyline(straight, { color: '#3388ff', weight: 4, dashArray: '6 6' }).addTo(mapRef.current);
        mapRef.current.fitBounds(routeLayerRef.current.getBounds(), { padding: [40, 40] });
      });

    return () => {
      if (routeLayerRef.current) {
        routeLayerRef.current.remove();
        routeLayerRef.current = null;
      }
      if (sseRef.current) {
        try { sseRef.current.close(); } catch (e) {}
        sseRef.current = null;
      }
      if (vehicleMarkerRef.current) {
        try { vehicleMarkerRef.current.remove(); } catch (e) {}
        vehicleMarkerRef.current = null;
      }
    };
  }, [origin, destination]);

  return <div id="leafletMap" style={{ width: '100%', height: '320px', borderRadius: 12, overflow: 'hidden' }} />;
}
