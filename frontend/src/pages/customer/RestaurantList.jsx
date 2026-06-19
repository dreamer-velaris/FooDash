import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Search, Star, Clock, Bike, MapPin } from 'lucide-react';
import { restaurantAPI } from '../../api';
import useUserLocation from '../../hooks/useUserLocation';
import LocationPicker from '../../components/common/LocationPicker';

function RestaurantCard({ r, isFirst }) { // 🌟 Prop received
  // Graceful fallback image handler if cover_url is missing or breaks
  const globalPlaceholder = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&auto=format&fit=crop&q=60';
  const [imgSrc, setImgSrc] = useState(r.cover_url || globalPlaceholder);

  // Synchronize internal source state if backend data updates dynamically
  useEffect(() => {
    setImgSrc(r.cover_url || globalPlaceholder);
  }, [r.cover_url]);

  const distanceText = r.distance_km != null
    ? r.distance_km < 1
      ? `${Math.round(r.distance_km * 1000)} m away`
      : `${parseFloat(r.distance_km).toFixed(1)} km away`
    : null;

  return (
    <Link 
      to={`/restaurants/${r.id}`}
      {...(isFirst ? { 'data-tour': 'first-restaurant-card' } : {})} // 🌟 TARGET 5: Element hook for the tour layout
      className="card p-4 flex items-center gap-4 hover:shadow-md transition-shadow group bg-white border border-gray-100 rounded-2xl"
    >
      <div className="w-20 h-20 bg-gray-100 rounded-xl overflow-hidden flex-shrink-0 relative">
        <img 
          src={imgSrc} 
          alt={r.name} 
          className="w-full h-full object-cover group-hover:scale-102 transition-transform" 
          onError={() => setImgSrc(globalPlaceholder)}
          loading="lazy"
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 truncate group-hover:text-brand-500 transition-colors">{r.name}</h3>
            <p className="text-sm text-gray-500 truncate">{r.cuisine_type} · {r.city}</p>
          </div>
          <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${
            r.is_open ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
          }`}>
            {r.is_open ? 'Open' : 'Closed'}
          </span>
        </div>
        <div className="flex items-center gap-3 mt-2 text-xs text-gray-500 flex-wrap">
          <span className="flex items-center gap-1 text-yellow-600 font-semibold">
            <Star size={11} fill="currentColor"/>
            {parseFloat(r.avg_rating) > 0 ? parseFloat(r.avg_rating).toFixed(1) : 'New'}
          </span>
          <span className="flex items-center gap-1"><Clock size={11}/>{r.avg_delivery_time} min</span>
          <span className="flex items-center gap-1">
            <Bike size={11}/>{parseFloat(r.delivery_fee) > 0 ? `₹${r.delivery_fee}` : 'Free'}
          </span>
          {distanceText && (
            <span className="flex items-center gap-1 text-brand-500 font-semibold bg-orange-50/60 px-1.5 py-0.5 rounded">
              <MapPin size={11}/>{distanceText}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function RestaurantList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const { location } = useUserLocation();
  
  // Safe initial state evaluation: if geolocation coordinates aren't ready, default to standard rating sort
  const [sort, setSort] = useState(() => location ? 'distance' : 'avg_rating');

  // Sync state fallback layer if location changes or gets dropped mid-session
  useEffect(() => {
    if (!location && sort === 'distance') {
      setSort('avg_rating');
    } else if (location && sort === 'avg_rating' && !searchParams.get('search')) {
      // Opt-in naturally to nearby search sorting if location loads up cleanly
      setSort('distance');
    }
  }, [location]);

  const { data, isLoading } = useQuery(
    ['restaurant-list', search, sort, location?.lat, location?.lng, location?.city],
    () => restaurantAPI.getAll({
      search: search || undefined,
      sort,
      limit: 40,
      city: location?.city || undefined,
      ...(location?.lat && location?.lng
        ? { lat: location.lat, lng: location.lng, radius: 30 }
        : {}
      ),
    }),
    { 
      select: (res) => res?.data?.data, 
      keepPreviousData: true,
      staleTime: 30000 
    }
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchParams(search ? { search } : {});
    }, 400);
    return () => clearTimeout(t);
  }, [search, setSearchParams]);

  const restaurants = data?.restaurants || [];

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Restaurants</h1>
        <LocationPicker compact />
      </div>

      {/* Search Input field + Selection controls container block */}
      <div className="flex gap-3 mb-4 sm:flex-row flex-col">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, cuisine, or city..."
            className="input pl-10 w-full"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="input sm:max-w-[180px] w-full appearance-none bg-white cursor-pointer"
        >
          {location && <option value="distance">Nearest first</option>}
          <option value="avg_rating">Top Rated</option>
          <option value="delivery_fee">Delivery Fee</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>

      {/* Dynamic Location Banner Disclaimers */}
      {data?.location_used && location?.city && (
        <div className="text-sm text-gray-500 mb-4 flex items-center gap-1.5 bg-gray-50 border border-gray-100 p-2.5 rounded-xl w-fit">
          <MapPin size={13} className="text-brand-500 shrink-0"/>
          <span>
            Showing kitchens within <strong>{data.location_used.radius_km || 30} km</strong> of <strong className="text-gray-800">{location.city}</strong>
          </span>
        </div>
      )}

      {!isLoading && (
        <p className="text-sm text-gray-400 mb-4 font-medium">
          {restaurants.length} {restaurants.length === 1 ? 'restaurant found' : 'restaurants found'}
        </p>
      )}

      <div className="space-y-3">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-28 rounded-2xl animate-pulse bg-gray-100 border border-gray-50" />
            ))
          : restaurants.map((r, idx) => (
              <RestaurantCard key={r.id} r={r} isFirst={idx === 0} /> // 🌟 Updated to forward index
            ))
        }
        
        {!isLoading && !restaurants.length && (
          <div className="text-center py-16 bg-white border border-gray-100 rounded-3xl p-6">
            <p className="text-5xl mb-4">🔍</p>
            <p className="font-semibold text-gray-600 text-lg">No restaurants found</p>
            <p className="text-sm text-gray-400 mt-1 max-w-xs mx-auto">
              {location 
                ? 'Try dropping a pin in another neighborhood or updating your search text criteria.' 
                : 'We couldn’t find any matches. Double check your spelling or try another term.'}
            </p>
            <button 
              onClick={() => setSearch('')} 
              className="mt-5 px-4 py-2 text-sm font-medium text-brand-500 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors"
            >
              Clear search filter
            </button>
          </div>
        )}
      </div>
    </div>
  );
}