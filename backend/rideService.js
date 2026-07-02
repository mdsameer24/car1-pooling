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

    const matches = [];
    for (const ride of this._rides.values()) {
      const sameOrigin = ride.origin.lat === request.pickup.lat && ride.origin.lon === request.pickup.lon;
      const sameDestination = ride.destination.lat === request.dropoff.lat && ride.destination.lon === request.dropoff.lon;
      const hasCapacity = ride.available_seats >= request.passengers;
      const departureOk = (!ride.departure_time || !request.requested_time) ? true : (ride.departure_time >= request.requested_time);
      if (sameOrigin && sameDestination && hasCapacity && departureOk) {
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
