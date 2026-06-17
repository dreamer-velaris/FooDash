import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Clock, ChevronRight, Package } from 'lucide-react';
import { orderAPI } from '../../api';

// STEP 11 IMPORT
import ReorderButton from '../../components/customer/ReorderButton';

const STATUS_COLORS = {
  pending: 'status-pending', 
  confirmed: 'status-confirmed', 
  preparing: 'status-preparing',
  ready_for_pickup: 'status-ready_for_pickup', 
  picked_up: 'status-picked_up',
  out_for_delivery: 'status-out_for_delivery', 
  delivered: 'status-delivered',
  cancelled: 'status-cancelled', 
  refunded: 'badge bg-gray-100 text-gray-600',
};

export default function OrderHistory() {
  const [filter, setFilter] = useState('');
  const { data: orders, isLoading } = useQuery(
    ['my-orders', filter],
    () => orderAPI.getMy({ status: filter || undefined }),
    { select: (res) => res.data.data }
  );

  const filters = [
    { value: '', label: 'All' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'out_for_delivery', label: 'Active' },
    { value: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Orders</h1>

      {/* Filters */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {filters.map((f) => (
          <button 
            key={f.value} 
            onClick={() => setFilter(f.value)}
            className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all ${
              filter === f.value ? 'bg-brand-500 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-brand-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-24 rounded-2xl" />
          ))}
        </div>
      ) : !orders?.length ? (
        <div className="text-center py-16">
          <Package size={48} className="text-gray-200 mx-auto mb-4" />
          <p className="text-gray-500 font-medium">No orders found</p>
          <Link to="/" className="btn-primary inline-block mt-4 text-sm py-2.5 px-6">Order now</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div 
              key={order.id} 
              className="card p-5 flex items-center gap-4 hover:shadow-md transition-all group relative bg-white border border-gray-100 rounded-2xl"
            >
              {/* Left Side Visual: Logo */}
              <div className="w-12 h-12 bg-brand-50 rounded-xl flex items-center justify-center text-2xl flex-shrink-0 overflow-hidden">
                {order.restaurant_logo ? <img src={order.restaurant_logo} alt="" className="w-full h-full object-cover" /> : '🍽️'}
              </div>

              {/* Main Info Blocks wrapped safely inside clickable detail link */}
              <Link to={`/orders/${order.id}`} className="flex-1 min-w-0 group-hover:cursor-pointer">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-gray-900 group-hover:text-brand-500 transition-colors">{order.restaurant_name}</p>
                  <ChevronRight size={16} className="text-gray-400 group-hover:text-brand-500 transition-colors flex-shrink-0 ml-1" />
                </div>
                <p className="text-xs text-gray-500 mt-0.5">#{order.order_number} · {order.item_count} items · ₹{order.total}</p>
                
                <div className="flex items-center gap-2 mt-2">
                  <span className={STATUS_COLORS[order.status] || 'badge bg-gray-100 text-gray-600'}>
                    {order.status.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <Clock size={11} />{new Date(order.created_at).toLocaleDateString()}
                  </span>
                </div>
              </Link>

              {/* STEP 11: Render Isolated Reorder Actions panel block */}
              <div className="flex-shrink-0 pl-2 border-l border-gray-100">
                <ReorderButton order={order} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}