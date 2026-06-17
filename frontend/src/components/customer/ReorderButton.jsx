// components/customer/ReorderButton.jsx
// One-tap reorder from order history. Replays all items + their customizations.

import { useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { RotateCcw, Loader } from 'lucide-react';
import axios from 'axios';
import useCartStore from '../../store/cartStore';
import { orderAPI } from '../../api';

export default function ReorderButton({ order, className = '' }) {
  const { setItems, setRestaurant, openCart } = useCartStore();
  const queryClient = useQueryClient();

  // Fetch full order details (items + customizations) then populate cart
  const { mutate, isLoading } = useMutation(
    () => orderAPI.getDetail(order.id).then(r => r.data.data),
    {
      onSuccess: (fullOrder) => {
        // Use nullish coalescing to default to true if the property is missing from the payload
        const isRestaurantOpen = fullOrder.restaurant_is_open ?? true;

        // Check restaurant is still open
        if (!isRestaurantOpen) {
          toast.error(`${fullOrder.restaurant_name || 'Restaurant'} is currently closed.`);
          return;
        }

        // Map order_items → cart items
        const cartItems = fullOrder.items.map(item => {
          let rawCustoms = item.customizations;
          
          // 🛡️ Handle stringified JSON adapter variance safely
          if (typeof rawCustoms === 'string') {
            try {
              rawCustoms = JSON.parse(rawCustoms);
            } catch (_) {
              rawCustoms = [];
            }
          }

          // Force to an array if it's truthy/an object, fallback to empty array
          const customizations = Array.isArray(rawCustoms) 
            ? rawCustoms 
            : (rawCustoms && typeof rawCustoms === 'object' ? [rawCustoms] : []);
          
          // 🧠 Deeply robust key matching logic:
          // Handles options whether they have an explicit string name, group ID, or option ID
          const customKey = JSON.stringify(
            [...customizations].sort((a, b) => {
              const keyA = String(a?.option || a?.name || a?.id || '');
              const keyB = String(b?.option || b?.name || b?.id || '');
              return keyA.localeCompare(keyB);
            })
          );

          return {
            id:             item.menu_item_id,
            name:           item.name,
            price:          Number(item.price), 
            quantity:       item.quantity,
            customizations: customizations.length > 0 ? customizations : null,
            subtotal:       Number(item.subtotal),
            _customKey:     customKey,
          };
        });

        // Map keys exactly to your store's setRestaurant parameters
        setRestaurant({
          id: fullOrder.restaurant_id,
          name: fullOrder.restaurant_name,
          delivery_fee: fullOrder.delivery_fee || fullOrder.deliveryFee || 0,
          latitude: fullOrder.restaurant_lat || fullOrder.latitude || null,
          longitude: fullOrder.restaurant_lng || fullOrder.longitude || null
        });
        
        setItems(cartItems);
        openCart();

        toast.success('Items added to cart!');
        queryClient.invalidateQueries('cart');
      },
      onError: () => toast.error('Could not reorder. Please try again.'),
    }
  );

  // Stop event bubbling so clicking here doesn't fire parent tracking links
  const handleButtonClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    mutate();
  };

  return (
    <button
      onClick={handleButtonClick}
      disabled={isLoading}
      className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium
                  bg-gray-100 text-gray-700 hover:bg-gray-200
                  disabled:opacity-60 transition-all ${className}`}
    >
      {isLoading
        ? <Loader size={14} className="animate-spin" />
        : <RotateCcw size={14} />
      }
      Reorder
    </button>
  );
}