// pages/customer/LoyaltyPage.jsx
// Shows points balance, rupee value, transaction history, and how to earn more.

import { useQuery } from 'react-query';
import { Gift, TrendingUp, ArrowUpCircle, ArrowDownCircle, Star, Zap } from 'lucide-react';
import axios from 'axios';

const fetchLoyalty = () =>
  axios.get('/api/users/me/loyalty').then(r => r.data.data);

const TX_ICONS = {
  earned:   { icon: ArrowUpCircle,   color: 'text-green-500',  bg: 'bg-green-50' },
  redeemed: { icon: ArrowDownCircle, color: 'text-purple-500', bg: 'bg-purple-50' },
  expired:  { icon: ArrowDownCircle, color: 'text-gray-400',   bg: 'bg-gray-50' },
  bonus:    { icon: Star,            color: 'text-yellow-500', bg: 'bg-yellow-50' },
};

export default function LoyaltyPage() {
  const { data, isLoading } = useQuery('loyalty', fetchLoyalty, {
    staleTime: 30000,
  });

  // Fallback structural conversion rate value (₹ per point)
  const DEFAULT_POINT_VALUE = 0.25; 
  
  // Safely derive current active live rate from backend calculations if possible
  const currentPointValue = data?.balance && data?.rupee_value
    ? (Number(data.rupee_value) / Number(data.balance)).toFixed(2)
    : DEFAULT_POINT_VALUE;

  return (
    <div className="p-8 max-w-2xl mx-auto">

      {/* ── Hero balance card ────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl p-6 mb-8 text-white shadow-lg">
        <div className="flex items-center gap-2 mb-4">
          <Gift size={20} className="opacity-80" />
          <p className="text-sm font-medium opacity-80">FooDash Loyalty</p>
        </div>
        <div className="flex items-end gap-3 mb-2">
          <p className="text-5xl font-extrabold">
            {isLoading ? '—' : data?.balance ?? 0}
          </p>
          <p className="text-lg opacity-70 mb-1">points</p>
        </div>
        <p className="text-sm opacity-80">
          Worth <strong>₹{isLoading ? '—' : Number(data?.rupee_value ?? 0).toFixed(2)}</strong> — use at checkout
        </p>
      </div>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-6 shadow-sm">
        <h2 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Zap size={18} className="text-yellow-500" fill="currentColor" />
          How it works
        </h2>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="w-10 h-10 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-2">
              <TrendingUp size={18} className="text-green-600" />
            </div>
            <p className="text-xs font-semibold text-gray-700">Earn</p>
            <p className="text-xs text-gray-400 mt-0.5">1 point per ₹10 spent</p>
          </div>
          <div>
            <div className="w-10 h-10 bg-purple-50 rounded-full flex items-center justify-center mx-auto mb-2">
              <Gift size={18} className="text-purple-600" />
            </div>
            <p className="text-xs font-semibold text-gray-700">Redeem</p>
            <p className="text-xs text-gray-400 mt-0.5">1 point = ₹{currentPointValue} off</p>
          </div>
          <div>
            <div className="w-10 h-10 bg-yellow-50 rounded-full flex items-center justify-center mx-auto mb-2">
              <Star size={18} className="text-yellow-500" fill="currentColor" />
            </div>
            <p className="text-xs font-semibold text-gray-700">Bonus</p>
            <p className="text-xs text-gray-400 mt-0.5">2× points on weekends</p>
          </div>
        </div>
      </div>

      {/* ── Transaction history ───────────────────────────────────────────── */}
      <div>
        <h2 className="font-bold text-gray-900 mb-4">Points History</h2>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-pulse bg-gray-100 h-16 rounded-xl w-full" />
            ))}
          </div>
        ) : !data?.history?.length ? (
          <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 shadow-sm">
            <Gift size={40} className="mx-auto mb-3 opacity-30" />
            <p className="font-medium">No points yet</p>
            <p className="text-sm mt-1">Place your first order to start earning!</p>
          </div>
        ) : (
          <div className="bg-white border border-gray-100 rounded-2xl shadow-sm divide-y divide-gray-50 overflow-hidden">
            {data.history.map((tx, i) => {
              const config = TX_ICONS[tx.type] ?? TX_ICONS.earned;
              const Icon   = config.icon;
              const isPositive = tx.points > 0;

              return (
                <div key={i} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50/50 transition-colors">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${config.bg}`}>
                    <Icon size={16} className={config.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">
                      {tx.description}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(tx.created_at).toLocaleDateString(undefined, {
                        day: 'numeric', month: 'short', year: 'numeric'
                      })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold text-sm ${isPositive ? 'text-green-600' : 'text-gray-500'}`}>
                      {isPositive ? '+' : ''}{tx.points} pts
                    </p>
                    <p className="text-xs text-gray-400">{tx.balance} total</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}