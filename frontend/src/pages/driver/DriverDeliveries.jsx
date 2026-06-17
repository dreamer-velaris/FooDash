// frontend/src/pages/driver/DriverDeliveries.jsx
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Package, Phone, Clock, Navigation, ChevronDown, ChevronUp, KeyRound, Loader } from 'lucide-react';
import axios from 'axios';
import { deliveryAPI, orderAPI } from '../../api';
import useSocket from '../../hooks/useSocket';

const NEXT = {
  assigned:         { label: 'Head to Restaurant 🗺️',  next: 'ready_for_pickup' },
  ready_for_pickup: { label: 'Confirm Pickup ✅',       next: 'picked_up' },
  picked_up:        { label: 'Start Delivery 🛵',       next: 'out_for_delivery' },
  // out_for_delivery & driver_arrived states are handled via the inline OTP validation panels
};

const STATUS_COLORS = {
  assigned:         'bg-yellow-100 text-yellow-700',
  ready_for_pickup: 'bg-blue-100   text-blue-700',
  picked_up:        'bg-indigo-100 text-indigo-700',
  out_for_delivery: 'bg-purple-100 text-purple-700',
  driver_arrived:   'bg-orange-100 text-orange-700', 
  delivered:        'bg-green-100  text-green-700',
};

const STATUS_LABELS = {
  assigned:         'Assigned',
  ready_for_pickup: 'Ready for Pickup',
  picked_up:        'Picked Up',
  out_for_delivery: 'In Transit (Simulation Active)',
  driver_arrived:   'Arrived at Destination 📍', 
  delivered:        'Delivered',
};

// 🛠️ FIXED: Native template string evaluation syntax
function mapsUrl(q) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function OrderItems({ items }) {
  const [open, setOpen] = useState(false);
  if (!items?.length) return null;
  return (
    <div className="mb-3">
      <button onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700">
        {open ? <ChevronUp size={13}/> : <ChevronDown size={13}/>}
        {open ? 'Hide' : 'Show'} {items.length} item(s)
      </button>
      {open && (
        <ul className="mt-2 space-y-1 pl-1">
          {items.map((item, i) => (
            <li key={i} className="flex justify-between text-xs text-gray-600">
              <span>{item.quantity}× {item.name}</span>
              <span className="text-gray-400">₹{item.price * item.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── OTP verification panel ────────────────────────────────────────────────────
function OtpPanel({ orderId, onSuccess }) {
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const socket = useSocket(); 

  const handleSubmit = async () => {
    if (otp.length !== 6) { setError('Enter the 6-digit OTP'); return; }
    setError(''); 
    setLoading(true);
    try {
      await axios.post(`/api/simulation/verify-otp/${orderId}`, { otp });
      toast.success('✅ Delivery confirmed!');
      
      if (socket) {
        socket.emit('order_status_changed', { orderId, status: 'delivered' });
        socket.emit('delivery_completed', { orderId });
      }

      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Incorrect OTP handshake signature');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-3 p-4 bg-orange-50 rounded-xl border border-orange-200">
      <div className="flex items-center gap-2 mb-2">
        <KeyRound size={16} className="text-orange-600" />
        <p className="text-sm font-semibold text-orange-800">Enter Customer OTP to Confirm Delivery</p>
      </div>
      <p className="text-xs text-orange-600 mb-3">
        Ask the customer for the secure verification code found on their live dashboard.
      </p>
      <div className="flex gap-2">
        <input
          type="text"
          pattern="\d*"
          maxLength={6}
          value={otp}
          onChange={e => { setOtp(e.target.value.replace(/\D/g, '').slice(0,6)); setError(''); }}
          placeholder="• • • • • •"
          className="flex-1 px-3 py-2.5 rounded-xl border border-orange-200 bg-white text-center text-xl font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
        <button
          onClick={handleSubmit}
          disabled={loading || otp.length !== 6}
          className="px-5 py-2.5 bg-orange-500 text-white rounded-xl font-semibold text-sm hover:bg-orange-600 disabled:opacity-50 flex items-center gap-1.5 flex-shrink-0"
        >
          {loading ? <Loader size={14} className="animate-spin" /> : <KeyRound size={14} />}
          Confirm
        </button>
      </div>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
    </div>
  );
}

export default function DriverDeliveries() {
  const [filter, setFilter] = useState('active');
  const queryClient         = useQueryClient();
  const socket              = useSocket();

  const activeStatuses = 'assigned,ready_for_pickup,picked_up,out_for_delivery,driver_arrived';

  const { data: deliveries, isLoading } = useQuery(
    ['my-deliveries', filter],
    () => deliveryAPI.getMyDeliveries({
      status: filter === 'active' ? activeStatuses : 'delivered',
    }),
    { select: r => r.data.data }
  );

  const updateMutation = useMutation(
    ({ orderId, status }) => orderAPI.updateStatus(orderId, { status }),
    {
      onSuccess: (_, { orderId, status }) => {
        queryClient.invalidateQueries('my-deliveries');
        queryClient.invalidateQueries('driver-stats');
        toast.success('Status updated');

        if (socket) {
          socket.emit('order_status_changed', { orderId, status });
        }

        if (status === 'out_for_delivery') {
          axios.post(`/api/simulation/prepare-route/${orderId}`)
            .then(() => toast.success('Route ready. OTP sent to customer.'))
            .catch(err => console.warn('Route prep configuration failed:', err.message));
        }
      },
      onError: () => toast.error('Failed to update status parameters'),
    }
  );

  // 💡 FIXED: Missing Socket side-effect listener hook to capture backend background simulation updates
  useEffect(() => {
    if (!socket) return;

    const handleStatusChange = (data) => {
      if (data && data.orderId) {
        queryClient.invalidateQueries('my-deliveries');
        queryClient.invalidateQueries('driver-stats');
        
        if (data.status === 'driver_arrived') {
          toast('📍 Navigation complete! You have arrived at the destination.', {
            icon: '🚗',
            duration: 5000
          });
        }
      }
    };

    socket.on('order_status_changed', handleStatusChange);
    return () => {
      socket.off('order_status_changed', handleStatusChange);
    };
  }, [socket, queryClient]);

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Deliveries</h1>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6">
        {['active','completed'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-sm font-medium capitalize transition-all ${
              filter === f ? 'bg-green-500 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}>
            {f === 'active' ? 'Active Action Runs' : 'Archive Log'}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({length:2}).map((_,i) => <div key={i} className="bg-gray-100 animate-pulse h-52 rounded-2xl"/>)}
        </div>
      ) : !deliveries?.length ? (
        <div className="text-center py-16 text-gray-400 bg-white border border-gray-100 rounded-2xl shadow-sm">
          <Package size={48} className="mx-auto mb-4 opacity-30"/>
          <p className="font-semibold text-gray-700">No {filter} deliveries recorded</p>
          {filter === 'active' && <p className="text-xs text-gray-400 mt-1">Go online on the dashboard to receive orders</p>}
        </div>
      ) : (
        <div className="space-y-4">
          {deliveries.map(d => {
            const action = NEXT[d.status];
            const showOtpPanel = d.status === 'out_for_delivery' || d.status === 'driver_arrived';

            return (
              <div key={d.id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">

                {/* Header */}
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="font-bold text-gray-900">Order #{d.order_number}</p>
                    <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                      <Clock size={11}/>{new Date(d.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <p className="font-bold text-green-600">₹{d.total}</p>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${STATUS_COLORS[d.status] ?? 'bg-gray-100 text-gray-600'}`}>
                      {STATUS_LABELS[d.status] ?? d.status}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <OrderItems items={d.items}/>

                {/* Pickup / Drop grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                  <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-50">
                    <p className="text-xs text-blue-600 font-semibold mb-1 uppercase tracking-wide">Pickup Point</p>
                    <p className="text-sm text-gray-800 font-medium leading-snug">{d.restaurant_name}</p>
                    {d.restaurant_address && (
                      <>
                        <p className="text-xs text-gray-500 mt-0.5">{d.restaurant_address}</p>
                        <a href={mapsUrl(d.restaurant_address)} target="_blank" rel="noopener noreferrer"
                           className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1 font-medium">
                          <Navigation size={11}/> Directions
                        </a>
                      </>
                    )}
                    {d.restaurant_phone && (
                      <a href={`tel:${d.restaurant_phone}`}
                         className="flex items-center gap-1 text-xs text-gray-500 hover:text-blue-600 mt-1">
                        <Phone size={11}/>{d.restaurant_phone}
                      </a>
                    )}
                  </div>

                  <div className="p-3 bg-green-50/50 rounded-xl border border-green-50">
                    <p className="text-xs text-green-600 font-semibold mb-1 uppercase tracking-wide">Deliver to</p>
                    <p className="text-sm text-gray-800 font-medium leading-snug">{d.customer_name}</p>
                    {d.delivery_address && (() => {
                      const a = typeof d.delivery_address === 'string'
                        ? (() => { try { return JSON.parse(d.delivery_address); } catch { return {}; } })()
                        : d.delivery_address;
                      const addr = `${a.address_line1 ?? ''}, ${a.city ?? ''}`;
                      return (
                        <>
                          <p className="text-xs text-gray-500 mt-0.5">{addr}</p>
                          <a href={mapsUrl(addr)} target="_blank" rel="noopener noreferrer"
                             className="inline-flex items-center gap-1 text-xs text-green-700 hover:underline mt-1 font-medium">
                            <Navigation size={11}/> Directions
                          </a>
                        </>
                      );
                    })()}
                    {d.customer_phone && (
                      <a href={`tel:${d.customer_phone}`}
                         className="flex items-center gap-1 text-xs text-gray-500 hover:text-green-700 mt-1">
                        <Phone size={11}/>{d.customer_phone}
                      </a>
                    )}
                  </div>
                </div>

                {/* CTA Workflow Step Trigger */}
                {action && (
                  <button
                    onClick={() => updateMutation.mutate({ orderId: d.id, status: action.next })}
                    disabled={updateMutation.isLoading}
                    className="w-full bg-green-600 hover:bg-green-700 font-bold text-white py-2.5 text-sm rounded-xl transition-all shadow-sm disabled:opacity-60"
                  >
                    {updateMutation.isLoading ? 'Updating Steps...' : action.label}
                  </button>
                )}

                {/* OTP Verification Panel Layout Component */}
                {showOtpPanel && (
                  <OtpPanel
                    orderId={d.id}
                    onSuccess={() => {
                      queryClient.invalidateQueries('my-deliveries');
                      queryClient.invalidateQueries('driver-stats');
                    }}
                  />
                )}

                {d.status === 'delivered' && (
                  <div className="text-center text-sm text-green-700 font-bold py-2.5 bg-green-50 border border-green-100 rounded-xl">
                    ✅ Handoff Documented & Complete
                    {d.delivered_at && (
                      <span className="text-gray-400 font-normal ml-1">
                        at {new Date(d.delivered_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}