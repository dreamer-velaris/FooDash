import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CheckCircle, Package, ArrowRight, Home } from 'lucide-react';
import { orderAPI } from '../../api';

export default function PaymentSuccess() {
  const { orderId } = useParams();
  const navigate    = useNavigate();
  const [order, setOrder] = useState(null);
  const [apiError, setApiError] = useState(null);

  useEffect(() => {
    if (!orderId) return;
    
    // 🟢 FIX: Call the robust shared view endpoint instead of the tight client-scoped query
    // Replace orderAPI.getOne(orderId) with the client wrapper pointing to /api/orders/:id
    orderAPI.getOne(orderId) 
      .then(res => {
        const orderData = res.data?.data;
        if (!orderData) {
          throw new Error("No data returned from order registry");
        }
        
        console.log("=== SUCCESS PAGE RECEIVED DATA ===", orderData);
        setOrder(orderData);
      })
      .catch((err) => {
        console.error("=== API FETCH FAILED ON SUCCESS PAGE ===", err);
        setApiError(err.response?.data?.message || err.message || "Failed to fetch order details");
      });

    const timer = setTimeout(() => {
      navigate(`/orders/${orderId}`);
    }, 5000);
    return () => clearTimeout(timer);
  }, [orderId, navigate]);

  // 🟢 FIX: Trust backend-calculated totals without re-deriving cost logic
  const getDisplayTotal = () => {
    if (!order) return '0.00';

    if (order.total != null) {
      return Number(order.total).toFixed(2);
    }

    if (order.items && Array.isArray(order.items)) {
      const itemsSum = order.items.reduce(
        (acc, item) => acc + parseFloat(item.subtotal || 0),
        0
      );
      const fee  = parseFloat(order.delivery_fee || 0);
      const tax  = parseFloat(order.taxes || 0);
      const disc = parseFloat(order.discount || 0);
      return (itemsSum + fee + tax - disc).toFixed(2);
    }

    return '0.00';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        {/* Success animation */}
        <div className="flex items-center justify-center mb-6">
          <div className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center shadow-lg shadow-green-200 animate-bounce">
            <CheckCircle size={48} className="text-white" />
          </div>
        </div>

        <h1 className="text-3xl font-extrabold text-gray-900 mb-2">Payment Successful!</h1>
        <p className="text-gray-500 text-lg mb-6">Your order has been placed and confirmed 🎉</p>

        {apiError && (
          <div className="bg-red-50 text-red-700 p-3 rounded-lg mb-4 text-sm font-mono text-left border border-red-200">
            ⚠️ Connection Issue: {apiError}
          </div>
        )}

        {order && (
          <div className="card p-5 mb-6 text-left bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm text-gray-500">Order number</span>
              <span className="font-mono font-bold text-gray-900">#{order.order_number}</span>
            </div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm text-gray-500">Restaurant</span>
              <span className="font-semibold text-gray-900">{order.restaurant_name || "Restaurant"}</span>
            </div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm text-gray-500">Amount paid</span>
              <span className="font-bold text-green-600 text-lg">₹{getDisplayTotal()}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">Status</span>
              <span className="badge bg-green-100 text-green-700 px-2 py-1 rounded-md text-xs font-semibold">Confirmed</span>
            </div>
          </div>
        )}

        <p className="text-sm text-gray-400 mb-6">
          Redirecting to order tracking in 5 seconds...
        </p>

        <div className="flex gap-3">
          <Link to="/" className="btn-secondary flex-1 flex items-center justify-center gap-2 border bg-white rounded-lg p-2 text-gray-700 hover:bg-gray-50">
            <Home size={16} /> Home
          </Link>
          <Link to={`/orders/${orderId}`}
            className="btn-primary flex-1 flex items-center justify-center gap-2 bg-green-600 text-white rounded-lg p-2 font-semibold hover:bg-green-700 transition-colors">
            <Package size={16} /> Track Order <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}