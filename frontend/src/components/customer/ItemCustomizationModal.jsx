// components/customer/ItemCustomizationModal.jsx
// Shown when a customer taps "Add" on any menu item that has option groups.
// If no options exist, caller should add to cart directly without showing this.
//
// Props:
//   item      – { id, name, price, description, is_veg }
//   onClose   – () => void
//   onConfirm – (item, selectedOptions, totalPrice, quantity) => void

import { useState, useEffect } from 'react';
import { useQuery } from 'react-query';
import { X, Plus, Minus, ShoppingBag, Loader } from 'lucide-react';
import axios from 'axios';

// ── Fetch option groups for an item ─────────────────────────────────────────
const fetchItemOptions = async (itemId) => {
  const res = await axios.get(`/api/menu-items/${itemId}/options`);
  return res.data.data; // array of groups, each with options array
};

export default function ItemCustomizationModal({ item, onClose, onConfirm }) {
  const [quantity, setQuantity] = useState(1);
  // { [groupId]: optionId | optionId[] }
  const [selections, setSelections] = useState({});
  const [error, setError] = useState('');

  const { data: groups, isLoading } = useQuery(
    ['item-options', item.id],
    () => fetchItemOptions(item.id),
    {
      onSuccess: (groups) => {
        // Pre-select defaults
        const defaults = {};
        for (const g of groups) {
          const defaultOption = g.options.find(o => o.is_default && o.is_available);
          if (defaultOption) {
            defaults[g.id] = g.selection_type === 'single'
              ? defaultOption.id
              : [defaultOption.id];
          } else if (g.selection_type === 'multiple') {
            defaults[g.id] = [];
          }
        }
        setSelections(defaults);
      }
    }
  );

  // ── Price calculation ──────────────────────────────────────────────────────
  const extraCost = () => {
    if (!groups) return 0;
    let extra = 0;
    for (const g of groups) {
      const sel = selections[g.id];
      if (!sel) continue;
      const ids = Array.isArray(sel) ? sel : [sel];
      for (const id of ids) {
        const opt = g.options.find(o => o.id === id);
        if (opt) extra += Number(opt.price_modifier);
      }
    }
    return extra;
  };

  const unitPrice  = Number(item.price) + extraCost();
  const totalPrice = unitPrice * quantity;

  // ── Selection handlers ────────────────────────────────────────────────────
  const handleSingle = (groupId, optionId) => {
    setSelections(s => ({ ...s, [groupId]: optionId }));
  };

  const handleMultiple = (group, optionId) => {
    setSelections(s => {
      const current = s[group.id] ?? [];
      if (current.includes(optionId)) {
        return { ...s, [group.id]: current.filter(id => id !== optionId) };
      }
      if (current.length >= group.max_selections) {
        setError(`Max ${group.max_selections} selections for "${group.name}"`);
        setTimeout(() => setError(''), 2000);
        return s;
      }
      return { ...s, [group.id]: [...current, optionId] };
    });
  };

  // ── Validation ─────────────────────────────────────────────────────────────
  const validate = () => {
    if (!groups) return true;
    for (const g of groups) {
      if (!g.is_required) continue;
      const sel = selections[g.id];
      if (!sel || (Array.isArray(sel) && sel.length < (g.min_selections || 1))) {
        setError(`Please choose an option for "${g.name}"`);
        return false;
      }
    }
    return true;
  };

  const handleConfirm = () => {
    if (!validate()) return;
    
    const chosen = [];
    if (groups) {
      for (const g of groups) {
        const sel = selections[g.id];
        if (!sel) continue;
        const ids = Array.isArray(sel) ? sel : [sel];
        for (const id of ids) {
          const opt = g.options.find(o => o.id === id);
          if (opt) {
            chosen.push({ 
              group: g.name, 
              option: opt.name, 
              price_modifier: Number(opt.price_modifier) 
            });
          }
        }
      }
    }

    // 🟢 FIX: Create a pristine item structural copy with base catalog numbers explicitly preserved
    const standardizedItemPayload = {
      ...item,
      basePrice: Number(item.price), // Lock original numeric base price 
      price: Number(item.price)      // Keep base unmutated 
    };

    onConfirm(standardizedItemPayload, chosen, totalPrice, quantity);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Sheet */}
      {/* 🌟 FIXED: Added target attribute data-tour="customization-modal-sheet" so it is fully unblocked */}
      <div 
        data-tour="customization-modal-sheet"
        className="relative bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[90vh] flex flex-col shadow-2xl"
      >

        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-gray-100">
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-center gap-2 mb-1">
              <span className={`w-4 h-4 rounded-sm border-2 flex-shrink-0 ${
                item.is_veg ? 'border-green-600' : 'border-red-600'
              }`}>
                <span className={`block w-2 h-2 rounded-full m-0.5 ${
                  item.is_veg ? 'bg-green-600' : 'bg-red-600'
                }`} />
              </span>
              <h2 className="font-bold text-gray-900 text-lg leading-tight">{item.name}</h2>
            </div>
            {item.description && <p className="text-sm text-gray-400">{item.description}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 flex-shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Option groups — scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-gray-400">
              <Loader size={24} className="animate-spin mr-2" />
              Loading options...
            </div>
          ) : groups?.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-4">
              No customizations available for this item.
            </p>
          ) : (
            groups?.map((group) => (
              <div key={group.id}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 text-sm">{group.name}</h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {group.selection_type === 'single'
                        ? 'Choose one'
                        : `Choose up to ${group.max_selections}`}
                      {group.is_required && (
                        <span className="ml-1.5 text-red-500 font-medium">Required</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {group.options
                    .filter(o => o.is_available)
                    .map((option) => {
                      const isSingle   = group.selection_type === 'single';
                      const isSelected = isSingle
                        ? selections[group.id] === option.id
                        : (selections[group.id] ?? []).includes(option.id);

                      return (
                        <button
                          key={option.id}
                          onClick={() =>
                            isSingle
                              ? handleSingle(group.id, option.id)
                              : handleMultiple(group, option.id)
                          }
                          className={`w-full flex items-center justify-between p-3 rounded-xl border-2 transition-all text-left cursor-pointer ${
                            isSelected
                              ? 'border-green-500 bg-green-50'
                              : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                              isSelected ? 'border-green-500' : 'border-gray-300'
                            }`}>
                              {isSelected && (
                                <span className={`block rounded-full ${
                                  isSingle ? 'w-2 h-2 bg-green-500' : 'w-2.5 h-2.5 bg-green-500'
                                }`} />
                              )}
                            </span>
                            <span className="text-sm font-medium text-gray-800">
                              {option.name}
                            </span>
                          </div>
                          {Number(option.price_modifier) !== 0 && (
                            <span className={`text-sm font-semibold ${
                              Number(option.price_modifier) > 0 ? 'text-gray-600' : 'text-green-600'
                            }`}>
                              {Number(option.price_modifier) > 0 ? '+' : ''}₹{Number(option.price_modifier)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mx-5 mb-2 px-4 py-2 bg-red-50 text-red-600 text-sm rounded-xl">
            {error}
          </div>
        )}

        {/* Footer: quantity + add to cart */}
        <div className="p-5 border-t border-gray-100 flex items-center gap-4">
          <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
            <button
              onClick={() => setQuantity(q => Math.max(1, q - 1))}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white shadow-sm hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
              disabled={quantity === 1}
            >
              <Minus size={14} />
            </button>
            <span className="w-6 text-center font-bold text-gray-900 text-sm">{quantity}</span>
            <button
              onClick={() => setQuantity(q => q + 1)}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-white shadow-sm hover:bg-gray-50 cursor-pointer"
            >
              <Plus size={14} />
            </button>
          </div>

          <button
            onClick={handleConfirm}
            data-tour="modal-confirm-add"
            className="flex-1 btn-primary py-3 flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
          >
            <ShoppingBag size={16} />
            Add to Cart — ₹{totalPrice.toFixed(0)}
          </button>
        </div>
      </div>
    </div>
  );
}