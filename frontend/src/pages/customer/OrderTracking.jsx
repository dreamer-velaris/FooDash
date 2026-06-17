// frontend/src/pages/customer/OrderTracking.jsx

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from 'react-query'; 
import { simulationAPI } from '../../api'; 
import {
  MapPin, Phone, Clock, CheckCircle2,
  Navigation, RefreshCw, ChefHat, Package,
  Bike, Home, MailCheck, Star
} from 'lucide-react';
import useSocket from '../../hooks/useSocket';
import DeliveryTrackingMap from '../../components/customer/DeliveryTrackingMap';

const STEPS = [
  { status: ['pending', 'confirmed'],         icon: CheckCircle2, label: 'Confirmed' },
  { status: ['preparing'],                    icon: ChefHat,      label: 'Preparing' },
  { status: ['ready_for_pickup'],              icon: Package,      label: 'Ready' },
  { status: ['picked_up', 'out_for_delivery'], icon: Bike,         label: 'On the Way' },
  { status: ['delivered'],                     icon: Home,         label: 'Delivered' },
];

const STATUS_ORDER = [
  'pending', 'confirmed', 'preparing',
  'ready_for_pickup', 'picked_up', 'out_for_delivery', 'delivered'
];

function stepDone(stepStatuses, currentStatus) {
  const stepMax = Math.max(...stepStatuses.map(s => STATUS_ORDER.indexOf(s)));
  return STATUS_ORDER.indexOf(currentStatus) >= stepMax;
}

export default function OrderTracking() {
  const { id, orderId } = useParams();
  const targetOrderId = id || orderId; 
  const socket = useSocket();
  const queryClient = useQueryClient();

  const [driverPos,  setDriverPos]  = useState(null);
  const [eta,        setEta]        = useState(null);
  const [progress,   setProgress]   = useState(0);
  const [simRunning, setSimRunning] = useState(false);
  const [arrived,    setArrived]    = useState(false);
  const [liveStatus, setLiveStatus] = useState(null);
  const [resending,  setResending]  = useState(false);
  const [resendMsg,  setResendMsg]  = useState('');
  const [userRating, setUserRating] = useState(0);

  // Keep a mutable reference of liveStatus to avoid breaking React Query caching memoization
  const liveStatusRef = useRef(null);
  useEffect(() => {
    liveStatusRef.current = liveStatus;
  }, [liveStatus]);

  // ── FETCH ENGINE WITH AUTHENTICATED RECONCILIATION ORDER ──────────────────
  const { data: order, isLoading } = useQuery({
    queryKey: ['order-tracking', targetOrderId],
    queryFn: async () => {
      const simResponse = await simulationAPI.getRoute(targetOrderId);
      const simData = simResponse?.data?.data || simResponse?.data || {};

      let richOrderData = {};
      try {
        const dbResponse = await simulationAPI.getOrderDetail(targetOrderId);
        richOrderData = dbResponse?.data?.data || dbResponse?.data || {};
      } catch (err) {
        console.warn("Could not load supplementary order items dataset, using base metadata:", err);
      }

      // Authoritative pricing snapshots override simulation streaming fields
      return {
        ...simData,
        ...richOrderData 
      };
    },
    enabled: !!targetOrderId,
    retry: (failureCount, error) => {
      if (error?.response?.status === 401) return false;
      return failureCount < 2;
    },
    refetchInterval: (queryData) => {
      const currentStatus = liveStatusRef.current || queryData?.status;
      if (['delivered', 'cancelled', 'refunded'].includes(currentStatus)) return false;
      return 15000; 
    }
  });

  const currentStatus = liveStatus || order?.status;
  const isOut         = currentStatus === 'out_for_delivery';
  const isDelivered   = currentStatus === 'delivered';
  const isCancelled   = currentStatus === 'cancelled';

  // FIX 1: Safely isolated coordinates mapping from liveStatus state evaluation updates
  useEffect(() => {
    if (order?.driver_sim_lat && order?.driver_sim_lng) {
      setDriverPos({ lat: Number(order.driver_sim_lat), lng: Number(order.driver_sim_lng) });
    }
  }, [order?.driver_sim_lat, order?.driver_sim_lng]);

  useEffect(() => {
    if (order?.status && !liveStatus) {
      setLiveStatus(order.status);
    }
  }, [order?.status, liveStatus]);

  // ── SOCKET CONNECTIONS LISTENERS ───────────────────────────────────────────
  useEffect(() => {
    if (!socket || !targetOrderId) return;

    socket.emit('track_order', { orderId: targetOrderId });

    const handleStatusUpdate = ({ orderId: oid, status: nextStatus }) => {
      if (oid === targetOrderId) {
        setLiveStatus(nextStatus);
        queryClient.invalidateQueries(['order-tracking', targetOrderId]);
      }
    };

    socket.on('order_status_update', handleStatusUpdate);

    socket.on('order_out_for_delivery', ({ orderId: oid }) => {
      if (oid !== targetOrderId) return;
      setLiveStatus('out_for_delivery');
      queryClient.invalidateQueries(['order-tracking', targetOrderId]);
    });

    socket.on('driver_location', ({ orderId: oid, lat, lng, eta_seconds, progress: p }) => {
      if (oid !== targetOrderId) return;
      setSimRunning(true);
      setDriverPos({ lat, lng });
      setEta(eta_seconds);
      setProgress(p ?? 0);
    });

    socket.on('driver_arrived', ({ orderId: oid }) => {
      if (oid !== targetOrderId) return;
      setArrived(true);
      setSimRunning(false);
      setEta(0);
      setProgress(100);
    });

    socket.on('order_delivered', ({ orderId: oid }) => {
      if (oid !== targetOrderId) return;
      setLiveStatus('delivered');
      setArrived(false);
      setSimRunning(false);
      queryClient.invalidateQueries(['order-tracking', targetOrderId]);
    });

    socket.on('driver_assigned', ({ orderId: oid }) => {
      if (oid !== targetOrderId) return;
      simulationAPI.getDriverApproach(targetOrderId)
        .then(r => setDriverPos(r.data.data))
        .catch(() => {});
      queryClient.invalidateQueries(['order-tracking', targetOrderId]);
    });

    // FIX 2: Purges tracking loops and clears local coordinate traces to prevent cross-view leaks
    return () => {
      socket.emit('untrack_order', { orderId: targetOrderId });
      socket.off('order_status_update', handleStatusUpdate);
      ['order_out_for_delivery', 'driver_location', 'driver_arrived',
       'order_delivered', 'driver_assigned'].forEach(e => socket.off(e));
      
      setDriverPos(null);
      setEta(null);
      setProgress(0);
      setSimRunning(false);
      setArrived(false);
      setLiveStatus(null);
    };
  }, [socket, targetOrderId, queryClient]);

  const handleRunSimulation = async () => {
    try {
      setSimRunning(true);
      await simulationAPI.start(targetOrderId);
    } catch (err) {
      setSimRunning(false);
      alert(err.response?.data?.message || 'Failed to start simulation');
    }
  };

  const handleResendOtp = async () => {
    setResending(true); setResendMsg('');
    try {
      await simulationAPI.resendOtp(targetOrderId);
      setResendMsg('New OTP sent to your email!');
    } catch (err) {
      setResendMsg(err.response?.data?.message || 'Failed to resend OTP');
    } finally { setResending(false); }
  };

  // FIX 4: Wrapped JSON Parsing block inside explicit try/catch layers
  const addr = useMemo(() => {
    if (!order?.delivery_address) return null;
    if (typeof order.delivery_address === 'string') {
      try {
        return JSON.parse(order.delivery_address);
      } catch (e) {
        console.error("Malformed delivery address formatting configuration encountered:", e);
        return null;
      }
    }
    return order.delivery_address;
  }, [order?.delivery_address]);

  const customerLat = addr?.latitude;
  const customerLng = addr?.longitude;
  const customerPos = useMemo(() => {
    if (!customerLat || !customerLng) return null;
    return { lat: Number(customerLat), lng: Number(customerLng) };
  }, [customerLat, customerLng]);

  const restaurantLat = order?.rest_lat;
  const restaurantLng = order?.rest_lng;
  const restaurantPos = useMemo(() => {
    if (!restaurantLat || !restaurantLng) return null;
    return { lat: Number(restaurantLat), lng: Number(restaurantLng) };
  }, [restaurantLat, restaurantLng]);

  const routeCoords = useMemo(() => {
    if (!order?.route_geometry) return [];
    let geom = order.route_geometry;
    if (typeof geom === 'string') {
      try { geom = JSON.parse(geom); } catch { return []; }
    }
    return geom.coordinates || geom || [];
  }, [order?.route_geometry]);

  if (isLoading) return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
      <div className="h-8 w-48 bg-gray-200 animate-pulse rounded" />
      <div className="h-64 bg-gray-200 animate-pulse rounded-2xl" />
    </div>
  );

  if (!order) return <div className="text-center py-20 font-medium text-gray-500">Order tracking profile reference missing</div>;

  const showMap = routeCoords.length > 0 || driverPos || restaurantPos || customerPos;
  const showOtp = (isOut || arrived) && !isDelivered && !isCancelled;

  const driverName = order.driver_name || order.agent_name;
  const driverPhone = order.driver_phone || order.agent_phone;
  const vehicleType = order.vehicle_type || 'Bike';

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto pb-24">
      {/* Header Profile Info */}
      <div className="mb-6">
        <p className="text-xs font-mono text-gray-400">Order #{order.order_number}</p>
        <h1 className="text-2xl font-bold text-gray-900 mt-0.5">
          {isCancelled ? '❌ Order Cancelled' : isDelivered ? '🎉 Order Delivered!' : '🔄 Tracking Delivery Details'}
        </h1>
        {order.estimated_delivery_time && !isDelivered && !isCancelled && (
          <p className="text-sm text-gray-500 mt-1 flex items-center gap-1">
            <Clock size={14} />
            Estimated arrival time: {new Date(order.estimated_delivery_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        )}
      </div>

      {/* FLEX RESPONSIVE GRID LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* LEFT COLUMN */}
        <div className="lg:col-span-1 space-y-4 order-2 lg:order-1">
          {!isCancelled && (
            <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm">
              <div className="relative flex">
                {STEPS.map((step, i) => {
                  const done   = stepDone(step.status, currentStatus);
                  const active = step.status.includes(currentStatus);
                  const Icon   = step.icon;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center relative">
                      {i < STEPS.length - 1 && (
                        <div className={`absolute top-4 left-1/2 w-full h-0.5 ${done ? 'bg-green-400' : 'bg-gray-100'}`} />
                      )}
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 z-10 relative transition-colors ${
                        done   ? 'bg-green-500 border-green-500 text-white' :
                        active ? 'bg-white border-green-500 text-green-500' :
                                 'bg-white border-gray-100 text-gray-300'
                      }`}>
                        <Icon size={15} />
                      </div>
                      <p className={`text-[10px] sm:text-xs mt-2 text-center font-medium leading-tight ${
                        done ? 'text-green-600' : active ? 'text-gray-800 font-semibold' : 'text-gray-300'
                      }`}>
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showOtp && (
            <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MailCheck size={20} className="text-green-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Secure Delivery OTP Sent to Email</p>
                  <div className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                    Provide your 6-digit verification code to the delivery agent to confirm drop-off handshakes.
                    {order.payment_status === 'pending' && (
                      <span className="mt-1.5 text-amber-600 font-medium bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-100 text-[11px] block">
                        💰 Cash on Delivery — please have cash ready.
                      </span>
                    )}
                  </div>
                  <button
                    onClick={handleResendOtp}
                    disabled={resending}
                    className="mt-2 text-xs text-green-600 font-medium hover:underline flex items-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw size={11} className={resending ? 'animate-spin' : ''} />
                    {resending ? 'Sending...' : 'Resend Code'}
                  </button>
                  {resendMsg && (
                    <p className={`text-[11px] mt-1 ${resendMsg.includes('sent') ? 'text-green-600' : 'text-red-500'}`}>
                      {resendMsg}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {driverName && !isCancelled && (
            <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-3">Assigned Delivery Partner</p>
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center text-green-700 font-bold text-lg">
                  {driverName[0].toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">{driverName}</p>
                  <p className="text-xs text-gray-500 capitalize">{vehicleType}</p>
                  {driverPhone && (
                    <a href={`tel:${driverPhone}`} className="flex items-center gap-1 text-xs text-green-600 hover:underline mt-1 font-medium">
                      <Phone size={12} /> Call Agent ({driverPhone})
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Receipt Breakdown Section */}
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2 text-sm">
              <Package size={16} className="text-green-600" /> {order.restaurant_name || 'Items Receipt'}
            </h3>
            <div className="space-y-3 border-b border-gray-50 pb-3">
              {/* FIX 3: Protected mapping logic from unpopulated array returns */}
              {!order.items || order.items.length === 0 ? (
                <p className="text-xs text-gray-400 italic py-1">No item records linked with this order receipt template.</p>
              ) : (
                order.items.map((item) => {
                  const itemPrice = Number(item?.price || item?.unit_price || 0);
                  const quantity = Number(item?.quantity || 1);
                  const calculatedLineTotal = itemPrice * quantity;
                  const finalLineTotal = item?.subtotal ? Number(item.subtotal) : calculatedLineTotal;

                  const customString = Array.isArray(item.customizations)
                    ? item.customizations.map(c => c.option || c.name).join(', ')
                    : typeof item.customizations === 'string'
                    ? item.customizations
                    : '';

                  return (
                    <div key={item.id} className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-600 font-medium">
                          {item.name} <span className="text-[11px] font-semibold text-gray-400">×{quantity}</span>
                        </span>
                        <span className="font-medium text-gray-800">₹{finalLineTotal.toFixed(2)}</span>
                      </div>
                      {customString && (
                        <p className="text-[10px] text-gray-400 italic pl-1 leading-normal">
                          ↳ {customString}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span>
                  ₹{Number(
                    order?.subtotal || 
                    order.items?.reduce((sum, item) => sum + (Number(item?.price || 0) * Number(item?.quantity || 1)), 0) || 
                    0
                  ).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Delivery Charges</span>
                <span>
                  {Number(order?.delivery_fee || order?.delivery_charge || 0) > 0 
                    ? `₹${Number(order.delivery_fee || order.delivery_charge).toFixed(2)}` 
                    : 'Free'}
                </span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Taxes</span>
                <span>₹{Number(order?.taxes || order?.tax || 0).toFixed(2)}</span>
              </div>
              {Number(order?.discount) > 0 && (
                <div className="flex justify-between text-green-600 font-medium">
                  <span>Promo Discount</span>
                  <span>-₹{Number(order.discount).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-900 text-sm pt-2.5 border-t border-gray-100 mt-2">
                <span>Total Amount Paid</span>
                <span className="font-extrabold text-gray-900">
                  ₹{Number(
                    order?.total || 
                    (Number(order?.subtotal || 0) + Number(order?.delivery_fee || 0) + Number(order?.taxes || 0) - Number(order?.discount || 0))
                  ).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Dropoff Address */}
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Dropoff Location</p>
            <div className="flex items-start gap-2 text-xs text-gray-700 font-medium">
              <MapPin size={14} className="text-gray-400 flex-shrink-0 mt-0.5" />
              <span>
                {addr?.address_line1 || 'No structural address data recorded'}
                {addr?.address_line2 ? `, ${addr.address_line2}` : ''}
                {addr?.city ? `, ${addr.city}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: MAP LAYER */}
        {/* FIX 5: Isolated the responsive column grid wrapper layout cleanly from hard stickiness locks */}
        <div className="lg:col-span-2 order-1 lg:order-2 h-full">
          {showMap && !isCancelled && (
            <div className="bg-white p-2 rounded-2xl border border-gray-100 shadow-sm lg:sticky lg:top-6">
              <DeliveryTrackingMap
                routeCoords={routeCoords}
                driverPos={driverPos}
                restaurantPos={restaurantPos}
                customerPos={customerPos}
                progress={progress}
              />

              <div className="flex items-center justify-between mt-3 px-2 pb-2 flex-wrap gap-2">
                {eta != null && (
                  <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-2">
                    <Clock size={15} className="text-green-600" />
                    <span className="text-sm font-semibold text-green-700">
                      {eta <= 30 ? 'Arriving now!' : `~${Math.ceil(eta / 60)} min away`}
                    </span>
                  </div>
                )}
                
                {!isDelivered && !isCancelled && !simRunning && !arrived && (
                  <button
                    onClick={handleRunSimulation}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition-colors shadow-sm w-full sm:w-auto justify-center"
                  >
                    <Navigation size={15} /> Run Mock Simulation
                  </button>
                )}
                {simRunning && !arrived && (
                  <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium bg-green-50/50 px-3 py-1 rounded-lg">
                    <RefreshCw size={13} className="animate-spin" /> Moving along route nodes...
                  </span>
                )}
              </div>
              {arrived && !isDelivered && (
                <div className="m-2 p-3 bg-green-50 border border-green-200 rounded-xl text-center text-green-700 font-semibold text-sm animate-pulse">
                  🎉 Courier has arrived! Please unlock transit with your verification OTP.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Post-Delivery Interface */}
      {isDelivered && (
        <div className="mt-6 max-w-2xl mx-auto">
          <div className="p-6 text-center bg-green-50 border-2 border-green-200 rounded-2xl shadow-sm">
            <div className="w-16 h-16 bg-green-500 text-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <CheckCircle2 size={32} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Order Completed Successfully!</h2>
            <p className="text-gray-500 text-sm mt-0.5">Enjoy your fresh meal! 🍽️</p>
          </div>

          <div className="p-5 mt-4 bg-white border border-gray-100 rounded-2xl shadow-sm text-center">
            <h3 className="font-bold text-gray-900 mb-1">How was your order experience?</h3>
            <div className="flex justify-center gap-2 mt-4">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => setUserRating(star)}
                  className="transition-transform active:scale-90"
                >
                  <Star
                    size={32}
                    className={`transition-colors duration-150 ${
                      star <= userRating ? 'text-amber-400 fill-amber-400' : 'text-gray-200 fill-transparent'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}