import { useNavigate } from 'react-router-dom';
import { X, Plus, Minus, Trash2, ShoppingBag } from 'lucide-react';
import useCartStore from '../../store/cartStore';

export default function CartDrawer({ open, onClose }) {
  const navigate = useNavigate();
  
  const { 
    items, 
    restaurantName, 
    restaurantId, 
    restaurant,
    addItem, 
    removeItem, 
    clearCart, 
    getSubtotal 
  } = useCartStore();

  const subtotal = Number(getSubtotal()) || 0;
  const taxes = subtotal * 0.05;
  const safeDeliveryFee = Number(restaurant?.delivery_fee ?? 0); 
  const total = subtotal + taxes + safeDeliveryFee;

  const handleCheckout = () => {
    onClose();
    navigate('/checkout');
  };

  return (
    <>
      {/* Overlay */}
      {open && <div className="fixed inset-0 bg-black/40 z-50 backdrop-blur-sm" onClick={onClose} />}

      {/* Drawer */}
      {/* 🌟 TOUR TARGET: Attached data-tour="cart-drawer-view" to the main sliding pane wrapper */}
      <div 
        data-tour="cart-drawer-view"
        className={`fixed top-0 right-0 h-full w-full sm:w-96 bg-white z-50 shadow-2xl flex flex-col transition-transform duration-300 ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900">Your Cart</h2>
            {restaurantName || restaurant?.name ? (
              <p className="text-xs text-gray-500">{restaurantName || restaurant?.name}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button onClick={clearCart} className="text-xs text-red-400 hover:text-red-600 font-medium px-2 py-1 rounded-lg hover:bg-red-50 transition-colors">
                Clear
              </button>
            )}
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Items Container */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <ShoppingBag size={48} className="text-gray-200 mb-4" />
              <p className="font-semibold text-gray-500">Your cart is empty</p>
              <p className="text-sm text-gray-400 mt-1">Add items from a restaurant to get started</p>
              <button onClick={onClose} className="btn-primary mt-6 text-sm py-2.5 px-6">Browse restaurants</button>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const rowKey = item._customKey || item.id;
                const customSelections = item.customizations || [];

                return (
                  <div key={rowKey} className="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm truncate">{item.name}</p>
                      
                      {/* RENDER CUSTOMIZATIONS LIST */}
                      {Array.isArray(customSelections) && customSelections.length > 0 && (
                        <div className="mt-1 space-y-0.5 pl-1 border-l border-gray-200">
                          {customSelections.map((c, idx) => (
                            <p key={idx} className="text-[11px] text-gray-500 leading-tight">
                              • {c.option || c.name || c.option_name}
                              {parseFloat(c.price_modifier || c.price || 0) > 0 && (
                                <span className="text-gray-400 ml-1">
                                  (+₹{parseFloat(c.price_modifier || c.price)})
                                </span>
                              )}
                            </p>
                          ))}
                        </div>
                      )}

                      <p className="text-brand-500 font-bold text-sm mt-1.5">
                        ₹{Number(item.subtotal || (item.price * item.quantity)).toFixed(0)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-center">
                      <button
                        onClick={() => removeItem(item.id, item._customKey)}
                        className="w-7 h-7 bg-white border border-gray-200 rounded-lg flex items-center justify-center text-gray-600 hover:border-brand-400 transition-colors"
                      >
                        {item.quantity === 1 ? <Trash2 size={12} className="text-red-400" /> : <Minus size={12} />}
                      </button>
                      
                      <span className="font-bold text-gray-900 w-5 text-center text-sm">{item.quantity}</span>
                      
                      <button
                        onClick={() => addItem(item, customSelections, 1, restaurantId || restaurant?.id, restaurantName || restaurant?.name, safeDeliveryFee)}
                        className="w-7 h-7 bg-brand-500 rounded-lg flex items-center justify-center text-white hover:bg-brand-600 transition-colors"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Summary + Checkout Action Footer */}
        {items.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-4 space-y-3">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Delivery fee</span>
                <span className={safeDeliveryFee === 0 ? 'text-green-500 font-medium' : ''}>
                  {safeDeliveryFee === 0 ? 'Free' : `₹${safeDeliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Taxes (5%)</span><span>₹{taxes.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-gray-900 text-base pt-2 border-t border-gray-100">
                <span>Total</span><span>₹{total.toFixed(2)}</span>
              </div>
            </div>
            {/* 🌟 TOUR TARGET: Added data-tour="cart-go-to-checkout" to the final routing button wrapper */}
            <button 
              data-tour="cart-go-to-checkout"
              onClick={handleCheckout} 
              className="btn-primary w-full text-center"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </>
  );
}