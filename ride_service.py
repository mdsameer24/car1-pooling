from datetime import datetime
from typing import Dict, List, Optional

from models import Location, Ride, RideRequest


class RideService:
    def __init__(self):
        self._rides: Dict[int, Ride] = {}
        self._requests: Dict[int, RideRequest] = {}
        self._next_ride_id = 1
        self._next_request_id = 1

    def create_ride(self, driver_id: int, origin: Location, destination: Location,
                    departure_time: datetime, available_seats: int, price_per_km: float) -> Ride:
        ride = Ride(
            id=self._next_ride_id,
            driver_id=driver_id,
            origin=origin,
            destination=destination,
            departure_time=departure_time,
            available_seats=available_seats,
            price_per_km=price_per_km,
        )
        self._rides[ride.id] = ride
        self._next_ride_id += 1
        return ride

    def create_ride_request(self, passenger_id: int, pickup: Location, dropoff: Location,
                            requested_time: datetime, passengers: int = 1) -> RideRequest:
        if passengers <= 0:
            raise ValueError("passengers must be positive")

        ride_request = RideRequest(
            id=self._next_request_id,
            passenger_id=passenger_id,
            pickup=pickup,
            dropoff=dropoff,
            requested_time=requested_time,
            passengers=passengers,
        )
        self._requests[ride_request.id] = ride_request
        self._next_request_id += 1
        return ride_request

    def find_rides_for_request(self, request_id: int) -> List[Ride]:
        request = self._requests.get(int(request_id))
        if request is None:
            return []

        matches: List[Ride] = []
        for ride in self._rides.values():
            same_origin = ride.origin.lat == request.pickup.lat and ride.origin.lon == request.pickup.lon
            same_destination = ride.destination.lat == request.dropoff.lat and ride.destination.lon == request.dropoff.lon
            has_capacity = ride.available_seats >= request.passengers
            departure_ok = ride.departure_time >= request.requested_time
            if same_origin and same_destination and has_capacity and departure_ok:
                matches.append(ride)
        return matches

    def add_passenger_to_ride(self, ride_id: int, request_id: int) -> bool:
        ride = self._rides.get(int(ride_id))
        request = self._requests.get(int(request_id))
        if ride is None or request is None:
            return False
        if request in ride.passenger_requests:
            return False
        if ride.available_seats < request.passengers:
            return False
        ride.passenger_requests.append(request)
        ride.available_seats -= request.passengers
        return True

    def get_ride_details(self, ride_id: int) -> Optional[dict]:
        ride = self._rides.get(int(ride_id))
        return ride.to_dict() if ride else None
