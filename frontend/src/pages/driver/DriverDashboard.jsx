import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { ToggleLeft, ToggleRight, Package, IndianRupee, TrendingUp, MapPin, Phone, Navigation, Truck, CheckCircle, ShieldCheck } from 'lucide-react';
import { deliveryAPI, orderAPI } from '../../api';
import useSocket from '../../hooks/useSocket';
import axios from 'axios'; // ✅ FIXED: Changed 'react-query' to 'axios'

// ─── Safe address parser ──────────────────────────────────────────────────────
function parseAddress(raw) {
  if (!raw) return { line1: '—', city: '' };
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { line1: obj?.address_line1 || '—', city: obj?.city || '' };
  } catch {
    return { line1: String(raw), city: '' };
  }
}

// ─── Maps link helper ─────────────────────────────────────────────────────────
function mapsUrl(query) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default function DriverDashboard() {
  const queryClient = useQueryClient();
  const socket = useSocket();
  const [isOnline, setIsOnline] = useState(false);
  const [otpInput, setOtpInput] = useState(''); // ➕ TRACK DRIVER INPUT CODE

  // ── Stats ──────────────────────────────────────────────────────────────────
  const { data: stats } = useQuery('driver-stats', deliveryAPI.getStats, {
    select: r => r.data.data,
  });

  // ── Fetch Current Active Deliveries ────────────────────────────────────────
  const { data: activeDeliveries } = useQuery('my-deliveries', () => deliveryAPI.getMyDeliveries(), {
    select: r => r.data.data,
    refetchInterval: 5000, 
  });

  // Ensure 'picked_up' is safely in this array so the dashboard doesn't disappear mid-trip!
  const activeOrder = activeDeliveries?.find(order => 
    ['ready_for_pickup', 'picked_up', 'out_for_delivery'].includes(order.status)
  );

  // Clear tracking state locally if active order transitions away
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'out_for_delivery') {
      setOtpInput('');
    }
  }, [activeOrder]);

  // ── Available orders pool ──────────────────────────────────────────────────
  const { data: available } = useQuery('available-orders', deliveryAPI.getAvailableOrders, {
    enabled: isOnline && !activeOrder,
    select: r => r.data.data,
    refetchInterval: isOnline && !activeOrder ? 10000 : false,
  });

  // ── Toggle online / offline status ─────────────────────────────────────────
  const toggleStatus = async () => {
    try {
      const newStatus = isOnline ? 'offline' : 'online';
      await deliveryAPI.updateStatus({ status: newStatus });
      setIsOnline(newStatus === 'online');
      toast.success(newStatus === 'online' ? '✅ You are now online' : '⏸️ You are now offline');
      if (newStatus === 'online') {
        queryClient.invalidateQueries('available-orders');
        queryClient.invalidateQueries('my-deliveries');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  // ── Accept order mutation ──────────────────────────────────────────────────
  const acceptMutation = useMutation(deliveryAPI.acceptOrder, {
    onSuccess: (_, orderId) => {
      queryClient.invalidateQueries('available-orders');
      queryClient.invalidateQueries('my-deliveries');
      queryClient.invalidateQueries('driver-stats');
      toast.success('Order accepted! Head to the restaurant to check items.');

      if (socket) {
        socket.emit('driver_accepted', { orderId });
      }
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to accept order'),
  });

  // ── Status Update Mutation (Mid-lifecycle handling steps) ──────────────────
  const updateOrderStatusMutation = useMutation(
    ({ orderId, status }) => orderAPI.updateStatus(orderId, { status }), 
    {
      onSuccess: (res, variables) => {
        queryClient.invalidateQueries('my-deliveries');
        queryClient.invalidateQueries('driver-stats');
        
        toast.success(variables.status === 'picked_up' 
          ? "📦 Order status updated: Out for Delivery!" 
          : "📦 Status updated successfully"
        );

        if (socket) {
          socket.emit('order_status_changed', { orderId: variables.orderId, status: variables.status });
        }
      },
      onError: (err) => {
        toast.error(err.response?.data?.message || "Failed to update order status tracking");
      }
    }
  );

  // ➕ NEW SECURE VERIFICATION HANDOFF MUTATION ENGINE
  const verifyDeliveryMutation = useMutation(
    ({ orderId, otp }) => orderAPI.verifyDelivery(orderId, otp),
    {
      onSuccess: (res, variables) => {
        queryClient.invalidateQueries('my-deliveries');
        queryClient.invalidateQueries('driver-stats');
        setOtpInput(''); // Reset local hook
        toast.success("🏁 Clean Secure Dropoff! Earnings added to wallet.");

        if (socket) {
          socket.emit('order_status_changed', { orderId: variables.orderId, status: 'delivered' });
        }
      },
      onError: (err) => {
        toast.error(err.response?.data?.message || "Invalid validation PIN. Double-check with customer.");
      }
    }
  );

  useEffect(() => {
    if (!socket) return;

    const handleNewDelivery = ({ orderId, orderNumber }) => {
      toast(`🛵 New delivery assigned: #${orderNumber}`, { duration: 6000 });
      setTimeout(() => queryClient.invalidateQueries('available-orders'), 300);
    };

    socket.on('new_delivery', handleNewDelivery);
    return () => socket.off('new_delivery', handleNewDelivery);
  }, [socket, queryClient]);

  useEffect(() => {
    if (activeOrder) {
      setIsOnline(true);
    }
  }, [activeOrder]);

  const statCards = [
    { icon: Package,     label: "Today's Deliveries",  value: stats?.today_deliveries  ?? 0,    color: 'text-orange-600 bg-orange-50' },
    { icon: IndianRupee, label: "Today's Earnings",    value: `₹${stats?.today_earnings  ?? 0}`,    color: 'text-green-600 bg-green-50' },
    { icon: TrendingUp,  label: "Monthly Deliveries",  value: stats?.monthly_deliveries ?? 0,         color: 'text-blue-600 bg-blue-50' },
    { icon: IndianRupee, label: "Monthly Earnings",    value: `₹${stats?.monthly_earnings ?? 0}`,    color: 'text-purple-600 bg-purple-50' },
  ];

  return (
    <div className="p-8 max-w-7xl mx-auto">

      {/* Header Layout */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Driver Station Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">
            {activeOrder 
              ? '🚨 Busy — Complete your current task sequence' 
              : isOnline ? '🟢 Online — pooling available jobs' : '⚫ Offline — shift active requests paused'}
          </p>
        </div>
        <button
          onClick={toggleStatus}
          disabled={!!activeOrder}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all shadow-sm ${
            isOnline ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isOnline ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
          {isOnline ? 'Go Offline' : 'Go Online'}
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${color}`}>
              <Icon size={20} />
            </div>
            <p className="text-2xl font-extrabold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 mt-1 font-medium">{label}</p>
          </div>
        ))}
      </div>

      {/* Active Trip Console View */}
      {activeOrder ? (
        <div className="bg-white border border-orange-100 rounded-2xl p-6 shadow-md max-w-2xl mx-auto">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 bg-orange-100 text-orange-700 rounded-full">
                Active Job Status: {activeOrder.status.replace('_', ' ')}
              </span>
              <h2 className="text-lg font-bold text-gray-900 mt-2">Order #{activeOrder.order_number}</h2>
            </div>
            <p className="text-xl font-black text-green-600">₹{activeOrder.total}</p>
          </div>

          <div className="space-y-4">
            {/* Step 1: Restaurant Pickup details */}
            <div className={`p-4 rounded-xl border ${activeOrder.status === 'ready_for_pickup' ? 'bg-blue-50/50 border-blue-200' : 'bg-gray-50 border-gray-100 opacity-60'}`}>
              <p className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">Step 1: Restaurant Location</p>
              <p className="font-bold text-gray-800">{activeOrder.restaurant_name}</p>
              <p className="text-sm text-gray-500">{activeOrder.restaurant_address}</p>
              <div className="flex gap-4 mt-3">
                <a href={mapsUrl(activeOrder.restaurant_address)} target="_blank" rel="noreferrer" className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:underline">
                  <Navigation size={14} /> Open GPS Navigation Map
                </a>
              </div>
            </div>

            {/* Step 2: Customer dropoff details */}
            <div className={`p-4 rounded-xl border ${activeOrder.status === 'picked_up' || activeOrder.status === 'out_for_delivery' ? 'bg-green-50/50 border-green-200 font-bold' : 'bg-gray-50 border-gray-100'}`}>
              <p className="text-xs font-bold text-green-600 uppercase tracking-wider mb-1">Step 2: Customer Dropoff Delivery</p>
              <p className="font-bold text-gray-800">{activeOrder.customer_name || 'FooDash Customer'}</p>
              <p className="text-sm text-gray-500">{parseAddress(activeOrder.delivery_address).line1}</p>
            </div>
          </div>

          {/* Action Operations Panel */}
          <div className="mt-6 border-t border-gray-100 pt-4">
            {/* STEP 1: Ready to leave restaurant */}
            {activeOrder.status === 'ready_for_pickup' && (
              <button 
                disabled={updateOrderStatusMutation.isLoading}
                onClick={() => updateOrderStatusMutation.mutate({ orderId: activeOrder.id, status: 'picked_up' })}
                className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-xl hover:bg-blue-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Package size={18} /> Confirm Order Picked Up From Restaurant
              </button>
            )}

            {/* STEP 2: Transition from Picked Up to Transit */}
            {activeOrder.status === 'picked_up' && (
              <button 
                disabled={updateOrderStatusMutation.isLoading}
                onClick={() => updateOrderStatusMutation.mutate({ orderId: activeOrder.id, status: 'out_for_delivery' })}
                className="w-full bg-orange-600 text-white font-bold py-3.5 rounded-xl hover:bg-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Truck size={18} /> Start Transit (Mark Out for Delivery)
              </button>
            )}

            {/* ➕ STEP 3: Final Secure Handshake PIN Validation Box */}
            {activeOrder.status === 'out_for_delivery' && (
              <div className="bg-gray-50 p-4 border border-gray-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-700">
                  <ShieldCheck className="text-green-600" size={18} />
                  <span>Secure Handoff Verification PIN</span>
                </div>
                <p className="text-xs text-gray-500 font-medium">
                  Ask the customer for their 6-digit confirmation code displayed on their app to finalize dropoff steps.
                </p>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))} 
                    placeholder="Enter 6-Digit PIN" 
                    className="flex-1 px-4 py-2 text-center text-lg font-bold border border-gray-300 rounded-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <button 
                    disabled={verifyDeliveryMutation.isLoading || otpInput.length !== 6}
                    onClick={() => verifyDeliveryMutation.mutate({ orderId: activeOrder.id, otp: otpInput })}
                    className="bg-green-600 text-white font-bold px-6 py-2 rounded-xl text-sm hover:bg-green-700 transition-all flex items-center gap-1 disabled:opacity-40"
                  >
                    Verify & Complete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Pools view list fallback */
        <div>
          {isOnline && (
            <div>
              <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">Available Pools</h2> 
              {!available?.length ? (
                <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 shadow-sm">
                  <Package size={40} className="mx-auto mb-3 opacity-30 text-gray-400" />
                  <p className="font-semibold text-gray-700">Looking for open orders...</p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {available.map((order) => {
                    const addr = parseAddress(order.delivery_address);
                    return (
                      <div key={order.id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                        <div>
                          <p className="font-bold text-gray-900 text-base">Order #{order.order_number}</p>
                          <p className="font-extrabold text-green-600 text-xl">₹{order.total}</p>
                          <div className="mt-2 text-xs text-gray-500">From: {order.restaurant_name}</div>
                        </div>
                        <button
                          onClick={() => acceptMutation.mutate(order.id)}
                          className="bg-orange-600 text-white w-full mt-4 py-3 text-sm font-bold rounded-xl hover:bg-orange-700"
                        >
                          Accept Delivery Job
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!isOnline && (
            <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 shadow-sm">
              <Truck size={40} className="mx-auto mb-3 opacity-30 text-gray-400" />
              <p className="font-semibold text-gray-700">Driver Station Sleeping</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}