// components/customer/PriceComparison.jsx
// Two exports:
//   1. PriceComparisonBadge  — compact "Save ₹X vs Swiggy" pill for restaurant header
//   2. PriceComparisonRow    — per-item price comparison shown on menu item card
//   3. PriceComparisonDrawer — full breakdown sheet triggered from item or restaurant

import { useState } from 'react';
import { useQuery } from 'react-query';
import { TrendingDown, X, Info, ChevronDown, ChevronUp } from 'lucide-react';
import axios from 'axios';

// ── Agent brand config ────────────────────────────────────────────────────────
const AGENTS = {
  swiggy: {
    label: 'Swiggy',
    color: 'text-orange-500',
    bg:    'bg-orange-50',
    border:'border-orange-200',
  },
  zomato: {
    label: 'Zomato',
    color: 'text-red-500',
    bg:    'bg-red-50',
    border:'border-red-200',
  },
};

// ── 1. Restaurant-level savings badge ────────────────────────────────────────
export function PriceComparisonBadge({ restaurantId }) {
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery(
    ['restaurant-price-summary', restaurantId],
    () => axios.get(`/api/restaurants/${restaurantId}/price-comparison`).then(r => r.data.data),
    { staleTime: 1000 * 60 * 5 }
  );

  if (isLoading || !data?.length) return null;

  // Pick the biggest average saving (usually Swiggy)
  const best = data.reduce((a, b) =>
    Number(a.avg_item_saving) > Number(b.avg_item_saving) ? a : b
  );
  const saving = Math.round(Number(best.avg_item_saving));
  if (saving <= 0) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full
                   bg-green-50 border border-green-200 text-green-700
                   text-xs font-semibold hover:bg-green-100 transition-colors"
      >
        <TrendingDown size={13} />
        Up to ₹{saving} cheaper than {AGENTS[best.agent_name]?.label ?? best.agent_name}
        <Info size={11} className="opacity-60" />
      </button>

      {open && (
        <PriceComparisonDrawer
          title="Why order here?"
          rows={data}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

// ── 2. Per-item price comparison row ─────────────────────────────────────────
export function PriceComparisonRow({ itemId, ourPrice }) {
  const [expanded, setExpanded] = useState(false);

  const { data, isLoading } = useQuery(
    ['item-price-comparison', itemId],
    () => axios.get(`/api/menu-items/${itemId}/price-comparison`).then(r => r.data.data),
    { staleTime: 1000 * 60 * 5, enabled: expanded }
  );

  const hasData = data?.competitors?.length > 0;

  return (
    <div className="mt-2">
      <button
        onClick={() => setExpanded(e => !e)}
        className="flex items-center gap-1 text-xs text-green-600 font-medium hover:text-green-700"
      >
        <TrendingDown size={12} />
        Compare prices
        {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {expanded && (
        <div className="mt-2 rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2">
          {/* Our price */}
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-green-700">🏠 FooDash</span>
            <span className="font-bold text-gray-900">₹{Number(ourPrice).toFixed(0)}</span>
          </div>

          {isLoading && (
            <p className="text-xs text-gray-400">Loading competitor prices...</p>
          )}

          {hasData && data.competitors.map((c) => {
            const agent   = AGENTS[c.agent_name] ?? { label: c.agent_name, color: 'text-gray-500', bg: 'bg-gray-50', border: 'border-gray-200' };
            const diff    = Number(c.agent_price) - Number(ourPrice);
            const cheaper = diff > 0;

            return (
              <div key={c.agent_name} className="flex items-center justify-between text-sm">
                <span className={`font-medium ${agent.color}`}>
                  {agent.label}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 line-through text-xs">
                    ₹{Number(c.agent_price).toFixed(0)}
                  </span>
                  {cheaper && (
                    <span className="text-green-600 text-xs font-semibold bg-green-50 px-1.5 py-0.5 rounded-full">
                      You save ₹{diff.toFixed(0)}
                    </span>
                  )}
                  {!cheaper && diff < 0 && (
                    <span className="text-gray-400 text-xs">
                      ₹{Math.abs(diff).toFixed(0)} cheaper there
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          <p className="text-xs text-gray-400 pt-1 border-t border-gray-100">
            Prices last updated {data?.competitors?.[0]?.fetched_at
              ? new Date(data.competitors[0].fetched_at).toLocaleDateString()
              : 'recently'}. Delivery fees not included above.
          </p>
        </div>
      )}
    </div>
  );
}

// ── 3. Full comparison drawer (restaurant-level) ──────────────────────────────
export function PriceComparisonDrawer({ title, rows, onClose }) {
  // rows = [{ agent_name, avg_item_saving, avg_their_fee, our_fee, items_compared }]
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl p-6 shadow-2xl">

        <div className="flex items-center justify-between mb-5">
          <h2 className="font-bold text-gray-900 text-lg">
            {title ?? 'Price Comparison'}
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-sm text-gray-500 mb-5">
          Based on {rows[0]?.items_compared ?? '—'} menu items compared across platforms.
        </p>

        {/* FooDash column */}
        <div className="bg-green-50 border border-green-200 rounded-2xl p-4 mb-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-lg">🏠</span>
            <span className="font-bold text-green-700 text-base">FooDash</span>
            <span className="ml-auto text-xs bg-green-600 text-white px-2 py-0.5 rounded-full font-semibold">
              Best price
            </span>
          </div>
          <p className="text-sm text-green-700">
            Delivery fee: <strong>₹{rows[0]?.our_fee ?? '—'}</strong>
          </p>
          <p className="text-xs text-green-600 mt-1">
            No platform commission charged to restaurants, so they pass savings to you.
          </p>
        </div>

        {/* Competitor columns */}
        {rows.map((row) => {
          const agent   = AGENTS[row.agent_name] ?? { label: row.agent_name, color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200' };
          const saving  = Math.round(Number(row.avg_item_saving));
          const feeDiff = Math.round(Number(row.avg_their_fee) - Number(row.our_fee));

          return (
            <div
              key={row.agent_name}
              className={`${agent.bg} border ${agent.border} rounded-2xl p-4 mb-3`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className={`font-bold text-base ${agent.color}`}>{agent.label}</span>
              </div>
              <div className="space-y-1 text-sm">
                <p className="text-gray-600">
                  Avg. item price:{' '}
                  <strong className={saving > 0 ? 'text-red-500' : 'text-gray-800'}>
                    ₹{saving > 0 ? `+${saving}` : saving} per item vs FooDash
                  </strong>
                </p>
                <p className="text-gray-600">
                  Avg. delivery fee:{' '}
                  <strong>₹{Math.round(Number(row.avg_their_fee))}</strong>
                  {feeDiff > 0 && (
                    <span className="text-red-400 text-xs ml-1">(₹{feeDiff} more)</span>
                  )}
                </p>
              </div>
            </div>
          );
        })}

        <p className="text-xs text-gray-400 text-center mt-4">
          Prices are estimates and may vary. Last fetched recently.
        </p>
      </div>
    </div>
  );
}