import express from 'express';
import cors from 'cors';
import RideService from './rideService.js';
import fetch from 'node-fetch';

const app = express();
const service = new RideService();

// SSE clients per rideId
const sseClients = new Map();
const liveIntervals = new Map();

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

    coordinates.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return coordinates;
}

app.use(cors());
app.use(express.json());

app.get('/api/dashboard', (req, res) => {
  res.json(service.getDashboard());
});

app.get('/api/rides', (req, res) => {
  res.json({ rides: service.getAllRides() });
});

app.get('/api/requests', (req, res) => {
  res.json({ requests: service.getAllRequests() });
});

app.post('/api/rides', (req, res) => {
  const data = req.body;
  try {
    const ride = service.createRide({
      driver_id: data.driver_id,
      origin: data.origin,
      destination: data.destination,
      departure_time: data.departure_time,
      available_seats: data.available_seats,
      price_per_km: data.price_per_km,
    });
    res.status(201).json({ ride_id: ride.id });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Invalid ride payload' });
  }
});

app.post('/api/requests', (req, res) => {
  const data = req.body;
  try {
    const rideRequest = service.createRideRequest({
      passenger_id: data.passenger_id,
      pickup: data.pickup,
      dropoff: data.dropoff,
      requested_time: data.requested_time,
      passengers: data.passengers,
    });
    res.status(201).json({ request_id: rideRequest.id });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Invalid request payload' });
  }
});

app.get('/api/requests/:requestId/matches', (req, res) => {
  const matches = service.findRidesForRequest(req.params.requestId);
  res.json({ matches: matches.map((ride) => ({
    ride_id: ride.id,
    driver_id: ride.driver_id,
    origin: ride.origin.toJSON(),
    destination: ride.destination.toJSON(),
    available_seats: ride.available_seats,
  })) });
});

app.post('/api/google/directions', async (req, res) => {
  const { origin, destination } = req.body || {};
  if (!origin || !destination) return res.status(400).json({ error: 'origin and destination required' });

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    // Fallback without a Google key: return no routes so frontend draws a straight line.
    return res.json({ routes: [] });
  }

  try {
    const params = new URLSearchParams({
      origin: `${origin.lat},${origin.lon ?? origin.lng ?? ''}`,
      destination: `${destination.lat},${destination.lon ?? destination.lng ?? ''}`,
      key: apiKey,
    });
    const url = `https://maps.googleapis.com/maps/api/directions/json?${params.toString()}`;
    const r = await fetch(url);
    const data = await r.json();
    return res.json(data);
  } catch (err) {
    return res.json({ routes: [] });
  }
});

// SSE: client subscribes to live location updates for a ride
app.get('/api/rides/:rideId/stream', (req, res) => {
  const rideId = String(req.params.rideId);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write('\n');

  if (!sseClients.has(rideId)) sseClients.set(rideId, []);
  sseClients.get(rideId).push(res);

  req.on('close', () => {
    const arr = sseClients.get(rideId) || [];
    sseClients.set(rideId, arr.filter((r) => r !== res));
  });
});

// Start live simulation for a ride: server will emit location points along the route
app.post('/api/rides/:rideId/start-live', async (req, res) => {
  const rideId = Number(req.params.rideId);
  const ride = service.getRideById(rideId);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });

  // if already running, return
  if (liveIntervals.has(String(rideId))) return res.json({ started: false, reason: 'already running' });

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  let coords = [];
  try {
    if (apiKey) {
      const params = new URLSearchParams({
        origin: `${ride.origin.lat},${ride.origin.lon}`,
        destination: `${ride.destination.lat},${ride.destination.lon}`,
        key: apiKey,
      });
      const url = `https://maps.googleapis.com/maps/api/directions/json?${params.toString()}`;
      const r = await fetch(url);
      const data = await r.json();
      const poly = data?.routes?.[0]?.overview_polyline?.points;
      if (poly) coords = decodePolyline(poly);
    }
  } catch (err) {
    console.error('directions error', err.message);
  }

  if (!coords || !coords.length) {
    // fallback to straight line
    coords = [ { lat: ride.origin.lat, lng: ride.origin.lon }, { lat: ride.destination.lat, lng: ride.destination.lon } ];
  }

  let idx = 0;
  const key = String(rideId);
  const intervalMs = 2000; // 2s updates
  const iv = setInterval(() => {
    if (idx >= coords.length) {
      // send end event then stop
      const clients = sseClients.get(key) || [];
      for (const r of clients) {
        r.write(`event: end\ndata: ${JSON.stringify({ finished: true })}\n\n`);
      }
      clearInterval(iv);
      liveIntervals.delete(key);
      return;
    }
    const point = coords[idx++];
    const clients = sseClients.get(key) || [];
    for (const r of clients) {
      r.write(`data: ${JSON.stringify(point)}\n\n`);
    }
  }, intervalMs);

  liveIntervals.set(key, iv);
  return res.json({ started: true });
});

app.post('/api/rides/:rideId/stop-live', (req, res) => {
  const key = String(req.params.rideId);
  const iv = liveIntervals.get(key);
  if (iv) {
    clearInterval(iv);
    liveIntervals.delete(key);
  }
  const clients = sseClients.get(key) || [];
  for (const r of clients) {
    r.write(`event: end\ndata: ${JSON.stringify({ finished: true })}\n\n`);
    try { r.end(); } catch (e) {}
  }
  sseClients.delete(key);
  res.json({ stopped: true });
});

app.post('/api/rides/:rideId/add-passenger', (req, res) => {
  const { request_id } = req.body;
  if (request_id == null) {
    return res.status(400).json({ error: 'request_id is required' });
  }
  const success = service.addPassengerToRide(req.params.rideId, request_id);
  res.json({ success });
});

app.get('/api/rides/:rideId', (req, res) => {
  const details = service.getRideDetails(req.params.rideId);
  if (details) {
    res.json(details);
  } else {
    res.status(404).json({ error: 'Ride not found' });
  }
});

app.get('/api/rides/:rideId/passengers', (req, res) => {
  const ride = service.getRideById(req.params.rideId);
  if (!ride) {
    return res.status(404).json({ error: 'Ride not found' });
  }

  res.json({ passengers: ride.passenger_requests.map((request) => ({
    id: request.id,
    passenger_id: request.passenger_id,
    route: `${request.pickup.name || `${request.pickup.lat}, ${request.pickup.lon}`} → ${request.dropoff.name || `${request.dropoff.lat}, ${request.dropoff.lon}`}`,
    status: request.status || 'waiting',
  })) });
});

// ── DELETE /api/rides/:rideId ─────────────────────────────────────────────────
// Cancel a ride and mark all boarded passengers as cancelled
app.delete('/api/rides/:rideId', (req, res) => {
  const deleted = service.deleteRide(req.params.rideId);
  if (!deleted) return res.status(404).json({ error: 'Ride not found' });
  res.json({ deleted: true });
});

// ── DELETE /api/requests/:requestId ──────────────────────────────────────────
// Cancel a ride request and restore seats on the ride it was boarded to
app.delete('/api/requests/:requestId', (req, res) => {
  const deleted = service.deleteRequest(req.params.requestId);
  if (!deleted) return res.status(404).json({ error: 'Request not found' });
  res.json({ deleted: true });
});

// ── PATCH /api/rides/:rideId ──────────────────────────────────────────────────
// Update mutable fields: departure_time, available_seats, price_per_km
app.patch('/api/rides/:rideId', (req, res) => {
  const updated = service.updateRide(req.params.rideId, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Ride not found' });
  res.json(updated);
});

// ── PATCH /api/requests/:requestId/status ─────────────────────────────────────
// Set passenger request status: waiting | confirmed | rejected | cancelled
app.patch('/api/requests/:requestId/status', (req, res) => {
  const { status } = req.body || {};
  if (!status) return res.status(400).json({ error: 'status field is required' });
  try {
    const result = service.updateRequestStatus(req.params.requestId, status);
    if (!result) return res.status(404).json({ error: 'Request not found' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ── GET /api/rides/:rideId/route ──────────────────────────────────────────────
// Returns interpolated polyline coordinates for a ride (straight-line fallback)
app.get('/api/rides/:rideId/route', (req, res) => {
  const route = service.getRideRoute(req.params.rideId);
  if (!route) return res.status(404).json({ error: 'Ride not found' });
  res.json(route);
});

// ── POST /api/distance ────────────────────────────────────────────────────────
// Haversine distance + ETA between two lat/lon points
// Body: { originLat, originLon, destLat, destLon, speed_kmh? }
app.post('/api/distance', (req, res) => {
  const { originLat, originLon, destLat, destLon, speed_kmh } = req.body || {};
  if (originLat == null || originLon == null || destLat == null || destLon == null) {
    return res.status(400).json({ error: 'originLat, originLon, destLat, destLon are required' });
  }
  const result = service.getDistance({
    originLat: Number(originLat),
    originLon: Number(originLon),
    destLat: Number(destLat),
    destLon: Number(destLon),
    speed_kmh: speed_kmh ? Number(speed_kmh) : 40,
  });
  res.json(result);
});

// ── POST /api/geocode ─────────────────────────────────────────────────────────
// Geocode a place name to lat/lon via Google Geocoding API (falls back gracefully)
app.post('/api/geocode', async (req, res) => {
  const { address } = req.body || {};
  if (!address) return res.status(400).json({ error: 'address is required' });

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return res.json({ address, lat: null, lon: null, note: 'GOOGLE_MAPS_API_KEY not set' });
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
    const r = await fetch(url);
    const data = await r.json();
    if (data.status === 'OK' && data.results.length > 0) {
      const loc = data.results[0].geometry.location;
      return res.json({ address, lat: loc.lat, lon: loc.lng, formatted: data.results[0].formatted_address });
    }
    return res.status(404).json({ error: 'Location not found', google_status: data.status });
  } catch (err) {
    return res.status(500).json({ error: 'Geocode request failed' });
  }
});

// ── GET /api/stats ────────────────────────────────────────────────────────────
// Platform-wide aggregated statistics
app.get('/api/stats', (req, res) => {
  res.json(service.getStats());
});

// ── GET /api/drivers/:driverId/rides ─────────────────────────────────────────
// All rides published by a specific driver
app.get('/api/drivers/:driverId/rides', (req, res) => {
  const rides = service.getRidesByDriver(req.params.driverId);
  res.json({ driver_id: req.params.driverId, rides });
});

// ── GET /api/passengers/:passengerId/requests ─────────────────────────────────
// All ride requests created by a specific passenger
app.get('/api/passengers/:passengerId/requests', (req, res) => {
  const requests = service.getRequestsByPassenger(req.params.passengerId);
  res.json({ passenger_id: req.params.passengerId, requests });
});

const port = process.env.PORT || 5000;
app.listen(port, () => {
  console.log(`Carpool backend running on http://localhost:${port}`);
});

