import { useQuery } from 'react-query';
import { ShoppingBag, TrendingUp, Clock, CheckCircle, XCircle, Star } from 'lucide-react';
import { restaurantAPI } from '../../api';

function StatCard({ icon: Icon, label, value, color = 'brand', sub }) {
  const colors = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-green-50 text-green-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-blue-50 text-blue-600',
  };
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colors[color]}`}>
          <Icon size={20} />
        </div>
        <p className="text-sm text-gray-500 font-medium">{label}</p>
      </div>
      <p className="text-2xl font-extrabold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );
}

const STATUS_BADGE = {
  pending: 'status-pending', confirmed: 'status-confirmed', preparing: 'status-preparing',
  ready_for_pickup: 'status-ready_for_pickup', delivered: 'status-delivered', cancelled: 'status-cancelled',
};

export default function RestaurantDashboard() {
  const { data: restaurants } = useQuery('my-restaurants', restaurantAPI.getMine, {
    select: (r) => r.data.data
  });

  const restaurantId = restaurants?.[0]?.id;

  const { data: orders } = useQuery(
    ['restaurant-orders', restaurantId],
    () => restaurantAPI.getOrders(restaurantId, { limit: 10 }),
    { enabled: !!restaurantId, select: (r) => r.data.data }
  );

  const restaurant = restaurants?.[0];

  // Stats derived from orders
  const stats = {
    total: orders?.length || 0,
    pending: orders?.filter(o => o.status === 'pending').length || 0,
    preparing: orders?.filter(o => ['confirmed','preparing'].includes(o.status)).length || 0,
    delivered: orders?.filter(o => o.status === 'delivered').length || 0,
  };

  return (
    <div className="p-8">
      {/* Page header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {restaurant ? restaurant.name : 'Restaurant Dashboard'}
          </h1>
          <p className="text-gray-500 text-sm mt-1">Welcome back! Here's what's happening today.</p>
        </div>
        {restaurant && (
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${restaurant.is_open ? 'bg-green-400' : 'bg-gray-300'}`} />
            <span className="text-sm font-medium text-gray-600">
              {restaurant.is_open ? 'Open for orders' : 'Closed'}
            </span>
          </div>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={ShoppingBag} label="Total Orders" value={stats.total} color="brand" />
        <StatCard icon={Clock} label="Pending" value={stats.pending} color="yellow" sub="awaiting confirmation" />
        <StatCard icon={TrendingUp} label="In Progress" value={stats.preparing} color="blue" />
        <StatCard icon={CheckCircle} label="Delivered" value={stats.delivered} color="green" />
      </div>

      {/* Restaurant rating */}
      {restaurant && (
        <div className="card p-5 mb-6 flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Star size={20} className="text-yellow-400 fill-yellow-400" />
            <span className="text-2xl font-bold">
              {/* FIXED: Explicitly casting to number before applying .toFixed() */}
              {restaurant.avg_rating && Number(restaurant.avg_rating) > 0 
                ? Number(restaurant.avg_rating).toFixed(1) 
                : '—'}
            </span>
            <span className="text-sm text-gray-500">({restaurant.total_ratings || 0} reviews)</span>
          </div>
          <div className="h-8 border-l border-gray-200" />
          <div className="text-sm text-gray-600">
            <span className="font-medium">{restaurant.city}</span> · {restaurant.cuisine_type}
          </div>
          <div className="h-8 border-l border-gray-200" />
          <div className="text-sm text-gray-600">
            Delivery: <span className="font-medium">{restaurant.avg_delivery_time || '—'} min</span>
          </div>
        </div>
      )}

      {/* Recent orders */}
      <div className="card">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-bold text-gray-900">Recent Orders</h2>
        </div>
        <div className="divide-y divide-gray-50">
          {!orders?.length ? (
            <div className="text-center py-12 text-gray-400">
              <ShoppingBag size={40} className="mx-auto mb-3 opacity-30" />
              <p>No orders yet</p>
            </div>
          ) : orders.map((order) => (
            <div key={order.id} className="px-6 py-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-gray-900 text-sm">#{order.order_number}</p>
                  <span className={STATUS_BADGE[order.status] || 'badge bg-gray-100 text-gray-600'}>
                    {order.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  <span className="font-medium text-gray-700">{order.customer_name}</span> ·{' '}
                  {order.items?.map((i, idx) => (
                    <span key={idx}>
                      {i.name} ×{i.quantity}
                      {i.customizations?.length > 0 && (
                        <span className="text-purple-600 font-medium bg-purple-50 px-1.5 py-0.5 rounded ml-1 text-[10px]">
                          ({i.customizations.map(c => c.option || c.name).join(', ')})
                        </span>
                      )}
                      {idx < order.items.length - 1 ? ', ' : ''}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-bold text-gray-900">₹{order.total}</p>
                <p className="text-xs text-gray-400">
                  {order.created_at ? new Date(order.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '—'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}