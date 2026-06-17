import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Clock, ChevronDown, Phone } from 'lucide-react';
import { restaurantAPI, orderAPI } from '../../api';
import useSocket from '../../hooks/useSocket';

const NEXT_STATUS = {
  pending:   { label: 'Confirm Order', next: 'confirmed', color: 'bg-brand-500 text-white' },
  confirmed: { label: 'Start Preparing', next: 'preparing', color: 'bg-blue-500 text-white' },
  preparing: { label: 'Mark Ready', next: 'ready_for_pickup', color: 'bg-orange-500 text-white' },
};

const STATUS_BADGE = {
  pending: 'status-pending', confirmed: 'status-confirmed', preparing: 'status-preparing',
  ready_for_pickup: 'status-ready_for_pickup', picked_up: 'status-picked_up',
  out_for_delivery: 'status-out_for_delivery', delivered: 'status-delivered',
  cancelled: 'status-cancelled',
};

function OrderCard({ order, onUpdateStatus }) {
  const action = NEXT_STATUS[order.status];
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-bold text-gray-900">#{order.order_number}</p>
            <span className={STATUS_BADGE[order.status] || 'badge bg-gray-100 text-gray-600'}>
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-0.5 flex items-center gap-1">
            <Clock size={12} />
            {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <p className="font-bold text-lg text-gray-900">₹{order.total}</p>
      </div>

      {/* Customer */}
      <div className="flex items-center justify-between mb-3 p-3 bg-gray-50 rounded-xl">
        <div>
          <p className="text-sm font-semibold text-gray-800">{order.customer_name}</p>
          <p className="text-xs text-gray-500">{JSON.stringify(order.delivery_address)?.substring(0,60)}...</p>
        </div>
        {order.customer_phone && (
          <a href={`tel:${order.customer_phone}`} className="text-brand-500 hover:text-brand-600 p-2">
            <Phone size={16} />
          </a>
        )}
      </div>

      {/* Items */}
      <div className="space-y-2 mb-4 border-t border-b border-gray-100 py-2">
        {order.items?.map((item, i) => (
          <div key={i} className="text-sm">
            <div className="flex justify-between font-medium">
              <span className="text-gray-800">{item.name} × {item.quantity}</span>
              <span className="text-gray-900">₹{item.price * item.quantity}</span>
            </div>
            {item.customizations?.length > 0 && (
              <p className="text-xs text-purple-600 bg-purple-50/60 px-2 py-1 rounded-md mt-0.5 inline-block font-medium">
                Options: {item.customizations.map(c => c.option || c.name).join(', ')}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        {action && (
          <button
            onClick={() => onUpdateStatus(order.id, action.next)}
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 ${action.color}`}
          >
            {action.label}
          </button>
        )}
        {order.status === 'pending' && (
          <button
            onClick={() => onUpdateStatus(order.id, 'cancelled')}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-red-500 bg-red-50 hover:bg-red-100 transition-colors"
          >
            Decline
          </button>
        )}
      </div>
    </div>
  );
}

export default function RestaurantOrders() {
  const [activeFilter, setActiveFilter] = useState('active');
  const queryClient = useQueryClient();
  const socket = useSocket();

  const { data: restaurants } = useQuery('my-restaurants', restaurantAPI.getMine, { select: r => r.data.data });
  const restaurantId = restaurants?.[0]?.id;

  const statusFilters = {
    active: 'pending,confirmed,preparing',
    ready: 'ready_for_pickup,picked_up,out_for_delivery',
    completed: 'delivered',
    cancelled: 'cancelled',
  };

  const { data: orders, isLoading } = useQuery(
    ['restaurant-orders', restaurantId, activeFilter],
    () => restaurantAPI.getOrders(restaurantId, { status: activeFilter === 'active' ? undefined : statusFilters[activeFilter] }),
    { enabled: !!restaurantId, select: r => r.data.data, refetchInterval: 30000 }
  );

  const updateMutation = useMutation(
    ({ orderId, status }) => orderAPI.updateStatus(orderId, { status }),
    {
      onSuccess: () => { queryClient.invalidateQueries('restaurant-orders'); toast.success('Order updated'); },
      onError: () => toast.error('Failed to update order'),
    }
  );

  // Socket: listen for new orders
  useEffect(() => {
    if (!socket || !restaurantId) return;
    socket.emit('join_restaurant', { restaurantId });
    socket.on('new_paid_order', () => {
      queryClient.invalidateQueries('restaurant-orders');
      toast('🛎️ New order received!', { duration: 5000 });
    });
    return () => socket.off('new_paid_order');
  }, [socket, restaurantId, queryClient]);

  const tabs = [
    { key: 'active', label: 'Incoming', count: orders?.filter(o => ['pending','confirmed','preparing'].includes(o.status)).length },
    { key: 'ready', label: 'Out for Delivery' },
    { key: 'completed', label: 'Completed' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Orders</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setActiveFilter(t.key)}
            className={`pb-3 px-4 text-sm font-medium transition-all border-b-2 -mb-px ${
              activeFilter === t.key ? 'border-brand-500 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}>
            {t.label}
            {t.count > 0 && <span className="ml-1.5 bg-brand-500 text-white text-xs px-1.5 py-0.5 rounded-full">{t.count}</span>}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({length:3}).map((_,i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}
        </div>
      ) : !orders?.length ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">📋</p>
          <p>No orders in this category</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onUpdateStatus={(id, status) => updateMutation.mutate({ orderId: id, status })}
            />
          ))}
        </div>
      )}
    </div>
  );
}