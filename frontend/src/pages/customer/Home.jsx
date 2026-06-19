import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Search, ChevronRight, Star, Clock, Bike, Flame, MapPin, Navigation, HelpCircle } from 'lucide-react'; // 🌟 Added HelpCircle icon
import { restaurantAPI } from '../../api';
import useUserLocation from '../../hooks/useUserLocation';
import LocationPicker from '../../components/common/LocationPicker';

// Mapping cuisine values to vibrant stock photos
const CUISINE_IMAGES = {
   '': 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1000&auto=format&fit=crop&q=80',
  'Indian': 'https://images.unsplash.com/photo-1585938338392-50a59220d87a?w=1000&auto=format&fit=crop&q=80',
  'Pizza': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1000&auto=format&fit=crop&q=80',
  'Biryani': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=1000&auto=format&fit=crop&q=80',
  'Burger': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1000&auto=format&fit=crop&q=80',
  'Chinese': 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=1000&auto=format&fit=crop&q=80',
  'South Indian': 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=1000&auto=format&fit=crop&q=80',
  'Desserts': 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=1000&auto=format&fit=crop&q=80',
  'Mughlai': 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=1000&auto=format&fit=crop&q=80',
  'Seafood': 'https://images.unsplash.com/photo-1534080391025-a77af6688a9e?w=1000&auto=format&fit=crop&q=80',
  'Gujarati': 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=1000&auto=format&fit=crop&q=80',
  'Continental': 'https://images.unsplash.com/photo-1544025162-d76694265947?w=1000&auto=format&fit=crop&q=80'
};

const CUISINE_FILTERS = [
  { label: '🍽️ All',      value: '' },
  { label: '🍛 Indian',      value: 'Indian' },
  { label: '🍕 Pizza',       value: 'Pizza' },
  { label: '🍚 Biryani',     value: 'Biryani' },
  { label: '🍔 Burger',      value: 'Burger' },
  { label: '🥢 Chinese',     value: 'Chinese' },
  { label: '🥗 South Indian', value: 'South Indian' },
  { label: '🍰 Desserts',    value: 'Desserts' },
  { label: '🥘 Mughlai',     value: 'Mughlai' },
  { label: '🦞 Seafood',     value: 'Seafood' },
  { label: '🫙 Gujarati',   value: 'Gujarati' },
  { label: '🌮 Continental', value: 'Continental' },
];

function RestaurantCard({ r, isFirst }) {
  const fallbackPlaceholder = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&auto=format&fit=crop&q=60';

  const distanceText = r.distance_km != null
    ? r.distance_km < 1
      ? `${Math.round(r.distance_km * 1000)} m`
      : `${parseFloat(r.distance_km).toFixed(1)} km`
    : null;

  return (
    <Link 
      to={`/restaurants/${r.id}`} 
      {...(isFirst ? { 'data-tour': 'first-restaurant-card' } : {})} // 🌟 TARGET 5: Target point hook for first restaurant select routing
      className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all group cursor-pointer overflow-hidden block"
    >
      <div className="relative h-44 bg-gray-100 overflow-hidden">
        <img
          src={r.cover_url || fallbackPlaceholder}
          alt={r.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={(e) => { e.currentTarget.src = fallbackPlaceholder; }} 
          loading="lazy"
        />
        {!r.is_open && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="text-white font-semibold text-sm bg-black/60 px-3 py-1 rounded-full">Closed</span>
          </div>
        )}
        <div className="absolute top-3 right-3 bg-white rounded-lg px-2 py-1 text-xs font-bold text-yellow-600 flex items-center gap-1 shadow-sm">
          <Star size={11} fill="currentColor" />
          {parseFloat(r.avg_rating) > 0 ? parseFloat(r.avg_rating).toFixed(1) : 'New'}
        </div>
        {r.logo_url && (
          <img
            src={r.logo_url}
            alt=""
            className="absolute bottom-3 left-3 w-10 h-10 rounded-xl object-cover border-2 border-white shadow-md"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        )}
      </div>
      <div className="p-4">
        <h3 className="font-bold text-gray-900 truncate">{r.name}</h3>
        <p className="text-sm text-gray-500 mt-0.5 truncate">{r.cuisine_type}</p>
        <div className="flex items-center gap-3 mt-3 text-xs text-gray-500 flex-wrap">
          <span className="flex items-center gap-1"><Clock size={12}/>{r.avg_delivery_time} min</span>
          <span className="flex items-center gap-1">
            <Bike size={12}/>
            {parseFloat(r.delivery_fee) > 0 ? `₹${r.delivery_fee}` : 'Free'} delivery
          </span>
          {distanceText && (
            <span className="flex items-center gap-1 text-brand-500 font-medium">
              <MapPin size={11}/>{distanceText}
            </span>
          )}
        </div>
        {parseFloat(r.min_order_amount) > 0 && (
          <p className="text-xs text-gray-400 mt-1.5">Min order ₹{r.min_order_amount}</p>
        )}
      </div>
    </Link>
  );
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 space-y-3 animate-pulse">
      <div className="bg-gray-200 h-40 w-full rounded-xl" />
      <div className="space-y-2 px-1">
        <div className="bg-gray-200 h-5 w-3/4 rounded-md" />
        <div className="bg-gray-200 h-4 w-1/2 rounded-md" />
        <div className="bg-gray-200 h-3 w-full rounded-md mt-2" />
      </div>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [activeCuisine, setActiveCuisine] = useState('');

  const { location, loading: locLoading, requestGPS } = useUserLocation();

  const queryParams = {
    cuisine: activeCuisine || undefined,
    sort: location ? 'distance' : 'avg_rating',
    limit: 20,
    city: location?.city || undefined,
    ...(location?.lat && location?.lng ? { lat: location.lat, lng: location.lng, radius: 25 } : {}),
  };

  const { data, isLoading } = useQuery(
    ['restaurants', activeCuisine, location?.lat, location?.lng, location?.city],
    () => restaurantAPI.getAll(queryParams),
    {
      select: (res) => {
        const rootData = res?.data?.data;
        if (Array.isArray(rootData)) return { restaurants: rootData };
        return rootData;
      },
      keepPreviousData: false
    }
  );

  const { data: featured } = useQuery(
    ['featured', location?.lat, location?.lng, location?.city],
    () => restaurantAPI.getAll({
      sort: 'avg_rating',
      limit: 4,
      city: location?.city || undefined,
      ...(location?.lat && location?.lng ? { lat: location.lat, lng: location.lng, radius: 25 } : {}),
    }),
    {
      select: (res) => {
        const rootData = res?.data?.data;
        return Array.isArray(rootData) ? rootData : rootData?.restaurants || [];
      },
      staleTime: 5 * 60 * 1000
    }
  );

  const handleSearch = (e) => {
    e.preventDefault();
    if (search.trim()) navigate(`/restaurants?search=${encodeURIComponent(search.trim())}`);
  };

  // Explicit manual execution function to clear state and call global hook container
  const handleStartTourManual = () => {
    localStorage.removeItem('foodash_demo_seen');
    if (window.startFooDashDemoOnDemand) {
      window.startFooDashDemoOnDemand();
    }
  };

  const restaurants = data?.restaurants || [];
  const locationUsed = data?.location_used;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
      
      {/* Hero Header Area */}
      <div className="relative bg-neutral-900 rounded-3xl mt-6 overflow-hidden min-h-[300px] flex items-center shadow-lg">
        <div className="absolute inset-0 z-0">
          <img
            src={CUISINE_IMAGES[activeCuisine] || CUISINE_IMAGES['']}
            alt="Hero backdrop"
            className="w-full h-full object-cover opacity-35 transition-all duration-700 ease-out scale-100"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-brand-600 via-brand-500/80 to-transparent" />
        </div>

        <div className="relative z-10 max-w-lg px-6 py-10 sm:px-8 sm:py-12 text-left">
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <div className="flex items-center gap-2 text-orange-100 text-sm font-medium">
              <Flame size={16} className="animate-bounce text-orange-300" /> Hot deals available now
            </div>
            {/* 🌟 ON DEMAND ACTION LINK ELEMENT */}
            <button
              onClick={handleStartTourManual}
              className="flex items-center gap-1 text-xs font-semibold bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm px-2 py-1 rounded-full border border-white/10 transition-all cursor-pointer"
            >
              <HelpCircle size={12} /> Take a Tour 👋
            </button>
          </div>
          
          <h1 data-tour="logo" className="text-3xl sm:text-4xl font-extrabold text-white leading-tight">
            Food delivered<br />to your door 🚀
          </h1>

          <div className="flex items-center gap-3 mt-4 mb-5 flex-wrap">
            {/* 🌟 TARGET 2: Wrap Picker component layer block identifier */}
            <div data-tour="location-picker" className="inline-block">
              <LocationPicker />
            </div>
            {location?.source === 'ip' && (
              <button
                onClick={requestGPS}
                className="flex items-center gap-1.5 text-xs text-white/90 hover:text-white bg-white/20 hover:bg-white/30 backdrop-blur-sm px-2.5 py-1.5 rounded-lg transition-all"
              >
                <Navigation size={12} />
                Use precise location
              </button>
            )}
          </div>

          {/* 🌟 TARGET 3: Explicit search bar capture target container hook */}
          <form onSubmit={handleSearch} data-tour="search-bar" className="flex gap-2 sm:flex-row flex-col">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search restaurants or cuisines..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl text-sm focus:outline-none shadow-sm text-gray-800"
              />
            </div>
            <button
              type="submit"
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold px-6 py-3.5 rounded-xl transition-colors shadow-sm text-sm border border-brand-400"
            >
              Search
            </button>
          </form>
        </div>
      </div>

      {/* Geolocation Alert banner */}
      {!location && !locLoading && (
        <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-2xl">
          <div className="flex items-center gap-2">
            <MapPin size={18} className="text-amber-500 shrink-0" />
            <p className="text-sm text-amber-700 font-medium">
              Share your location to see restaurants near you.
            </p>
          </div>
          <button
            onClick={requestGPS}
            className="sm:ml-auto w-full sm:w-auto text-center text-sm font-semibold text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-4 py-2 rounded-xl transition-colors"
          >
            Enable location
          </button>
        </div>
      )}

      {/* Contextual dynamic geo feedback flagger */}
      {locationUsed && (
        <div className="mt-4 flex items-center gap-2 text-sm text-gray-500 bg-gray-100/50 p-2.5 rounded-xl w-fit">
          <MapPin size={14} className="text-brand-500"/>
          <span>
            Showing kitchens within <strong className="text-gray-700">{locationUsed.radius_km} km</strong> of{' '}
            <strong className="text-gray-700">{location?.city || 'your area'}</strong>
          </span>
        </div>
      )}

      {/* Filter Row */}
      {/* 🌟 TARGET 4: Target hook for cuisine selectors filter bar row container */}
      <div data-tour="cuisine-filters" className="flex gap-2 mt-6 overflow-x-auto pb-2 scrollbar-none">
        {CUISINE_FILTERS.map((c) => (
          <button
            key={c.value}
            onClick={() => setActiveCuisine(c.value)}
            className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all ${
              activeCuisine === c.value
                ? 'bg-brand-500 text-white shadow-sm shadow-brand-200'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-brand-300'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Top Rated Grid */}
      {!activeCuisine && featured && featured.length > 0 && (
        <section className="mt-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Star size={20} className="text-yellow-400" fill="currentColor"/>
              {location?.city ? `Top Rated in ${location.city}` : 'Top Rated Vendors'}
            </h2>
            <Link to="/restaurants" className="text-sm text-brand-500 font-semibold flex items-center gap-1 hover:gap-2 transition-all">
              See all <ChevronRight size={16}/>
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featured.map((r, idx) => (
              <RestaurantCard key={r.id} r={r} isFirst={idx === 0} />
            ))}
          </div>
        </section>
      )}

      {/* All Restaurants List */}
      <section className="mt-10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-gray-900">
            {activeCuisine
              ? `${CUISINE_FILTERS.find(c => c.value === activeCuisine)?.label?.split(' ').slice(1).join(' ') || activeCuisine}`
              : location?.city
                ? `Restaurants in ${location.city}`
                : 'All Kitchens'
            }
          </h2>
          <span className="text-sm text-gray-400 font-medium">{restaurants.length} kitchens open</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {isLoading
            ? Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i}/>)
            : restaurants.map((r, idx) => (
                // If there's no featured list, pass down the identifier to the first item of this grid
                <RestaurantCard key={r.id} r={r} isFirst={(!featured || featured.length === 0) && idx === 0} />
              ))
          }
        </div>

        {/* Empty States */}
        {!isLoading && restaurants.length === 0 && (
          <div className="text-center py-16 bg-white border border-gray-100 rounded-3xl mt-4 p-6">
            <p className="text-5xl mb-3">🍽️</p>
            <p className="text-gray-600 font-semibold text-lg">
              No eateries match this query {location?.city ? `in ${location.city}` : ''}
            </p>
            <p className="text-gray-400 text-sm mt-1 max-w-sm mx-auto">
              {location ? 'Try adjusting your item filters or switch your active region lookup context.' : 'Try choosing a different cuisine pill filter.'}
            </p>
            <div className="flex gap-3 justify-center mt-6">
              {activeCuisine && (
                <button onClick={() => setActiveCuisine('')} className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl border border-gray-200 transition-colors">
                  Clear active filters
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}