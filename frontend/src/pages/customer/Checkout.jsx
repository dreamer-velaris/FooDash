// frontend/src/pages/customer/Checkout.jsx
import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from 'react-query';
import { MapPin, Tag, ChevronRight, Loader, Map, Home } from 'lucide-react';
import toast from 'react-hot-toast';
import { loadStripe } from '@stripe/stripe-js';
import { Elements } from '@stripe/react-stripe-js';
import useCartStore from '../../store/cartStore';
import { orderAPI, userAPI, restaurantAPI } from '../../api';
import StripePaymentForm from '../../components/common/StripePaymentForm';

const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || 'pk_test_placeholder'
);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Leaflet map pin component ─────────────────────────────────────────────────
function DeliveryMapPin({ restaurantLat, restaurantLng, onLocationSelect }) {
  const mapRef       = useRef(null);
  const leafletMap   = useRef(null);
  const customerPin  = useRef(null);
  const [address, setAddress]   = useState('');
  const [geocoding, setGeocoding] = useState(false);

  const reverseGeocode = async (lat, lng) => {
    setGeocoding(true);
    try {
      const res  = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
        { headers: { 'Accept-Language': 'en', 'User-Agent': 'FooDash/1.0' } }
      );
      const data = await res.json();
      const addr = data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      setAddress(addr);
      
      onLocationSelect({ 
        lat, 
        lng, 
        address: addr,
        rawComponents: data.address || {}
      });
    } catch {
      const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      setAddress(fallback);
      onLocationSelect({ lat, lng, address: fallback, rawComponents: {} });
    } finally {
      setGeocoding(false);
    }
  };

  useEffect(() => {
    if (!restaurantLat || !restaurantLng) return;
    if (leafletMap.current) return;

    const initMap = () => {
      const L = window.L;
      if (!L || leafletMap.current) return;

      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = L.map(mapRef.current, {
        center: [restaurantLat, restaurantLng],
        zoom: 15,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const restaurantIcon = L.divIcon({
        html: `<div style="background:#f97316;color:#fff;width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:16px;">🍽</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        className: '',
      });
      L.marker([restaurantLat, restaurantLng], { icon: restaurantIcon, interactive: false }).addTo(map);

      const dropIcon = L.divIcon({
        html: `<div style="background:#16a34a;color:#fff;width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:16px;">📍</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        className: '',
      });

      const startLat = restaurantLat;
      const startLng = restaurantLng + 0.004;
      const pin = L.marker([startLat, startLng], { icon: dropIcon, draggable: true }).addTo(map);

      pin.bindPopup('📍 Your delivery location — drag me!').openPopup();
      pin.on('dragend', (e) => {
        const { lat, lng } = e.target.getLatLng();
        reverseGeocode(lat, lng);
      });

      map.on('click', (e) => {
        pin.setLatLng(e.latlng);
        reverseGeocode(e.latlng.lat, e.latlng.lng);
      });

      customerPin.current = pin;
      leafletMap.current = map;
      reverseGeocode(startLat, startLng);
    };

    if (!window.L) {
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      if (!document.getElementById('leaflet-js')) {
        const script = document.createElement('script');
        script.id = 'leaflet-js';
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.onload = () => initMap();
        document.head.appendChild(script);
      }
    } else {
      initMap();
    }

    return () => {
      if (leafletMap.current) {
        leafletMap.current.remove();
        leafletMap.current = null;
        customerPin.current = null;
      }
    };
  }, [restaurantLat, restaurantLng]);

  if (!restaurantLat || !restaurantLng) {
    return (
      <div className="h-64 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-400 text-sm border border-dashed border-gray-200">
        <div className="text-center">
          <Map size={32} className="mx-auto mb-2 opacity-40" />
          <p>Restaurant location unavailable</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={mapRef}
        className="w-full rounded-2xl border border-gray-200 overflow-hidden shadow-sm z-10"
        style={{ height: '320px' }}
      />
      <div className="flex items-start gap-2 p-3 bg-green-50 rounded-xl border border-green-100">
        <MapPin size={16} className="text-green-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          {geocoding ? (
            <span className="text-sm text-gray-400 flex items-center gap-1">
              <Loader size={12} className="animate-spin" /> Resolving location components...
            </span>
          ) : address ? (
            <p className="text-sm text-gray-700 leading-snug">{address}</p>
          ) : (
            <p className="text-sm text-gray-400">Drag the pin or tap the map to set your location</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Checkout form ─────────────────────────────────────────────────────────────
function CheckoutForm({
  loyalty, redeemPoints, setRedeemPoints,
  finalCalculatedTotal, deliveryFee,
  restaurantLat, restaurantLng,
}) {
  const navigate = useNavigate();
  const { items, restaurant, clearCart } = useCartStore();

  const [step,          setStep]          = useState('address');
  const [loading,       setLoading]       = useState(false);
  const [createdOrder,  setCreatedOrder]  = useState(null);
  const [coupon,        setCoupon]        = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [pinnedLocation, setPinnedLocation] = useState(null);
  
  const [aptSuite, setAptSuite] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');

  const handleSubmitOrder = async (e) => {
    e.preventDefault();

    if (!pinnedLocation?.lat || !pinnedLocation?.lng) {
      toast.error('Please select your delivery location using the interactive map.');
      return;
    }
    
    const restaurantId = restaurant?.id || items[0]?.restaurant_id;

    if (!restaurantId || !UUID_REGEX.test(String(restaurantId).trim())) {
      toast.error('Invalid restaurant context. Clear your cart and try again.');
      return;
    }
    if (!items?.length) {
      toast.error('Your cart is empty');
      return;
    }

    const formattedItems = items.map(i => ({
      menu_item_id: String(i.id || i.menu_item_id || '').trim(),
      quantity:     parseInt(i.quantity, 10) || 1,
      customizations: i.customizations || [],
      price:        Number((Number(i.subtotal) / Number(i.quantity)) || i.price || 0),
      subtotal:     Number(i.subtotal || Number(i.price) * Number(i.quantity))
    }));

    for (const fi of formattedItems) {
      if (!UUID_REGEX.test(fi.menu_item_id)) {
        toast.error('Invalid item in cart. Please clear cart and re-add items.');
        return;
      }
    }

    const addrData = pinnedLocation.rawComponents || {};
    const calculatedRoad = addrData.road || addrData.suburb || addrData.neighbourhood || addrData.amenity || 'Pinned Location';
    const finalAddressLine1 = aptSuite.trim() ? `${aptSuite.trim()}, ${calculatedRoad}` : calculatedRoad;
    const finalCity = addrData.city || addrData.town || addrData.village || addrData.county || 'New Delhi';
    const finalState = addrData.state || 'Delhi';
    const finalPostalCode = addrData.postcode || '110001';
    const safeLat = pinnedLocation?.lat ? Number(pinnedLocation.lat) : Number(restaurantLat);
    const safeLng = pinnedLocation?.lng ? Number(pinnedLocation.lng) : (Number(restaurantLng) + 0.004);

    const deliveryAddress = {
      address_line1: String(finalAddressLine1).substring(0, 255).trim(),
      address_line2: String(pinnedLocation.address || '').substring(0, 255).trim(),
      city:          String(finalCity).trim(),
      state:         String(finalState).trim(),
      postal_code:   String(finalPostalCode).replace(/\s+/g, '').trim(),
      latitude:      safeLat,
      longitude:     safeLng,
    };

    setLoading(true);
    try {
      const orderRes = await orderAPI.create({
        restaurant_id:        String(restaurantId).trim(),
        items:                formattedItems,
        delivery_address:     deliveryAddress,
        special_instructions: specialInstructions?.trim() || undefined,
        coupon_code:          coupon?.trim() || undefined,
        latitude:             safeLat,
        longitude:            safeLng,
        redeem_points:        redeemPoints,
      });

      const order = orderRes?.data?.data || orderRes?.data;
      if (!order?.id) throw new Error('Order creation error');

      setCreatedOrder(order);

      if (paymentMethod === 'cod') {
        clearCart();
        toast.success('Order placed successfully! 🎉');
        navigate(`/orders/${order.id}`);
      } else {
        setStep('payment');
      }
    } catch (err) {
      console.error('Order error:', err);
      if (err.response?.data?.errors?.length) {
        const msgs = err.response.data.errors.map(e => `${e.field}: ${e.message}`).join(' · ');
        toast.error(`Validation: ${msgs}`);
      } else {
        toast.error(err.response?.data?.message || err.message || 'Failed to create order');
      }
    } finally {
      setLoading(false);
    }
  };

  if (step === 'payment' && createdOrder) {
    return (
      <div className="space-y-4">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-gray-900">Complete Payment</h3>
            <span className="text-sm font-bold text-brand-500">₹{finalCalculatedTotal.toFixed(2)}</span>
          </div>
          <p className="text-sm text-gray-500 mb-4">Order #{createdOrder.order_number}</p>
          <Elements stripe={stripePromise}>
            <StripePaymentForm
              orderId={createdOrder.id}
              amount={finalCalculatedTotal}
              onSuccess={(orderId) => { clearCart(); navigate(`/payment-success/${orderId}`); }}
              onError={() => {}}
            />
          </Elements>
        </div>
        <button type="button" onClick={() => setStep('address')} className="btn-secondary w-full text-sm">
          ← Back to location map
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmitOrder} className="space-y-6">
      {/* ── Map Card ─────────────────────────────────────────────────────────── */}
      {/* 🌟 TOUR TARGET: Added data-tour="checkout-map" onto the main map card panel wrapper */}
      <div data-tour="checkout-map" className="card p-6">
        <h3 className="font-bold text-gray-900 flex items-center gap-2 mb-4">
          <Map size={18} className="text-brand-500" /> Confirm Delivery Location
        </h3>
        <p className="text-sm text-gray-500 mb-4">
          Drag the green 📍 pin or tap anywhere on the map to set your exact drop location.
          We use this pinpoint directly for live tracking.
        </p>
        <DeliveryMapPin
          restaurantLat={restaurantLat}
          restaurantLng={restaurantLng}
          onLocationSelect={setPinnedLocation}
        />
        {pinnedLocation && (
          <p className="text-xs text-green-600 font-medium mt-2">
            ✅ Location captured — address fields compiled behind the scenes!
          </p>
        )}
      </div>

      {/* ── Descriptive Specifics Card (Replaces redundant manual inputs) ─────── */}
      <div className="card p-6 space-y-4">
        <h3 className="font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
          <Home size={18} className="text-brand-500" /> Home / Office Specifics
        </h3>
        
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
            Apartment / Suite / Flat Number / Floor (Optional)
          </label>
          <input
            type="text"
            value={aptSuite}
            onChange={e => setAptSuite(e.target.value)}
            className="input text-sm px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl w-full focus:outline-none focus:border-brand-500"
            placeholder="e.g. Flat 4B, 3rd Floor"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
            Special Delivery Instructions
          </label>
          <textarea
            value={specialInstructions}
            onChange={e => setSpecialInstructions(e.target.value)}
            className="input text-sm px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl w-full resize-none"
            rows={2}
            placeholder="e.g. Drop at security gate, ring bell upon arrival..."
          />
        </div>
      </div>

      {/* ── Coupon ───────────────────────────────────────────────────────── */}
      <div className="card p-6">
        <h3 className="font-bold text-gray-900 flex items-center gap-2 mb-4">
          <Tag size={18} className="text-brand-500" /> Promo Code
        </h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={coupon}
            onChange={e => setCoupon(e.target.value.toUpperCase())}
            className="input flex-1"
            placeholder="Enter coupon code"
          />
          <button type="button" className="btn-secondary px-4 py-2 text-sm">Apply</button>
        </div>
      </div>

      {/* ── Loyalty redemption ────────────────────────────────────────────── */}
      {/* 🌟 TOUR TARGET: Added data-tour="loyalty-points-section" onto the conditionally rendered purple loyalty module */}
      {loyalty?.balance > 0 && (
        <div data-tour="loyalty-points-section" className="card p-6 border border-purple-100 bg-gradient-to-r from-purple-50/50 to-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-purple-950">Redeem Loyalty Points</p>
              <p className="text-xs text-purple-700 mt-0.5">
                {loyalty.balance} pts available = ₹{loyalty.rupee_value}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={loyalty.balance}
                value={redeemPoints}
                onChange={e => setRedeemPoints(Math.min(Number(e.target.value), loyalty.balance))}
                className="w-24 px-3 py-1.5 rounded-xl border border-purple-200 text-sm font-bold text-right focus:outline-none"
              />
              <span className="text-xs font-medium text-purple-600">pts</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Payment method ────────────────────────────────────────────────── */}
      {/* 🌟 TOUR TARGET: Added data-tour="payment-methods-box" to control user interaction instructions */}
      <div data-tour="payment-methods-box" className="card p-6">
        <h3 className="font-bold text-gray-900 mb-4">Payment Method</h3>
        <div className="space-y-3">
          {[
            { value: 'cod',   label: '💵 Cash on Delivery' },
            { value: 'card', label: '💳 Credit / Debit Card' },
          ].map(pm => (
            <label
              key={pm.value}
              className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                paymentMethod === pm.value
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                value={pm.value}
                checked={paymentMethod === pm.value}
                onChange={() => setPaymentMethod(pm.value)}
                className="text-brand-500"
              />
              <span className="font-medium text-sm">{pm.label}</span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        data-tour="place-order-button" // 👈 Added anchor target link here
        className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-base shadow-lg shadow-orange-200"
      >
        {loading ? (
          <><Loader size={18} className="animate-spin" /> Submitting order structural payload...</>
        ) : (
          <>Place Order · ₹{finalCalculatedTotal.toFixed(2)} <ChevronRight size={18} /></>
        )}
      </button>
    </form>
  );
}

// ── Page root ─────────────────────────────────────────────────────────────────
export default function Checkout() {
  const { items, restaurant } = useCartStore();
  const navigate = useNavigate();

  const { data: restaurantData } = useQuery(
    ['restaurant-detail', restaurant?.id],
    () => restaurantAPI.getById(restaurant.id).then(r => r.data.data ?? r.data),
    { enabled: !!restaurant?.id, staleTime: 60000 }
  );

  const { data: loyalty } = useQuery(
    'loyalty',
    () => userAPI.getLoyalty().then(r => r.data.data),
  );
  const [redeemPoints, setRedeemPoints] = useState(0);

  const subtotal        = items.reduce((s, i) => s + Number(i.subtotal ?? Number(i.price) * Number(i.quantity)), 0);
  const deliveryFee     = Number(restaurantData?.delivery_fee ?? restaurant?.delivery_fee ?? 0);
  const taxes           = subtotal * 0.05;
  const initialTotal    = subtotal + taxes + deliveryFee;

  const pointsCashValue = useMemo(() => {
    if (!loyalty?.balance || !loyalty?.rupee_value || redeemPoints <= 0) return 0;
    const rate = Number(loyalty.rupee_value) / Number(loyalty.balance);
    return redeemPoints * rate;
  }, [redeemPoints, loyalty]);

  const finalCalculatedTotal = Math.max(0, initialTotal - pointsCashValue);

  const restaurantLat = Number(
    restaurantData?.latitude || 
    restaurantData?.lat || 
    restaurantData?.restaurant_lat || 
    restaurant?.latitude || 
    restaurant?.restaurant_lat || 
    0
  );

  const restaurantLng = Number(
    restaurantData?.longitude || 
    restaurantData?.lng || 
    restaurantData?.restaurant_lng || 
    restaurant?.longitude || 
    restaurant?.restaurant_lng || 
    0
  );

  if (!items.length) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <p className="text-5xl mb-4">🛒</p>
        <h2 className="text-xl font-bold text-gray-900">Your cart is empty</h2>
        <button onClick={() => navigate('/')} className="btn-primary mt-6">
          Browse restaurants
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Checkout</h1>
      <div className="flex flex-col lg:flex-row gap-8">

        <div className="flex-1">
          <CheckoutForm
            loyalty={loyalty}
            redeemPoints={redeemPoints}
            setRedeemPoints={setRedeemPoints}
            finalCalculatedTotal={finalCalculatedTotal}
            deliveryFee={deliveryFee}
            restaurantLat={restaurantLat}
            restaurantLng={restaurantLng}
          />
        </div>

        {/* 🌟 TOUR TARGET: Added data-tour="checkout-summary-bill" to highlight final item pricing breakdown */}
        <div data-tour="checkout-summary-bill" className="lg:w-80">
          <div className="card p-6 sticky top-24 shadow-sm">
            <h3 className="font-bold text-gray-900 mb-1">Order Summary</h3>
            <p className="text-sm text-gray-500 mb-4">{restaurant?.name || 'Restaurant'}</p>

            <div className="space-y-2 mb-4">
              {items.map((item, idx) => (
                <div key={item.id || idx} className="flex justify-between text-sm">
                  <div className="flex-1 min-w-0 pr-2">
                    <span className="text-gray-700">{item.name} × {item.quantity}</span>
                    {item.customizations?.length > 0 && (
                      <p className="text-xs text-gray-400 mt-0.5 truncate">
                        {item.customizations.map(c => c.option).join(', ')}
                      </p>
                    )}
                  </div>
                  <span className="font-medium flex-shrink-0">
                    ₹{window.parseInt(item.subtotal ?? Number(item.price) * Number(item.quantity))}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-gray-100 pt-3 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Delivery fee</span>
                <span className={deliveryFee === 0 ? 'text-green-500 font-medium' : ''}>
                  {deliveryFee === 0 ? 'Free' : `₹${deliveryFee.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>GST (5%)</span>
                <span>₹{taxes.toFixed(2)}</span>
              </div>
              {pointsCashValue > 0 && (
                <div className="flex justify-between text-purple-600 font-medium">
                  <span>Points discount</span>
                  <span>-₹{pointsCashValue.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-900 text-base pt-2 border-t border-gray-100">
                <span>Total</span>
                <span>₹{finalCalculatedTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}