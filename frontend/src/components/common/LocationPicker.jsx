import { useState, useRef, useEffect } from 'react';
import { MapPin, Navigation, Search, ChevronDown, X, Loader } from 'lucide-react';
import useUserLocation from '../../hooks/useUserLocation';

// Popular Indian cities for quick selection
const POPULAR_CITIES = [
  { city: 'Delhi',         state: 'Delhi',          lat: 28.6139, lng: 77.2090 },
  { city: 'Mumbai',        state: 'Maharashtra',    lat: 19.0760, lng: 72.8777 },
  { city: 'Bangalore',     state: 'Karnataka',      lat: 12.9716, lng: 77.5946 },
  { city: 'Hyderabad',     state: 'Telangana',      lat: 17.3850, lng: 78.4867 },
  { city: 'Chennai',       state: 'Tamil Nadu',     lat: 13.0827, lng: 80.2707 },
  { city: 'Kolkata',       state: 'West Bengal',    lat: 22.5726, lng: 88.3639 },
  { city: 'Pune',          state: 'Maharashtra',    lat: 18.5204, lng: 73.8567 },
  { city: 'Ahmedabad',     state: 'Gujarat',        lat: 23.0225, lng: 72.5714 },
  { city: 'Jaipur',        state: 'Rajasthan',      lat: 26.9124, lng: 75.7873 },
  { city: 'Patna',         state: 'Bihar',          lat: 25.5941, lng: 85.1376 },
  { city: 'Lucknow',       state: 'Uttar Pradesh',  lat: 26.8467, lng: 80.9462 },
  { city: 'Chandigarh',    state: 'Punjab',         lat: 30.7333, lng: 76.7794 },
  { city: 'Bhopal',        state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  { city: 'Kochi',         state: 'Kerala',         lat: 9.9312,  lng: 76.2673 },
  { city: 'Surat',         state: 'Gujarat',        lat: 21.1702, lng: 72.8311 },
  { city: 'Indore',        state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  { city: 'Bhubaneswar',   state: 'Odisha',         lat: 20.2961, lng: 85.8245 },
  { city: 'Guwahati',      state: 'Assam',          lat: 26.1158, lng: 91.7086 },
  { city: 'Vizag',         state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  { city: 'Ranchi',        state: 'Jharkhand',      lat: 23.3441, lng: 85.3096 },
  { city: 'Varanasi',      state: 'Uttar Pradesh',  lat: 25.3176, lng: 82.9739 },
  { city: 'Gurgaon',       state: 'Haryana',        lat: 28.4595, lng: 77.0266 }
];

export default function LocationPicker({ compact = false }) {
  const { location, loading, error, requestGPS, setManual } = useUserLocation();
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const panelRef = useRef(null);

  // Close on outside click or pressing Escape key
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Keep dropdown open while resolving geolocation, close automatically on successful data sync
  useEffect(() => {
    if (location && !loading) {
      setOpen(false);
    }
  }, [location, loading]);

  const filteredCities = POPULAR_CITIES.filter(c =>
    c.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.state.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectCity = (c) => {
    setManual(c.city, c.state, c.lat, c.lng);
    setOpen(false);
    setSearchQuery('');
  };

  const handleGPS = () => {
    requestGPS();
    // Removed prompt setOpen(false) to allow loader UI status feedback inside the open card
  };

  const displayCity = location?.city || 'Select location';

  return (
    <div className="relative" ref={panelRef}>
      {compact ? (
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-brand-500 transition-colors"
        >
          <MapPin size={14} className="text-brand-500" />
          <span className="font-medium max-w-[120px] truncate">{displayCity}</span>
          <ChevronDown size={12} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 bg-white/20 hover:bg-white/30 border border-white/30 text-white px-4 py-2.5 rounded-xl transition-all"
        >
          {loading ? <Loader size={15} className="animate-spin" /> : <MapPin size={15} />}
          <span className="text-sm font-semibold max-w-[160px] truncate">{displayCity}</span>
          <ChevronDown size={13} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      )}

      {open && (
        <div className={`absolute left-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 overflow-hidden animate-slide-up ${compact ? 'w-72' : 'w-80'}`}>
          <CityPanel
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filteredCities={filteredCities}
            onSelectCity={handleSelectCity}
            onGPS={handleGPS}
            loading={loading}
            currentCity={location?.city}
            error={error}
          />
        </div>
      )}
    </div>
  );
}

function CityPanel({ searchQuery, setSearchQuery, filteredCities, onSelectCity, onGPS, loading, currentCity, error }) {
  return (
    <>
      {/* Header Context */}
      <div className="p-4 border-b border-gray-100">
        <p className="text-sm font-bold text-gray-900 mb-3">Choose your location</p>

        {/* GPS tracking engagement control trigger */}
        <button
          onClick={onGPS}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-brand-50 hover:bg-brand-100 disabled:bg-gray-50 disabled:text-gray-400 text-brand-600 rounded-xl text-sm font-medium transition-colors mb-3"
        >
          {loading ? <Loader size={15} className="animate-spin" /> : <Navigation size={15} />}
          {loading ? 'Detecting location...' : 'Use my current location'}
        </button>

        {/* Local Error Feedback Indicator */}
        {error && (
          <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg mb-3 border border-red-100">
            {error}
          </p>
        )}

        {/* Search Layout Inputs */}
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search city..."
            className="w-full pl-8 pr-8 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400"
            autoFocus
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Populated Cities Scroller */}
      <div className="max-h-60 overflow-y-auto py-2">
        {filteredCities.length === 0 ? (
          <p className="text-center text-sm text-gray-400 py-6">No cities found</p>
        ) : (
          filteredCities.map((c) => {
            const isSelected = currentCity?.toLowerCase() === c.city.toLowerCase();
            return (
              <button
                key={c.city}
                onClick={() => onSelectCity(c)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50 transition-colors ${
                  isSelected ? 'bg-brand-50/60' : ''
                }`}
              >
                <MapPin size={13} className={isSelected ? 'text-brand-500' : 'text-gray-300'} />
                <div>
                  <p className={`text-sm font-medium ${isSelected ? 'text-brand-600 font-semibold' : 'text-gray-800'}`}>
                    {c.city}
                  </p>
                  <p className="text-xs text-gray-400">{c.state}</p>
                </div>
                {isSelected && (
                  <span className="ml-auto text-xs text-brand-500 font-medium bg-brand-100/50 px-2 py-0.5 rounded-full">
                    Active
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}