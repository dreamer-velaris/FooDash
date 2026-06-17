// frontend/src/store/cartStore.js
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useCartStore = create(
  persist(
    (set, get) => ({
      // ── State ───────────────────────────────────────────────────────────────
      items:      [],        // [{ id, name, basePrice, extraCost, price, quantity, customizations, subtotal, _customKey }]
      restaurant: null,      // { id, name, delivery_fee, latitude, longitude }
      isOpen:     false,     

      // ── Getters ────────────────────────────────────────────────────────────
      getItemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
      
      getSubtotal: () => get().items.reduce((sum, i) => sum + Number(i.subtotal ?? 0), 0),
      
      getTotal: () => {
        const subtotal = get().getSubtotal();
        const taxes = subtotal * 0.05; 
        const deliveryFee = Number(get().restaurant?.delivery_fee ?? 0);
        return subtotal + taxes + deliveryFee;
      },

      get total() { return get().getTotal(); },
      get itemCount() { return get().getItemCount(); },

      // ── Actions ─────────────────────────────────────────────────────────────
      addItem: (item, customizations = [], quantity = 1, forceId, forceName, forceFee) => {
        const { restaurant } = get();

        const targetRestId = forceId || item.restaurant_id || item.restaurantId;
        const targetRestName = forceName || item.restaurant_name || item.restaurantName || '';
        const targetDeliveryFee = Number(forceFee ?? item.delivery_fee ?? item.deliveryFee ?? item.restaurant_delivery_fee ?? 0);
        
        const targetLat = Number(item.latitude || item.restaurant_lat || item.lat || restaurant?.latitude || 0);
        const targetLng = Number(item.longitude || item.restaurant_lng || item.lng || restaurant?.longitude || 0);

        if (restaurant && restaurant.id !== targetRestId) {
          if (!window.confirm(`Your cart has items from ${restaurant.name}. Starting a new cart from ${targetRestName}?`)) {
            return 'cancelled';
          }
          set({ items: [], restaurant: null });
        }

        // Extract true un-customized price smoothly
        const cleanBasePrice = Number(item.basePrice || item.rawPrice || (item.customizations ? (Number(item.price) - (item.extraCost || 0)) : item.price) || 0);

        // Derive customizations modifier summary
        const extraCost = customizations.length > 0 
          ? customizations.reduce((sum, c) => sum + Number(c.price_modifier ?? c.price ?? 0), 0)
          : Number(item.extraCost || 0);

        const totalUnitCost = cleanBasePrice + extraCost;

        // Generate dynamic customized validation match-key
        const customKey = item._customKey || JSON.stringify(
          [...customizations].sort((a, b) => {
            const keyA = a?.option || a?.name || '';
            const keyB = b?.option || b?.name || '';
            return keyA.localeCompare(keyB);
          })
        );

        set((state) => {
          // Look for an exact match on item ID AND customizations layout
          const existing = state.items.find(
            i => i.id === item.id && i._customKey === customKey
          );

          if (existing) {
            return {
              items: state.items.map(i =>
                i === existing
                  ? { ...i, quantity: i.quantity + quantity, subtotal: i.price * (i.quantity + quantity) }
                  : i
              ),
              restaurant: state.restaurant, 
            };
          }

          return {
            items: [
              ...state.items,
              {
                id: item.id,
                name: item.name,
                basePrice: cleanBasePrice,
                extraCost: extraCost,
                price: totalUnitCost, 
                quantity,
                customizations: customizations.length > 0 ? customizations : (item.customizations || null),
                subtotal: totalUnitCost * quantity,
                _customKey: customKey,
              },
            ],
            restaurant: state.restaurant ?? {
              id: targetRestId,
              name: targetRestName,
              delivery_fee: targetDeliveryFee,
              latitude: targetLat || null,
              longitude: targetLng || null,
            },
          };
        });
        return 'added';
      },

      // 🟢 FIXED: Gracefully accepts unique Line Identifier hashes from Drawers or pure ID/Key pairs
      removeItem: (itemId, customKey) => {
        set((state) => {
          const updated = state.items.map((i) => {
            // Match via exact composite key parameter or check if the custom hash was passed directly as itemId
            const matchesKey = customKey ? (i._customKey === customKey) : (i._customKey === itemId);
            const matchesId = i.id === itemId || matchesKey;

            if (matchesId || (i.id === itemId && i._customKey === (customKey || '[]'))) {
              const nextQty = i.quantity - 1;
              return { ...i, quantity: nextQty, subtotal: i.price * nextQty };
            }
            return i;
          }).filter(i => i.quantity > 0);

          return {
            items: updated,
            restaurant: updated.length === 0 ? null : state.restaurant,
          };
        });
      },

      // 🟢 FIXED: Clean alignment for target mutations
      deleteItem: (itemId, customKey) => {
        set((state) => {
          const updated = state.items.filter((i) => {
            if (customKey) return !(i.id === itemId && i._customKey === customKey);
            return !(i.id === itemId || i._customKey === itemId);
          });
          return {
            items: updated,
            restaurant: updated.length === 0 ? null : state.restaurant,
          };
        });
      },

      updateQuantity: (itemId, customKey, quantity) => {
        if (quantity <= 0) {
          get().removeItem(itemId, customKey);
          return;
        }
        set((state) => ({
          items: state.items.map((i) => {
            const matchesKey = customKey ? (i._customKey === customKey) : (i._customKey === itemId);
            return (i.id === itemId && matchesKey) || i._customKey === itemId
              ? { ...i, quantity, subtotal: i.price * quantity }
              : i;
          }),
          restaurant: state.restaurant,
        }));
      },

      clearCart: () => set({ items: [], restaurant: null }),
      openCart:  () => set({ isOpen: true }),   
      closeCart: () => set({ isOpen: false }),

      setItems: (items) => set((state) => ({ 
        items: items.map(i => ({
          ...i,
          _customKey: i._customKey || JSON.stringify(i.customizations || [])
        })),
        restaurant: state.restaurant 
      })),
      
      setRestaurant: (r) => set({ 
        restaurant: r ? {
          id: r.id || r.restaurantId,
          name: r.name || r.restaurantName,
          delivery_fee: Number(r.delivery_fee || r.deliveryFee || 0),
          latitude: Number(r.latitude || r.restaurant_lat || 0) || null,
          longitude: Number(r.longitude || r.restaurant_lng || 0) || null,
        } : null
      }),
    }),
    {
      name: 'foodash-cart',
      partialize: (state) => ({
        items:      state.items,
        restaurant: state.restaurant,
      }),
    }
  )
);

export default useCartStore;