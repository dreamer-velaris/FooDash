import { useState } from 'react';
import { CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { CreditCard, Lock, Loader, CheckCircle } from 'lucide-react';
import { paymentAPI } from '../../api';
import toast from 'react-hot-toast';

const CARD_ELEMENT_OPTIONS = {
  style: {
    base: {
      fontSize: '15px',
      color: '#111827',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSmoothing: 'antialiased',
      '::placeholder': { color: '#9ca3af' },
    },
    invalid: {
      color: '#ef4444',
      iconColor: '#ef4444',
    },
  },
  hidePostalCode: true,
};

// Test card hint shown in dev
const TEST_CARDS = [
  { number: '4242 4242 4242 4242', label: 'Visa — succeeds' },
  { number: '4000 0027 6000 3184', label: 'Visa — requires 3D Secure' },
  { number: '4000 0000 0000 0002', label: 'Visa — always declines' },
];

/**
 * StripePaymentForm
 * Props:
 *   orderId    — UUID of the created order
 *   amount     — total amount (number, in ₹)
 *   onSuccess  — callback when payment succeeds, receives orderId
 *   onError    — callback when payment fails (optional)
 */
export default function StripePaymentForm({ orderId, amount, onSuccess, onError }) {
  const stripe   = useStripe();
  const elements = useElements();
  const [loading,   setLoading]   = useState(false);
  const [cardReady, setCardReady] = useState(false);
  const [showTest,  setShowTest]  = useState(
    !import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY === 'pk_test_placeholder'
  );

  const handlePay = async () => {
    if (!stripe || !elements) {
      toast.error('Stripe is still loading. Please wait a moment.');
      return;
    }
    if (!cardReady) {
      toast.error('Please enter your card details.');
      return;
    }

    setLoading(true);
    try {
      // 1. Create payment intent on backend
      const intentRes = await paymentAPI.createIntent({ order_id: orderId });
      const { clientSecret } = intentRes.data.data;

      if (!clientSecret) {
        throw new Error('No client secret returned from server.');
      }

      // 2. Confirm card payment with Stripe
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement),
        },
      });

      if (error) {
        // Stripe gives user-friendly messages for all card errors
        toast.error(error.message);
        onError?.(error);
        return;
      }

      if (paymentIntent.status === 'succeeded') {
        toast.success('Payment successful! 🎉');
        onSuccess?.(orderId);
      } else if (paymentIntent.status === 'requires_action') {
        // 3D Secure — Stripe.js handles the popup automatically
        toast('Redirecting for 3D Secure verification...', { icon: '🔐' });
        const { error: actionError } = await stripe.handleNextAction({ clientSecret });
        if (actionError) {
          toast.error(actionError.message);
          onError?.(actionError);
        } else {
          toast.success('Payment successful! 🎉');
          onSuccess?.(orderId);
        }
      } else {
        throw new Error(`Unexpected payment status: ${paymentIntent.status}`);
      }

    } catch (err) {
      console.error('Payment error:', err);
      const msg = err.response?.data?.message || err.message || 'Payment failed';
      toast.error(msg);
      onError?.(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Card input */}
      <div className="border-2 border-gray-200 rounded-xl p-4 bg-white focus-within:border-brand-400 transition-colors">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard size={16} className="text-gray-400" />
          <span className="text-sm font-medium text-gray-600">Card details</span>
          <div className="ml-auto flex items-center gap-1">
            {/* Card brand logos as text badges */}
            {['VISA', 'MC', 'AMEX'].map(b => (
              <span key={b} className="text-xs font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded">
                {b}
              </span>
            ))}
          </div>
        </div>
        <CardElement
          options={CARD_ELEMENT_OPTIONS}
          onChange={(e) => {
            setCardReady(e.complete && !e.error);
          }}
        />
      </div>

      {/* Security note */}
      <p className="flex items-center gap-1.5 text-xs text-gray-400">
        <Lock size={12} />
        Secured by Stripe. Your card details are encrypted and never stored on our servers.
      </p>

      {/* Pay button */}
      <button
        type="button"
        onClick={handlePay}
        disabled={loading || !stripe || !cardReady}
        className="btn-primary w-full py-4 text-base flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {loading ? (
          <><Loader size={18} className="animate-spin" /> Processing payment...</>
        ) : (
          <><Lock size={16} /> Pay ₹{Number(amount).toFixed(2)} securely</>
        )}
      </button>

      {/* Test cards hint — only shown when using placeholder key */}
      {showTest && (
        <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-amber-700">🧪 Test Mode — use these card numbers</p>
            <button onClick={() => setShowTest(false)} className="text-amber-400 hover:text-amber-600 text-xs">
              Hide
            </button>
          </div>
          <div className="space-y-1.5">
            {TEST_CARDS.map(c => (
              <div key={c.number} className="flex items-center justify-between">
                <code className="text-xs font-mono text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  {c.number}
                </code>
                <span className="text-xs text-amber-600 ml-2">{c.label}</span>
              </div>
            ))}
            <p className="text-xs text-amber-500 mt-1">Use any future expiry date and any 3-digit CVC</p>
          </div>
        </div>
      )}
    </div>
  );
}