from datetime import datetime

from flask import Flask, jsonify, request
from flask_cors import CORS

from models import Location
from ride_service import RideService

app = Flask(__name__)
CORS(app)
service = RideService()


def _require_json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, jsonify({'error': 'Request body must be valid JSON'}), 400
    return data, None, None


@app.route('/api/rides', methods=['POST'])
def create_ride():
    data, error_response, status = _require_json()
    if error_response:
        return error_response, status

    try:
        ride = service.create_ride(
            driver_id=data['driver_id'],
            origin=Location(**data['origin']),
            destination=Location(**data['destination']),
            departure_time=datetime.fromisoformat(data['departure_time']),
            available_seats=data['available_seats'],
            price_per_km=data['price_per_km']
        )
    except (KeyError, TypeError, ValueError) as exc:
        return jsonify({'error': 'Invalid ride payload'}), 400

    return jsonify({'ride_id': ride.id}), 201


@app.route('/api/requests', methods=['POST'])
def create_request():
    data, error_response, status = _require_json()
    if error_response:
        return error_response, status

    try:
        ride_request = service.create_ride_request(
            passenger_id=data['passenger_id'],
            pickup=Location(**data['pickup']),
            dropoff=Location(**data['dropoff']),
            requested_time=datetime.fromisoformat(data['requested_time']),
            passengers=data.get('passengers', 1)
        )
    except (KeyError, TypeError, ValueError) as exc:
        return jsonify({'error': 'Invalid request payload'}), 400

    return jsonify({'request_id': ride_request.id}), 201


@app.route('/api/requests/<request_id>/matches', methods=['GET'])
def find_matches(request_id):
    matching_rides = service.find_rides_for_request(request_id)
    return jsonify({
        'matches': [{'ride_id': ride.id, 'driver_id': ride.driver_id}
                    for ride in matching_rides]
    })


@app.route('/api/rides/<ride_id>/add-passenger', methods=['POST'])
def add_passenger(ride_id):
    data, error_response, status = _require_json()
    if error_response:
        return error_response, status

    request_id = data.get('request_id')
    if request_id is None:
        return jsonify({'error': 'request_id is required'}), 400

    success = service.add_passenger_to_ride(ride_id, request_id)
    return jsonify({'success': success})


@app.route('/api/rides/<ride_id>', methods=['GET'])
def get_ride(ride_id):
    details = service.get_ride_details(ride_id)
    if details:
        return jsonify(details)
    return jsonify({'error': 'Ride not found'}), 404


if __name__ == '__main__':
    app.run(debug=True)
