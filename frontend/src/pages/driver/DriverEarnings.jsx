import { useState } from 'react';
import { useQuery } from 'react-query';
import { IndianRupee, TrendingUp, Package, Calendar, ArrowUpRight } from 'lucide-react';
import { deliveryAPI } from '../../api';

export default function DriverEarnings() {
  const [period, setPeriod] = useState('week');

  const { data: stats } = useQuery('driver-stats', deliveryAPI.getStats, {
    select: r => r.data.data,
  });

  // Earnings history — pass period as query param
  const { data: history, isLoading } = useQuery(
    ['earnings-history', period],
    () => deliveryAPI.getEarningsHistory({ period }),
    { select: r => r.data.data }
  );

  const summaryCards = [
    {
      icon: IndianRupee,
      label: "Today's Payout",
      value: `₹${stats?.today_earnings ?? 0}`,
      sub: `${stats?.today_deliveries ?? 0} runs completed`,
      color: 'text-green-600 bg-green-50',
    },
    {
      icon: TrendingUp,
      label: 'This Month Summary',
      value: `₹${stats?.monthly_earnings ?? 0}`,
      sub: `${stats?.monthly_deliveries ?? 0} runs completed`,
      color: 'text-purple-600 bg-purple-50',
    },
    {
      icon: Package,
      label: 'Total Completed Deliveries',
      value: stats?.total_deliveries ?? 0,
      sub: 'All-time history account',
      color: 'text-blue-600 bg-blue-50',
    },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Earnings & Ledgers</h1>
        <p className="text-sm text-gray-500 mt-0.5">Track your simulated payout distributions and historical order values.</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {summaryCards.map(({ icon: Icon, label, value, sub, color }) => (
          <div key={label} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${color}`}>
              <Icon size={20} />
            </div>
            <p className="text-2xl font-extrabold text-gray-900">{value}</p>
            <p className="text-xs text-gray-400 font-semibold mt-1 uppercase tracking-wider">{label}</p>
            <p className="text-xs text-gray-400 mt-0.5 font-medium">{sub}</p>
          </div>
        ))}
      </div>

      {/* History Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-bold text-gray-900 text-lg">Pulfillment History</h2>
        <div className="flex gap-2">
          {['week', 'month', 'all'].map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${
                period === p
                  ? 'bg-green-600 text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {p === 'all' ? 'All time' : `This ${p}`}
            </button>
          ))}
        </div>
      </div>

      {/* History List */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-gray-100 animate-pulse h-16 rounded-xl" />
          ))}
        </div>
      ) : !history?.length ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 shadow-sm">
          <Calendar size={40} className="mx-auto mb-3 opacity-20" />
          <p className="font-semibold text-gray-700">No entries recorded</p>
          <p className="text-xs mt-0.5 text-gray-400">Fulfill active runs via the delivery panel to update data.</p>
        </div>
      ) : (
        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden">
          {history.map((d) => (
            <div key={d.id} className="flex items-center justify-between px-5 py-4 hover:bg-gray-50/50 transition-colors">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-gray-900">Order #{d.order_number}</p>
                  <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.2 bg-gray-100 text-gray-500 rounded-md">
                    INC INCIDENT
                  </span>
                </div>
                <p className="text-xs text-gray-500 font-medium">
                  {d.restaurant_name} <span className="text-gray-300">➔</span> {d.customer_name || 'Recipient'}
                </p>
                <p className="text-[11px] text-gray-400 font-medium">
                  {new Date(d.delivered_at || d.created_at).toLocaleDateString(undefined, {
                    day: 'numeric', month: 'short', year: 'numeric',
                    hour: '2-digit', minute: '2-digit',
                  })}
                </p>
              </div>
              
              <div className="text-right">
                {/* Shows explicit delivery fee calculation or fallback parameter payout */}
                <p className="text-sm font-black text-green-600 flex items-center justify-end gap-0.5">
                  ₹{d.delivery_fee || '40'}
                  <ArrowUpRight size={12} className="opacity-60" />
                </p>
                <p className="text-xs font-medium text-gray-400 mt-0.5">Basket value: ₹{d.total}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}