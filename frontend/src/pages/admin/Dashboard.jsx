import { useQuery } from 'react-query';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Users, Store, ShoppingBag, IndianRupee, TrendingUp, Clock } from 'lucide-react';
import { adminAPI } from '../../api';
import { format } from 'date-fns';

const STATUS_BADGE = {
  pending: 'status-pending', confirmed: 'status-confirmed', preparing: 'status-preparing',
  out_for_delivery: 'status-out_for_delivery', delivered: 'status-delivered', cancelled: 'status-cancelled',
};

function StatCard({ icon: Icon, label, value, sub, color = 'brand' }) {
  const colors = {
    brand: 'bg-brand-500', green: 'bg-green-500', blue: 'bg-blue-500',
    purple: 'bg-purple-500', yellow: 'bg-yellow-500',
  };
  return (
    <div className="card p-5">
      <div className={`w-11 h-11 ${colors[color]} rounded-xl flex items-center justify-center mb-4`}>
        <Icon size={22} className="text-white" />
      </div>
      <p className="text-2xl font-extrabold text-gray-900">{value}</p>
      <p className="text-sm font-medium text-gray-500 mt-1">{label}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function AdminDashboard() {
  const { data, isLoading } = useQuery('admin-dashboard', adminAPI.getDashboard, {
    select: r => r.data.data,
    refetchInterval: 60000,
  });

  const chartData = data?.revenueChart?.map((d) => ({
    date: format(new Date(d.date), 'MMM d'),
    revenue: parseFloat(d.revenue),
    orders: parseInt(d.orders),
  })) || [];

  if (isLoading) return (
    <div className="p-8 grid grid-cols-4 gap-4">
      {Array.from({length:8}).map((_,i) => <div key={i} className="skeleton h-32 rounded-2xl" />)}
    </div>
  );

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Platform overview</p>
        </div>
        <div className="text-sm text-gray-400">Last updated: {new Date().toLocaleTimeString()}</div>
      </div>

      {/* Revenue stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={IndianRupee} label="Total Revenue" value={`₹${parseFloat(data?.revenue?.total_revenue || 0).toLocaleString()}`} color="green" />
        <StatCard icon={TrendingUp}  label="Today's Revenue" value={`₹${parseFloat(data?.revenue?.today_revenue || 0).toLocaleString()}`} color="brand" />
        <StatCard icon={ShoppingBag} label="Total Orders" value={data?.orders?.total_orders || 0} color="blue" />
        <StatCard icon={ShoppingBag} label="Active Orders" value={data?.orders?.active_orders || 0} sub="in progress" color="yellow" />
      </div>

      {/* User/restaurant stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Users} label="Total Users" value={data?.users?.total_users || 0} color="purple" />
        <StatCard icon={Users} label="Customers" value={data?.users?.customers || 0} />
        <StatCard icon={Store} label="Restaurants" value={data?.restaurants?.total || 0} color="brand" />
        <StatCard icon={Users} label="Delivery Agents" value={data?.users?.delivery_agents || 0} color="green" />
      </div>

      {/* Revenue chart */}
      <div className="card p-6 mb-6">
        <h2 className="font-bold text-gray-900 mb-6">Revenue (Last 7 Days)</h2>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f97316" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
            <XAxis dataKey="date" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
            <Tooltip formatter={(v) => [`₹${v}`, 'Revenue']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
            <Area type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={2.5} fill="url(#rev)" dot={{ fill: '#f97316', r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Recent orders */}
      <div className="card">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-bold text-gray-900">Recent Orders</h2>
          <Clock size={16} className="text-gray-400" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-400 text-xs border-b border-gray-100">
                <th className="text-left px-6 py-3 font-medium">Order</th>
                <th className="text-left px-6 py-3 font-medium">Customer</th>
                <th className="text-left px-6 py-3 font-medium">Restaurant</th>
                <th className="text-left px-6 py-3 font-medium">Status</th>
                <th className="text-right px-6 py-3 font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {data?.recentOrders?.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-3 font-mono text-xs text-gray-600">#{o.order_number}</td>
                  <td className="px-6 py-3 font-medium text-gray-900">{o.customer_name}</td>
                  <td className="px-6 py-3 text-gray-600">{o.restaurant_name}</td>
                  <td className="px-6 py-3">
                    <span className={STATUS_BADGE[o.status] || 'badge bg-gray-100 text-gray-600'}>
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right font-bold text-gray-900">₹{o.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
