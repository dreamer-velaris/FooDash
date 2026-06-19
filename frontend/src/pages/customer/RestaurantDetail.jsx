import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Star, Clock, Bike, Minus, Plus, MapPin, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { restaurantAPI, menuAPI } from '../../api';
import useCartStore from '../../store/cartStore';
import useAuthStore from '../../store/authStore';

// STEP 9 & 10 IMPORTS
import ItemCustomizationModal from '../../components/customer/ItemCustomizationModal';
import { PriceComparisonBadge, PriceComparisonRow } from '../../components/customer/PriceComparison';

// ── RESTORED MENU ITEM CARD ──────────────────────────────────────────────────
function MenuItem({ item, restaurantId, restaurantName, deliveryFee, onCustomizationTrigger }) {
  const { addItem, items } = useCartStore();
  const { isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  // Track if this base item (or its customized variant) is in the cart
  const cartItem = items.find(
    (i) => i.id === item.id || i.id === `${item.id}-${items.find(cartI => cartI.name.startsWith(item.name))?.variantSize}`
  );

  const handleAddClick = () => {
    if (!isAuthenticated) { 
      toast.error('Please login to add items'); 
      navigate('/login'); 
      return; 
    }
    // Route through the customization checker engine
    onCustomizationTrigger(item);
  };

  const handleRemove = () => {
    const targetedId = items.find(i => i.id.toString().startsWith(item.id.toString()))?.id || item.id;
    if (targetedId) useCartStore.getState().removeItem(targetedId);
  };

  return (
    <div className="flex gap-4 py-4 border-b border-gray-100 last:border-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          {item.is_veg !== null && (
            <div className={`w-4 h-4 border-2 rounded-sm flex items-center justify-center flex-shrink-0 ${item.is_veg ? 'border-green-500' : 'border-red-500'}`}>
              <div className={`w-2 h-2 rounded-full ${item.is_veg ? 'bg-green-500' : 'bg-red-500'}`} />
            </div>
          )}
          <h4 className="font-semibold text-gray-900 text-sm">{item.name}</h4>
          {item.is_featured && <span className="text-xs bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-medium">Popular</span>}
        </div>
        {item.description && <p className="text-xs text-gray-500 line-clamp-2">{item.description}</p>}
        
        <div className="flex flex-col gap-1 mt-2">
          <div className="flex items-center gap-3">
            <span className="font-bold text-gray-900">₹{item.price}</span>
            {item.prep_time && <span className="text-xs text-gray-400 flex items-center gap-1"><Clock size={11} />{item.prep_time} min</span>}
          </div>
          
          <div className="tour-item-price-row">
            {/* STEP 10: Price Comparison Row inside card */}
            <PriceComparisonRow itemId={item.id} ourPrice={item.price} />
          </div>
        </div>
      </div>

      {/* Image + Add/Remove controls container */}
      <div className="relative flex-shrink-0">
        <div className="w-24 h-24 rounded-xl bg-gray-100 overflow-hidden">
          {item.image_url
            ? <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-3xl">🍽️</div>
          }
        </div>
        {cartItem ? (
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-brand-500 rounded-full px-2 py-1 shadow-lg z-10">
            <button onClick={handleRemove} className="text-white hover:text-orange-200"><Minus size={14} /></button>
            <span className="text-white font-bold text-sm w-4 text-center">{cartItem.quantity}</span>
            <button onClick={handleAddClick} className="text-white hover:text-orange-200"><Plus size={14} /></button>
          </div>
        ) : (
          /* 🌟 FIXED: Added target attribute data-tour="first-menu-item-add" */
          <button
            onClick={handleAddClick}
            data-tour="first-menu-item-add"
            className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-white border-2 border-brand-500 text-brand-500 rounded-full w-8 h-8 flex items-center justify-center font-bold shadow-lg hover:bg-brand-500 hover:text-white transition-all z-10 tour-add-btn cursor-pointer"
          >
            <Plus size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

// ── RESTORED MAIN COMPONENT ──────────────────────────────────────────────────
export default function RestaurantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState(null);
  
  // STEP 9 STATE
  const [customizingItem, setCustomizingItem] = useState(null);

  // RESTORED STORE HOOKS
  const { addItem } = useCartStore();
  const cartCount = useCartStore((s) => s.getItemCount());
  const cartTotal = useCartStore((s) => s.getSubtotal());
  const cartRestaurantId = useCartStore((s) => s.restaurantId);

  const { data, isLoading } = useQuery(
    ['restaurant', id],
    () => restaurantAPI.getOne(id),
    { select: (res) => res.data.data, onSuccess: (d) => setActiveCategory(d.menu?.[0]?.id) }
  );

  const handleAddItem = async (item) => {
    try {
      const fullRestaurantContext = {
        id: restaurant.id,
        name: restaurant.name,
        delivery_fee: restaurant.delivery_fee,
        latitude: Number(restaurant.latitude || restaurant.lat),
        longitude: Number(restaurant.longitude || restaurant.lng),
      };

      if (typeof useCartStore.getState().setRestaurant === 'function') {
        useCartStore.getState().setRestaurant(fullRestaurantContext);
      }

      const res = await menuAPI.getItemOptions(item.id);
      if (res?.data?.data?.length > 0) {
        setCustomizingItem(item);
      } else {
        const result = addItem(item, [], 1, restaurant.id, restaurant.name, restaurant.delivery_fee);
        if (result === 'switched') {
          toast('Cart cleared — new restaurant added', { icon: '🔄' });
        } else {
          toast.success(`${item.name} added!`, { duration: 1500 });
        }
      }
    } catch (err) {
      console.error(err);
      if (typeof useCartStore.getState().setRestaurant === 'function') {
        useCartStore.getState().setRestaurant({
          id: restaurant.id,
          name: restaurant.name,
          delivery_fee: restaurant.delivery_fee,
          latitude: Number(restaurant.latitude || restaurant.lat || 0),
          longitude: Number(restaurant.longitude || restaurant.lng || 0),
        });
      }
      addItem(item, [], 1, restaurant.id, restaurant.name, restaurant.delivery_fee);
    }
  };

  if (isLoading) return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
      <div className="bg-gray-200 h-64 w-full rounded-2xl animate-pulse" />
      <div className="bg-gray-200 h-8 w-64 rounded-md animate-pulse" />
      <div className="bg-gray-200 h-4 w-48 rounded-md animate-pulse" />
    </div>
  );

  if (!data) return <div className="text-center py-20 text-gray-500">Restaurant not found</div>;

  const { restaurant, menu } = data;

  return (
    <div className="max-w-5xl mx-auto px-4 pb-24">
      {/* Cover image */}
      <div className="relative h-56 sm:h-72 bg-gray-200 rounded-2xl mt-6 overflow-hidden">
        {restaurant.cover_url
          ? <img src={restaurant.cover_url} alt={restaurant.name} className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-brand-100 to-orange-200 text-8xl">🍽️</div>
        }
      </div>

      {/* Restaurant info */}
      <div className="mt-6 flex gap-4">
        {restaurant.logo_url && (
          <img src={restaurant.logo_url} alt="" className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-md -mt-10 flex-shrink-0" />
        )}
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-gray-900">{restaurant.name}</h1>
          
          {/* STEP 10: Price Comparison Badge under Title */}
          <div className="mt-1" id="tour-restaurant-badge">
            <PriceComparisonBadge restaurantId={restaurant.id} />
          </div>

          <p className="text-gray-500 text-sm mt-1">{restaurant.cuisine_type}</p>
          <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-gray-600">
            <span className="flex items-center gap-1 font-semibold text-yellow-600">
              <Star size={14} fill="currentColor" />
              {restaurant.avg_rating > 0 ? `${restaurant.avg_rating} (${restaurant.total_ratings})` : 'New'}
            </span>
            <span className="flex items-center gap-1"><Clock size={14} />{restaurant.avg_delivery_time} mins</span>
            <span className="flex items-center gap-1"><Bike size={14} />{restaurant.delivery_fee > 0 ? `₹${restaurant.delivery_fee}` : 'Free delivery'}</span>
            <span className="flex items-center gap-1"><MapPin size={14} />{restaurant.city}</span>
          </div>
          {restaurant.description && <p className="text-sm text-gray-500 mt-2">{restaurant.description}</p>}
        </div>
      </div>

      {/* Menu Area */}
      <div className="mt-8 flex gap-6">
        {/* Category sidebar */}
        {menu?.length > 1 && (
          <div className="hidden md:block w-40 flex-shrink-0" id="tour-menu-sidebar">
            <div className="sticky top-24 space-y-1">
              {menu.map((cat) => cat.items.length > 0 && (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                    activeCategory === cat.id ? 'bg-brand-50 text-brand-600' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {cat.name}
                  <span className="text-xs text-gray-400 ml-1">({cat.items.length})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Menu items grid */}
        <div className="flex-1 space-y-8">
          {menu?.map((cat) => cat.items.length > 0 && (
            <div key={cat.id} id={`cat-${cat.id}`}>
              <h3 className="font-bold text-gray-900 text-lg border-b-2 border-brand-100 pb-2 mb-2">
                {cat.name}
              </h3>
              <div>
                {cat.items.map((mItem) => (
                  <MenuItem
                    key={mItem.id}
                    item={mItem}
                    restaurantId={restaurant.id}
                    restaurantName={restaurant.name}
                    deliveryFee={restaurant.delivery_fee}
                    onCustomizationTrigger={handleAddItem}
                  />
                ))}
              </div>
            </div>
          ))}
          {(!menu || menu.length === 0) && (
            <div className="text-center py-12 text-gray-400">
              <p className="text-4xl mb-2">🍽️</p>
              <p>Menu not available yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Floating cart bar */}
      {cartCount > 0 && cartRestaurantId === restaurant.id && (
        /* 🌟 FIXED: Added target attribute data-tour="view-cart-bar" */
        <div 
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50" 
          id="tour-floating-cart"
          data-tour="view-cart-bar"
        >
          <button
            onClick={() => navigate('/checkout')}
            className="flex items-center gap-4 bg-brand-500 text-white px-6 py-4 rounded-2xl shadow-2xl shadow-brand-300 hover:bg-brand-600 transition-all cursor-pointer"
          >
            <div className="bg-brand-600 rounded-xl w-8 h-8 flex items-center justify-center font-bold text-sm">
              {cartCount}
            </div>
            <span className="font-semibold">View cart</span>
            <span className="font-bold ml-2">₹{cartTotal.toFixed(0)}</span>
          </button>
        </div>
      )}

      {/* STEP 9: ItemCustomizationModal Mount Point */}
      {customizingItem && (
        <ItemCustomizationModal
          item={customizingItem}
          onClose={() => setCustomizingItem(null)}
          onConfirm={(item, customizations, totalPrice, quantity) => {
            const result = addItem(
              { ...item, price: totalPrice / quantity }, 
              customizations, 
              quantity,
              restaurant.id,
              restaurant.name,
              restaurant.delivery_fee
            );
            if (result === 'switched') {
              toast('Cart cleared — new restaurant added', { icon: '🔄' });
            } else {
              toast.success(`${item.name} added with customizations!`, { duration: 1500 });
            }
            setCustomizingItem(null);
          }}
        />
      )}
    </div>
  );
}