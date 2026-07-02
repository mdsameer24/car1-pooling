class Location {
  constructor({ lat, lon, latitude, longitude, name } = {}) {
    this.lat = lat ?? latitude;
    this.lon = lon ?? longitude;
    this.name = name;

    if (this.lat == null || this.lon == null) {
      throw new Error('Location must include both lat and lon');
    }
  }

  toJSON() {
    return { lat: this.lat, lon: this.lon, name: this.name };
  }
}

class Ride {
  constructor({ id, driver_id, origin, destination, departure_time, available_seats, price_per_km }) {
    this.id = id;
    this.driver_id = driver_id;
    this.origin = new Location(origin);
    this.destination = new Location(destination);
    const dt = departure_time ? new Date(departure_time) : null;
    this.departure_time = dt && !isNaN(dt.getTime()) ? dt : null;
    this.available_seats = available_seats;
    this.price_per_km = price_per_km;
    this.passenger_requests = [];
  }

  toJSON() {
    return {
      id: this.id,
      driver_id: this.driver_id,
      origin: this.origin.toJSON(),
      destination: this.destination.toJSON(),
      departure_time: (function(dt){ try { return dt ? dt.toISOString() : null } catch(e){ return null } })(this.departure_time),
      available_seats: this.available_seats,
      price_per_km: this.price_per_km,
      passengers: this.passenger_requests.length,
    };
  }
}

class RideRequest {
  constructor({ id, passenger_id, pickup, dropoff, requested_time, passengers = 1 }) {
    this.id = id;
    this.passenger_id = passenger_id;
    this.pickup = new Location(pickup);
    this.dropoff = new Location(dropoff);
    const rt = requested_time ? new Date(requested_time) : null;
    this.requested_time = rt && !isNaN(rt.getTime()) ? rt : null;
    this.passengers = passengers;
  }
}

export { Location, Ride, RideRequest };