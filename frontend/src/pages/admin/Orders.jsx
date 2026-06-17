import { useState } from 'react';
import { useQuery } from 'react-query';
import { adminAPI } from '../../api';

const STATUS_BADGE = {
  pending: 'status-pending', confirmed: 'status-confirmed', preparing: 'status-preparing',
  ready_for_pickup: 'status-ready_for_pickup', picked_up: 'status-picked_up',
  out_for_delivery: 'status-out_for_delivery', delivered: 'status-delivered',
  cancelled: 'status-cancelled', refunded: 'badge bg-gray-100 text-gray-600',
};

const PAYMENT_BADGE = {
  paid: 'badge bg-green-100 text-green-700', pending: 'badge bg-yellow-100 text-yellow-700',
  failed: 'badge bg-red-100 text-red-700', refunded: 'badge bg-gray-100 text-gray-600',
};

export default function AdminOrders() {
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery(
    ['admin-orders', statusFilter],
    () => adminAPI.getOrders({ status: statusFilter }),
    { select: r => r.data.data }
  );

  const statuses = [
    '', 'pending', 'confirmed', 'preparing', 'ready_for_pickup',
    'picked_up', 'out_for_delivery', 'delivered', 'cancelled',
  ];

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">All Orders</h1>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {statuses.map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-all ${
              statusFilter === s ? 'bg-brand-500 text-white' : 'bg-white text-gray-600 border border-gray-200'
            }`}>
            {s || 'All'}
          </button>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[800px]">
          <thead>
            <tr className="text-gray-400 text-xs border-b border-gray-100 bg-gray-50">
              {['Order #','Customer','Restaurant','Agent','Status','Payment','Amount','Date'].map(h => (
                <th key={h} className="text-left px-5 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? Array.from({length:8}).map((_,i) => (
              <tr key={i}><td colSpan={8} className="px-5 py-3"><div className="skeleton h-5 rounded" /></td></tr>
            )) : data?.map((o) => (
              <tr key={o.id} className="hover:bg-gray-50">
                <td className="px-5 py-3 font-mono text-xs text-gray-600">#{o.order_number}</td>
                <td className="px-5 py-3 font-medium text-gray-900">{o.customer_name}</td>
                <td className="px-5 py-3 text-gray-600">{o.restaurant_name}</td>
                <td className="px-5 py-3 text-gray-500 text-xs">{o.agent_name || '—'}</td>
                <td className="px-5 py-3">
                  <span className={STATUS_BADGE[o.status] || 'badge bg-gray-100 text-gray-600'}>
                    {o.status.replace(/_/g,' ')}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={PAYMENT_BADGE[o.payment_status] || 'badge bg-gray-100 text-gray-600'}>
                    {o.payment_status}
                  </span>
                </td>
                <td className="px-5 py-3 font-bold text-gray-900">₹{o.total}</td>
                <td className="px-5 py-3 text-gray-400 text-xs">{new Date(o.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && !data?.length && <div className="text-center py-12 text-gray-400">No orders found</div>}
      </div>
    </div>
  );
}
