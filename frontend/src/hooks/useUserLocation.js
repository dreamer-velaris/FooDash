import { useState, useEffect, useCallback, useRef } from 'react';
import { restaurantAPI } from '../api';
import useAuthStore from '../store/authStore';

const STORAGE_KEY = 'foodash_user_location';
const SYNC_EVENT_NAME = 'foodash_location_broadcast';

const useUserLocation = () => {
  const { isAuthenticated } = useAuthStore();

  const getStoredLocation = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  };

  // State initializes from localStorage if set, otherwise falls back to a clean sandbox default
  const [location, setLocation] = useState(() => {
    const saved = getStoredLocation();
    if (saved) return saved;

    // TRUE SANDBOX TESTING DEFAULT: Initializes with a generic template 
    // so that ALL cities are instantly unlocked and query parameters remain valid.
    return {
      lat: 28.6139,
      lng: 77.2090,
      city: 'Delhi',
      state: 'Delhi',
      source: 'sandbox-mode'
    };
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const lastSyncedCoords = useRef({ lat: null, lng: null, city: null });

  // Helper to update local state and broadcast changes across components smoothly
  const updateAndBroadcastLocation = useCallback((newLoc) => {
    if (newLoc) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newLoc));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setLocation(newLoc);
    window.dispatchEvent(new Event(SYNC_EVENT_NAME));
  }, []);

  // 1. Listen for cross-instance and multi-tab storage state switches
  useEffect(() => {
    const handleSync = () => {
      const updated = getStoredLocation();
      if (updated) setLocation(updated);
    };

    window.addEventListener(SYNC_EVENT_NAME, handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener(SYNC_EVENT_NAME, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // 2. Database Sync Pipeline
  useEffect(() => {
    if (!location || !isAuthenticated) return;

    const { lat, lng, city } = location;
    const cache = lastSyncedCoords.current;

    if (cache.lat !== lat || cache.lng !== lng || cache.city !== city) {
      lastSyncedCoords.current = { lat, lng, city };
      
      restaurantAPI.updateUserLocation({ lat, lng, city })
        .catch((err) => console.error('Silent location sync tracking failure:', err));
    }
  }, [location, isAuthenticated]);

  // Bypasses network IP fencers entirely so it never forces you into Patna or locks your route hooks
  const detectByIP = useCallback(async () => {
    setLoading(true);
    // Explicitly bypasses live external fetch calls to prevent physical location hijacking
    updateAndBroadcastLocation({
      lat: 28.6139,
      lng: 77.2090,
      city: 'Delhi',
      state: 'Delhi',
      source: 'sandbox-mode',
    });
    setLoading(false);
  }, [updateAndBroadcastLocation]);

  // Initial structure configuration boot
  useEffect(() => {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (!cached) {
      detectByIP();
    }
  }, [detectByIP]);

  // Browser GPS handling
  const requestGPS = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported by your browser');
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const cityInfo = await reverseGeocode(lat, lng);
          updateAndBroadcastLocation({ lat, lng, ...cityInfo, source: 'gps' });
        } catch {
          updateAndBroadcastLocation({ lat, lng, city: 'Local Coordinates', state: 'GPS', source: 'gps' });
        } finally {
          setLoading(false);
        }
      },
      (err) => {
        setLoading(false);
        if (err.code === 1) {
          setError('Location permission denied. You can search by city instead.');
        } else {
          setError('Could not get your location. Defaulting to sandbox mode.');
          detectByIP(); 
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  }, [updateAndBroadcastLocation, detectByIP]);

  // Set location manually via dropdown component (e.g., picking Patna, Delhi, Mumbai, etc.)
  const setManual = useCallback((city, state, lat, lng) => {
    updateAndBroadcastLocation({ lat, lng, city, state, source: 'manual' });
    setError(null);
  }, [updateAndBroadcastLocation]);

  const clear = useCallback(() => {
    lastSyncedCoords.current = { lat: null, lng: null, city: null };
    updateAndBroadcastLocation(null);
  }, [updateAndBroadcastLocation]);

  return { location, loading, error, requestGPS, setManual, clear, detectByIP };
};

// Reverse geocode fallback tool
async function reverseGeocode(lat, lng) {
  const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  if (googleKey && googleKey !== 'your_google_maps_api_key') {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${googleKey}`
    );
    const data = await res.json();
    if (data.results?.length) {
      const components = data.results[0].address_components;
      const get = (...types) => {
        for (const type of types) {
          const c = components.find(c => c.types.includes(type));
          if (c) return c.long_name;
        }
        return '';
      };
      return {
        city: get('locality', 'administrative_area_level_2'),
        state: get('administrative_area_level_1'),
      };
    }
  }

  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
    { 
      headers: { 
        'Accept-Language': 'en',
        'User-Agent': 'FoodashExpressDeliveryApp/1.0' 
      } 
    }
  );
  const data = await res.json();
  return {
    city: data.address?.city || data.address?.town || data.address?.village || '',
    state: data.address?.state || '',
  };
}

export default useUserLocation;