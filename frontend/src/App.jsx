import React, { useEffect, useState } from 'react';
import './App.css';
import Map from './Map';

const API = '/api';

function App() {
  const [dashboard, setDashboard] = useState(null);
  const [rideForm, setRideForm] = useState({
    driver_id: String(Math.floor(Math.random() * 900) + 100),
    origin: { lat: '42.3601', lon: '-71.0589' },
    destination: { lat: '42.3656', lon: '-71.0096' },
    departure_time: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    available_seats: '3',
    price_per_km: '1.2',
  });

  const [requestForm, setRequestForm] = useState({
    passenger_id: String(Math.floor(Math.random() * 900) + 100),
    pickup: { lat: '42.3601', lon: '-71.0589' },
    dropoff: { lat: '42.3656', lon: '-71.0096' },
    requested_time: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    passengers: '1',
  });

  const [requestId, setRequestId] = useState('');
  const [rideId, setRideId] = useState('');
  const [matches, setMatches] = useState([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const res = await fetch(`${API}/dashboard`);
      if (res.ok) {
        setDashboard(await res.json());
      }
    } catch (error) {
      console.error(error);
    }
  };

  const createRide = async (e) => {
    e.preventDefault();
    const payload = {
      driver_id: Number(rideForm.driver_id) || Math.floor(Math.random() * 900) + 100,
      origin: { lat: Number(rideForm.origin.lat), lon: Number(rideForm.origin.lon) },
      destination: { lat: Number(rideForm.destination.lat), lon: Number(rideForm.destination.lon) },
      departure_time: rideForm.departure_time ? new Date(rideForm.departure_time).toISOString() : new Date(Date.now() + 86400000).toISOString(),
      available_seats: Number(rideForm.available_seats),
      price_per_km: Number(rideForm.price_per_km),
    };

    const res = await fetch(`${API}/rides`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (res.ok) {
      setRideId(data.ride_id);
      setMessage(`Ride created with ID ${data.ride_id}`);
      await loadDashboard();
    } else {
      setMessage(data.error || 'Failed to create ride');
    }
  };

  const createRequest = async (e) => {
    e.preventDefault();
    const payload = {
      passenger_id: Number(requestForm.passenger_id) || Math.floor(Math.random() * 900) + 100,
      pickup: { lat: Number(requestForm.pickup.lat), lon: Number(requestForm.pickup.lon) },
      dropoff: { lat: Number(requestForm.dropoff.lat), lon: Number(requestForm.dropoff.lon) },
      requested_time: requestForm.requested_time ? new Date(requestForm.requested_time).toISOString() : new Date(Date.now() + 86400000).toISOString(),
      passengers: Number(requestForm.passengers),
    };

    const res = await fetch(`${API}/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (res.ok) {
      setRequestId(data.request_id);
      setMessage(`Request created with ID ${data.request_id}`);
      await loadDashboard();
    } else {
      setMessage(data.error || 'Failed to create request');
    }
  };

  const findMatches = async () => {
    if (!requestId) {
      setMessage('Enter a request ID to find matches');
      return;
    }

    const res = await fetch(`${API}/requests/${requestId}/matches`);
    const data = await res.json();
    if (res.ok) {
      setMatches(data.matches || []);
      setMessage(`${data.matches.length} match(es) found`);
    } else {
      setMessage(data.error || 'Unable to find matches');
    }
  };

  const addPassenger = async () => {
    if (!rideId || !requestId) {
      setMessage('Specify both ride ID and request ID');
      return;
    }

    const res = await fetch(`${API}/rides/${rideId}/add-passenger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: Number(requestId) }),
    });

    const data = await res.json();
    if (res.ok) {
      setMessage(data.success ? 'Passenger assigned successfully' : 'Passenger could not be added');
      await loadDashboard();
    } else {
      setMessage(data.error || 'Unable to assign passenger');
    }
  };

  const startRoute = () => {
    // start live simulation for the selected ride
    const id = dashboard?.activeRoute?.ride_id || rideId;
    if (!id) {
      setMessage('No ride selected to start live tracking');
      return;
    }
    fetch(`/api/rides/${id}/start-live`, { method: 'POST' }).then(async (r) => {
      const data = await r.json();
      if (r.ok && data.started) {
        setMessage('Route started. Live tracking is now active.');
      } else {
        setMessage(data.reason || data.error || 'Failed to start live tracking');
      }
    }).catch(() => setMessage('Failed to start live tracking'));
  };

  return (
    <div className="dashboardPage">
      <div className="pageHeader">
        <div>
          <p className="eyebrow">Route Map</p>
          <h1>Live Tracking Dashboard</h1>
          <p className="pageIntro">Monitor route status, matched passengers, and route matching logic in one premium view.</p>
        </div>
        <div className="statusChip live">Live Tracking</div>
      </div>

      {message && <div className="toastMessage">{message}</div>}

      <div className="heroCard">
        <div className="mapPanel">
          <div className="mapHeader">
            <div>
              <p className="mapLabel">Route Map</p>
              <h2>Harbor View → Airport Terminal 2</h2>
            </div>
            <button className="iconButton">Live</button>
          </div>
          <Map origin={dashboard?.activeRoute?.origin} destination={dashboard?.activeRoute?.destination} rideId={dashboard?.activeRoute?.ride_id || rideId} />
          <div className="mapActions">
            <button className="circleButton">+</button>
            <button className="circleButton">−</button>
            <button className="circleButton arrow">⇨</button>
          </div>
        </div>

        <div className="routeCard">
          <div className="routeHeader">
            <div>
              <p className="sectionLabel">Active Route</p>
              <h2>Pickup & Drop-off</h2>
            </div>
            <button className="textButton">Edit</button>
          </div>

          <div className="routeStops">
            <div className="routeStop">
              <span className="dot blue" />
              <div>
                <small>Pickup</small>
                <strong>{dashboard?.activeRoute?.pickup || 'Central Station, Downtown'}</strong>
              </div>
            </div>
            <div className="routeStop">
              <span className="dot purple" />
              <div>
                <small>Drop-off</small>
                <strong>{dashboard?.activeRoute?.dropoff || 'Airport Terminal 2, Gate B'}</strong>
              </div>
            </div>
          </div>

          <div className="routeStats">
            <div className="routeStat">
              <strong>{dashboard?.activeRoute?.distance_km ?? '18.4'} km</strong>
              <span>Distance</span>
            </div>
            <div className="routeStat">
              <strong>{dashboard?.activeRoute?.eta_minutes ?? '32'} min</strong>
              <span>ETA</span>
            </div>
            <div className="routeStat">
              <strong>{dashboard?.activeRoute?.seats_available ?? '3'} seats</strong>
              <span>Available</span>
            </div>
          </div>
        </div>
      </div>

      <div className="gridColumns twoColumns">
        <div className="compactCard workflowCard">
          <div className="cardTitle">Workflows</div>
          <div className="workflowGrid">
            <div className="workflowTile">
              <span className="tileIcon">👤</span>
              <div>
                <strong>Driver</strong>
                <p>Publish route, set seats & ETA via Google Routes API.</p>
              </div>
            </div>
            <div className="workflowTile">
              <span className="tileIcon">🧑‍🤝‍🧑</span>
              <div>
                <strong>Passenger</strong>
                <p>Enter stops — matched to nearby encoded polylines.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="engineCard">
          <div className="cardTitle">Route Matching Engine</div>
          <ol className="engineSteps">
            <li>Decode driver&apos;s encoded polyline into GPS coords.</li>
            <li>Min. distance from passenger stops to route line.</li>
            <li>Verify pickup occurs before drop-off on route.</li>
            <li>Confirm available seats, accept & notify driver.</li>
          </ol>
        </div>
      </div>

      <div className="gridColumns twoColumns">
        <div className="passengersCard">
          <div className="cardTitleRow">
            <div>
              <p className="sectionLabel">Matched Passengers</p>
              <h2>{dashboard?.matchedPassengers?.length ?? 0} matched</h2>
            </div>
            <span className="pill">{dashboard?.activeRoute?.seats_available ?? 3} / 3 seats</span>
          </div>
          <div className="passengerList">
            {(dashboard?.matchedPassengers || []).map((passenger) => (
              <div key={passenger.id} className="passengerRow">
                <div className="passengerMeta">
                  <span className="avatar">{passenger.name.split(' ').map((part) => part[0]).join('')}</span>
                  <div>
                    <strong>{passenger.name}</strong>
                    <span>{passenger.route}</span>
                  </div>
                </div>
                <span className={`statusBadge ${passenger.status === 'confirmed' ? 'confirmed' : 'waiting'}`}>
                  {passenger.status === 'confirmed' ? 'Confirmed' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="apisCard">
          <div className="cardTitle">Google Cloud APIs</div>
          <div className="apiBadgeGrid">
            <span className="apiBadge blue">Maps SDK</span>
            <span className="apiBadge green">Places API</span>
            <span className="apiBadge yellow">Directions API</span>
            <span className="apiBadge red">Distance Matrix</span>
            <span className="apiBadge purple">Geocoding API</span>
            <span className="apiBadge teal">Routes API</span>
          </div>
        </div>
      </div>

      <div className="gridColumns twoColumns">
        <div className="trackingCard">
          <div className="cardTitle">Live Tracking</div>
          <p>WebSocket sync every {dashboard?.liveTracking?.refresh_seconds ?? 5} seconds.</p>
          <div className="trackingStatusRow">
            <span className="statusPoint online" />
            <div>
              <strong>{dashboard?.liveTracking?.enabled ? 'ON' : 'OFF'}</strong>
              <span>{dashboard?.liveTracking?.source ?? 'WebSocket'}</span>
            </div>
          </div>
          <div className="trackingFeatureGrid">
            <div className="featureTile">Firebase</div>
            <div className="featureTile">WebSocket</div>
            <div className="featureTile">ETA</div>
          </div>
        </div>

        <div className="adminCard">
          <div className="cardTitleRow">
            <div>
              <p className="sectionLabel">API Controls</p>
              <h2>Driver / Request setup</h2>
            </div>
          </div>

          <form className="formGrid" onSubmit={createRide}>
            <div className="formGroup">
              <label>Driver ID</label>
              <input className="input" value={rideForm.driver_id} onChange={(e) => setRideForm({ ...rideForm, driver_id: e.target.value })} placeholder="Driver ID" />
            </div>
            <div className="fieldRow">
              <div className="formGroup">
                <label>Origin lat</label>
                <input className="input" value={rideForm.origin.lat} onChange={(e) => setRideForm({ ...rideForm, origin: { ...rideForm.origin, lat: e.target.value } })} />
              </div>
              <div className="formGroup">
                <label>Origin lon</label>
                <input className="input" value={rideForm.origin.lon} onChange={(e) => setRideForm({ ...rideForm, origin: { ...rideForm.origin, lon: e.target.value } })} />
              </div>
            </div>
            <div className="fieldRow">
              <div className="formGroup">
                <label>Destination lat</label>
                <input className="input" value={rideForm.destination.lat} onChange={(e) => setRideForm({ ...rideForm, destination: { ...rideForm.destination, lat: e.target.value } })} />
              </div>
              <div className="formGroup">
                <label>Destination lon</label>
                <input className="input" value={rideForm.destination.lon} onChange={(e) => setRideForm({ ...rideForm, destination: { ...rideForm.destination, lon: e.target.value } })} />
              </div>
            </div>
            <button className="primaryButton" type="submit">Create Ride</button>
          </form>

          <form className="formGrid" onSubmit={createRequest}>
            <div className="formGroup">
              <label>Passenger ID</label>
              <input className="input" value={requestForm.passenger_id} onChange={(e) => setRequestForm({ ...requestForm, passenger_id: e.target.value })} placeholder="Passenger ID" />
            </div>
            <div className="fieldRow">
              <div className="formGroup">
                <label>Pickup lat</label>
                <input className="input" value={requestForm.pickup.lat} onChange={(e) => setRequestForm({ ...requestForm, pickup: { ...requestForm.pickup, lat: e.target.value } })} />
              </div>
              <div className="formGroup">
                <label>Pickup lon</label>
                <input className="input" value={requestForm.pickup.lon} onChange={(e) => setRequestForm({ ...requestForm, pickup: { ...requestForm.pickup, lon: e.target.value } })} />
              </div>
            </div>
            <div className="fieldRow">
              <div className="formGroup">
                <label>Dropoff lat</label>
                <input className="input" value={requestForm.dropoff.lat} onChange={(e) => setRequestForm({ ...requestForm, dropoff: { ...requestForm.dropoff, lat: e.target.value } })} />
              </div>
              <div className="formGroup">
                <label>Dropoff lon</label>
                <input className="input" value={requestForm.dropoff.lon} onChange={(e) => setRequestForm({ ...requestForm, dropoff: { ...requestForm.dropoff, lon: e.target.value } })} />
              </div>
            </div>
            <button className="secondaryButton" type="submit">Create Request</button>
          </form>

          <div className="assignRow">
            <input className="input" placeholder="Ride ID" value={rideId} onChange={(e) => setRideId(e.target.value)} />
            <input className="input" placeholder="Request ID" value={requestId} onChange={(e) => setRequestId(e.target.value)} />
            <button className="primaryButton" type="button" onClick={findMatches}>Find Matches</button>
            <button className="secondaryButton" type="button" onClick={addPassenger}>Add Passenger</button>
          </div>
        </div>
      </div>

      {matches.length > 0 && (
        <div className="matchesResult">
          <div className="cardTitle">🎯 Match Results ({matches.length} found)</div>
          {matches.map((m) => (
            <div key={m.ride_id} className="matchRow">
              <span>Ride #{m.ride_id}</span>
              <span>Driver {m.driver_id}</span>
              <span>{m.available_seats} seats</span>
              <button className="primaryButton" style={{padding:'4px 12px',fontSize:'0.8rem'}} onClick={() => { setRideId(String(m.ride_id)); setMessage(`Selected Ride #${m.ride_id}`); }}>Select</button>
            </div>
          ))}
        </div>
      )}

      <div className="callToActionRow">
        <button className="primaryButton startRouteButton" type="button" onClick={startRoute}>Start Route</button>
      </div>
    </div>
  );
}

export default App;
