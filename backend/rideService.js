import { Location, Ride, RideRequest } from './models.js';

class RideService {
  constructor() {
    this._rides = new Map();
    this._requests = new Map();
    this._nextRideId = 1;
    this._nextRequestId = 1;
  }

  createRide({ driver_id, origin, destination, departure_time, available_seats, price_per_km }) {
    const ride = new Ride({
      id: this._nextRideId,
      driver_id,
      origin,
      destination,
      departure_time,
      available_seats,
      price_per_km,
    });
    this._rides.set(ride.id, ride);
    this._nextRideId += 1;
    return ride;
  }

  createRideRequest({ passenger_id, pickup, dropoff, requested_time, passengers = 1 }) {
    if (passengers <= 0) {
      throw new Error('passengers must be positive');
    }

    const rideRequest = new RideRequest({
      id: this._nextRequestId,
      passenger_id,
      pickup,
      dropoff,
      requested_time,
      passengers,
    });
    this._requests.set(rideRequest.id, rideRequest);
    this._nextRequestId += 1;
    return rideRequest;
  }

  /** Cancel a ride – marks all boarded passengers as cancelled, removes the ride */
  deleteRide(rideId) {
    const ride = this._rides.get(Number(rideId));
    if (!ride) return false;
    for (const req of ride.passenger_requests) {
      req.status = 'cancelled';
    }
    this._rides.delete(Number(rideId));
    return true;
  }

  /** Cancel a ride-request – restores seats on the ride it was boarded to */
  deleteRequest(requestId) {
    const request = this._requests.get(Number(requestId));
    if (!request) return false;
    for (const ride of this._rides.values()) {
      const idx = ride.passenger_requests.indexOf(request);
      if (idx !== -1) {
        ride.passenger_requests.splice(idx, 1);
        ride.available_seats += request.passengers;
      }
    }
    this._requests.delete(Number(requestId));
    return true;
  }

  /** Patch mutable fields of a ride */
  updateRide(rideId, { departure_time, available_seats, price_per_km } = {}) {
    const ride = this._rides.get(Number(rideId));
    if (!ride) return null;
    if (departure_time !== undefined) {
      const dt = new Date(departure_time);
      if (!isNaN(dt.getTime())) ride.departure_time = dt;
    }
    if (available_seats !== undefined) ride.available_seats = Number(available_seats);
    if (price_per_km !== undefined) ride.price_per_km = Number(price_per_km);
    return ride.toJSON();
  }

  /** Set status of a passenger request to waiting/confirmed/rejected/cancelled */
  updateRequestStatus(requestId, status) {
    const valid = ['waiting', 'confirmed', 'rejected', 'cancelled'];
    if (!valid.includes(status)) throw new Error(`status must be one of: ${valid.join(', ')}`);
    const request = this._requests.get(Number(requestId));
    if (!request) return null;
    request.status = status;
    return {
      id: request.id,
      passenger_id: request.passenger_id,
      status: request.status,
    };
  }

  /** Straight-line interpolated route coordinates for a ride */
  getRideRoute(rideId) {
    const ride = this._rides.get(Number(rideId));
    if (!ride) return null;
    const STEPS = 6;
    const coords = [];
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      coords.push({
        lat: ride.origin.lat + t * (ride.destination.lat - ride.origin.lat),
        lng: ride.origin.lon + t * (ride.destination.lon - ride.origin.lon),
      });
    }
    return {
      ride_id: ride.id,
      origin: ride.origin.toJSON(),
      destination: ride.destination.toJSON(),
      coordinates: coords,
      polyline_source: 'interpolated',
    };
  }

  /** Haversine distance (km) + rough ETA between two lat/lon points */
  getDistance({ originLat, originLon, destLat, destLon, speed_kmh = 40 }) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(destLat - originLat);
    const dLon = toRad(destLon - originLon);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(originLat)) * Math.cos(toRad(destLat)) * Math.sin(dLon / 2) ** 2;
    const distance_km = parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
    const eta_minutes = Math.round((distance_km / speed_kmh) * 60);
    return { distance_km, eta_minutes, speed_kmh };
  }

  /** All rides for a given driver */
  getRidesByDriver(driverId) {
    return [...this._rides.values()]
      .filter((r) => String(r.driver_id) === String(driverId))
      .map((r) => r.toJSON());
  }

  /** All ride-requests for a given passenger */
  getRequestsByPassenger(passengerId) {
    return [...this._requests.values()]
      .filter((r) => String(r.passenger_id) === String(passengerId))
      .map((r) => ({
        id: r.id,
        passenger_id: r.passenger_id,
        pickup: r.pickup.toJSON(),
        dropoff: r.dropoff.toJSON(),
        requested_time: r.requested_time ? r.requested_time.toISOString() : null,
        passengers: r.passengers,
        status: r.status || 'waiting',
      }));
  }

  /** Platform-wide aggregated statistics */
  getStats() {
    const rides = [...this._rides.values()];
    const requests = [...this._requests.values()];
    return {
      total_rides: rides.length,
      total_requests: requests.length,
      confirmed_requests: requests.filter((r) => r.status === 'confirmed').length,
      waiting_requests: requests.filter((r) => !r.status || r.status === 'waiting').length,
      cancelled_requests: requests.filter((r) => ['cancelled', 'rejected'].includes(r.status)).length,
      total_passengers_boarded: rides.reduce((s, r) => s + r.passenger_requests.length, 0),
      total_seats_used: rides.reduce(
        (s, r) => s + r.passenger_requests.reduce((ss, req) => ss + req.passengers, 0), 0
      ),
      active_rides: rides.filter((r) => r.available_seats > 0).length,
      full_rides: rides.filter((r) => r.available_seats === 0).length,
    };
  }

  getAllRides() {
    return [...this._rides.values()].map((ride) => {
      try {
        return ride.toJSON();
      } catch (e) {
        return { id: ride.id, error: 'invalid ride data' };
      }
    });
  }

  getAllRequests() {
    return [...this._requests.values()].map((request) => ({
      id: request.id,
      passenger_id: request.passenger_id,
      pickup: request.pickup.toJSON(),
      dropoff: request.dropoff.toJSON(),
      requested_time: request.requested_time ? request.requested_time.toISOString() : null,
      passengers: request.passengers,
      status: request.status || 'waiting',
    }));
  }

  findRidesForRequest(requestId) {
    const request = this._requests.get(Number(requestId));
    if (!request) {
      return [];
    }

    const THRESHOLD_DEG = 0.05; // ~5km proximity
    const close = (a, b) =>
      Math.abs(a.lat - b.lat) < THRESHOLD_DEG &&
      Math.abs((a.lon ?? a.lng) - (b.lon ?? b.lng)) < THRESHOLD_DEG;

    const matches = [];
    for (const ride of this._rides.values()) {
      const originNear = close(ride.origin, request.pickup);
      const destNear = close(ride.destination, request.dropoff);
      const hasCapacity = ride.available_seats >= request.passengers;
      // Time: allow if either is null, or request is within 2h window of departure
      const departureOk =
        !ride.departure_time || !request.requested_time
          ? true
          : Math.abs(ride.departure_time - request.requested_time) <= 2 * 60 * 60 * 1000;
      if (originNear && destNear && hasCapacity && departureOk) {
        matches.push(ride);
      }
    }
    return matches;
  }

  addPassengerToRide(rideId, requestId) {
    const ride = this._rides.get(Number(rideId));
    const request = this._requests.get(Number(requestId));
    if (!ride || !request) {
      return false;
    }
    if (ride.passenger_requests.includes(request)) {
      return false;
    }
    if (ride.available_seats < request.passengers) {
      return false;
    }
    ride.passenger_requests.push(request);
    request.status = 'confirmed';
    ride.available_seats -= request.passengers;
    return true;
  }

  getRideById(rideId) {
    return this._rides.get(Number(rideId));
  }

  getRideDetails(rideId) {
    const ride = this._rides.get(Number(rideId));
    return ride ? ride.toJSON() : null;
  }

  getDashboard() {
    const activeRide = [...this._rides.values()][0] || null;
    const matchedPassengers = activeRide
      ? activeRide.passenger_requests.map((request) => ({
          id: request.id,
          name: `Passenger ${request.passenger_id}`,
          route: `${request.pickup.name || `${request.pickup.lat}, ${request.pickup.lon}`} → ${request.dropoff.name || `${request.dropoff.lat}, ${request.dropoff.lon}`}`,
          status: request.status || 'waiting',
        }))
      : [];

    const activeRoute = activeRide
      ? {
          pickup: activeRide.origin.name || `(${activeRide.origin.lat}, ${activeRide.origin.lon})`,
          dropoff: activeRide.destination.name || `(${activeRide.destination.lat}, ${activeRide.destination.lon})`,
          ride_id: activeRide.id,
          origin: { lat: activeRide.origin.lat, lon: activeRide.origin.lon },
          destination: { lat: activeRide.destination.lat, lon: activeRide.destination.lon },
          distance_km: Number(((Math.abs(activeRide.destination.lat - activeRide.origin.lat) + Math.abs(activeRide.destination.lon - activeRide.origin.lon)) * 111).toFixed(1)),
          eta_minutes: 32,
          seats_available: activeRide.available_seats,
        }
      : {
          pickup: 'Central Station, Downtown',
          dropoff: 'Airport Terminal 2, Gate B',
          distance_km: 18.4,
          eta_minutes: 32,
          seats_available: 3,
        };

    return {
      activeRoute,
      matchedPassengers,
      liveTracking: {
        enabled: true,
        source: 'WebSocket',
        refresh_seconds: 5,
      },
      googleCloudApis: [
        'Maps SDK',
        'Places API',
        'Directions API',
        'Distance Matrix',
        'Geocoding API',
        'Routes API',
      ],
    };
  }
}

export default RideService;
