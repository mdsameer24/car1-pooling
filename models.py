from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, List, Optional


class Location:
    """Simple location container with flexible coordinate keys."""

    def __init__(self, lat: Optional[float] = None, lon: Optional[float] = None,
                 latitude: Optional[float] = None, longitude: Optional[float] = None,
                 name: Optional[str] = None, **kwargs: Any):
        self.lat = lat if lat is not None else latitude if latitude is not None else kwargs.get("latitude")
        self.lon = lon if lon is not None else longitude if longitude is not None else kwargs.get("longitude")
        self.name = name if name is not None else kwargs.get("name")

        if self.lat is None or self.lon is None:
            raise ValueError("Location must include both lat and lon")

    def to_dict(self) -> dict:
        return {"lat": self.lat, "lon": self.lon, "name": self.name}

    def __repr__(self) -> str:
        return f"Location(lat={self.lat}, lon={self.lon}, name={self.name!r})"


@dataclass
class Ride:
    id: int
    driver_id: int
    origin: Location
    destination: Location
    departure_time: datetime
    available_seats: int
    price_per_km: float
    passenger_requests: List[Any] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "driver_id": self.driver_id,
            "origin": self.origin.to_dict(),
            "destination": self.destination.to_dict(),
            "departure_time": self.departure_time.isoformat(),
            "available_seats": self.available_seats,
            "price_per_km": self.price_per_km,
            "passengers": len(self.passenger_requests),
        }


@dataclass
class RideRequest:
    id: int
    passenger_id: int
    pickup: Location
    dropoff: Location
    requested_time: datetime
    passengers: int = 1

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "passenger_id": self.passenger_id,
            "pickup": self.pickup.to_dict(),
            "dropoff": self.dropoff.to_dict(),
            "requested_time": self.requested_time.isoformat(),
            "passengers": self.passengers,
        }
