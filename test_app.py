import pytest

import app as app_module
from ride_service import RideService


@pytest.fixture(autouse=True)
def reset_service():
    app_module.service = RideService()


@pytest.fixture
def client():
    app_module.app.config['TESTING'] = True
    with app_module.app.test_client() as client:
        yield client


def test_create_ride_and_get_details(client):
    response = client.post('/api/rides', json={
        'driver_id': 1,
        'origin': {'lat': 10.0, 'lon': 20.0},
        'destination': {'lat': 30.0, 'lon': 40.0},
        'departure_time': '2026-07-01T10:00:00',
        'available_seats': 2,
        'price_per_km': 5.5,
    })
    assert response.status_code == 201
    assert response.get_json() == {'ride_id': 1}

    details = client.get('/api/rides/1')
    assert details.status_code == 200
    body = details.get_json()
    assert body['id'] == 1
    assert body['available_seats'] == 2


def test_create_request_and_matches(client):
    client.post('/api/rides', json={
        'driver_id': 1,
        'origin': {'lat': 1.0, 'lon': 1.0},
        'destination': {'lat': 2.0, 'lon': 2.0},
        'departure_time': '2026-07-01T09:00:00',
        'available_seats': 3,
        'price_per_km': 2.0,
    })
    response = client.post('/api/requests', json={
        'passenger_id': 9,
        'pickup': {'lat': 1.0, 'lon': 1.0},
        'dropoff': {'lat': 2.0, 'lon': 2.0},
        'requested_time': '2026-07-01T08:00:00',
        'passengers': 2,
    })
    assert response.status_code == 201
    assert response.get_json() == {'request_id': 1}

    matches = client.get('/api/requests/1/matches')
    assert matches.status_code == 200
    assert matches.get_json() == {'matches': [{'ride_id': 1, 'driver_id': 1}]}


def test_add_passenger_updates_seats(client):
    client.post('/api/rides', json={
        'driver_id': 1,
        'origin': {'lat': 1.0, 'lon': 1.0},
        'destination': {'lat': 2.0, 'lon': 2.0},
        'departure_time': '2026-07-01T09:00:00',
        'available_seats': 3,
        'price_per_km': 2.0,
    })
    client.post('/api/requests', json={
        'passenger_id': 9,
        'pickup': {'lat': 1.0, 'lon': 1.0},
        'dropoff': {'lat': 2.0, 'lon': 2.0},
        'requested_time': '2026-07-01T08:00:00',
        'passengers': 2,
    })

    add = client.post('/api/rides/1/add-passenger', json={'request_id': 1})
    assert add.status_code == 200
    assert add.get_json() == {'success': True}

    details = client.get('/api/rides/1')
    assert details.get_json()['available_seats'] == 1


def test_create_ride_with_missing_coordinates_returns_bad_request(client):
    response = client.post('/api/rides', json={
        'driver_id': 1,
        'origin': {'lat': 10.0},
        'destination': {'lat': 30.0, 'lon': 40.0},
        'departure_time': '2026-07-01T10:00:00',
        'available_seats': 2,
        'price_per_km': 5.5,
    })
    assert response.status_code == 400
    assert response.get_json() == {'error': 'Invalid ride payload'}


def test_create_request_requires_positive_passenger_count(client):
    response = client.post('/api/requests', json={
        'passenger_id': 9,
        'pickup': {'lat': 1.0, 'lon': 1.0},
        'dropoff': {'lat': 2.0, 'lon': 2.0},
        'requested_time': '2026-07-01T08:00:00',
        'passengers': 0,
    })
    assert response.status_code == 400
    assert response.get_json() == {'error': 'Invalid request payload'}


def test_add_passenger_twice_is_rejected(client):
    client.post('/api/rides', json={
        'driver_id': 1,
        'origin': {'lat': 1.0, 'lon': 1.0},
        'destination': {'lat': 2.0, 'lon': 2.0},
        'departure_time': '2026-07-01T09:00:00',
        'available_seats': 2,
        'price_per_km': 2.0,
    })
    client.post('/api/requests', json={
        'passenger_id': 9,
        'pickup': {'lat': 1.0, 'lon': 1.0},
        'dropoff': {'lat': 2.0, 'lon': 2.0},
        'requested_time': '2026-07-01T08:00:00',
        'passengers': 1,
    })

    first_add = client.post('/api/rides/1/add-passenger', json={'request_id': 1})
    second_add = client.post('/api/rides/1/add-passenger', json={'request_id': 1})

    assert first_add.status_code == 200
    assert first_add.get_json() == {'success': True}
    assert second_add.status_code == 200
    assert second_add.get_json() == {'success': False}


def test_invalid_payload_returns_bad_request(client):
    response = client.post('/api/rides', json={'driver_id': 1})
    assert response.status_code == 400
    assert response.get_json() == {'error': 'Invalid ride payload'}
