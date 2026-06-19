import { useEffect, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useCartStore from '../../store/cartStore';
import useDemoTourStore, { TOUR_GROUPS } from '../../store/demoTourStore';

// ─── Step definitions ────────────────────────────────────────────────────────

const STEP_GROUPS = {
  home: [
    {
      target: '[data-tour="logo"]',
      title: 'Welcome to FooDash! 👋',
      content: "Let's take a quick tour so you know your way around.",
      placement: 'bottom',
    },
    {
      target: '[data-tour="location-picker"]',
      content: 'Set your delivery location so we can show restaurants near you.',
      placement: 'bottom',
    },
    {
      target: '[data-tour="search-bar"]',
      content: 'Search for a restaurant or cuisine by name.',
      placement: 'bottom',
    },
    {
      target: '[data-tour="cuisine-filters"]',
      content: 'Or tap a cuisine to filter the list instantly.',
      placement: 'bottom',
    },
    {
      target: '[data-tour="first-restaurant-card"]',
      content: 'This is a restaurant card — click it to open the menu and continue the tour!',
      placement: 'top',
    },
  ],
  'detail-add': [
    {
      target: '[data-tour="first-menu-item-add"]',
      content: 'Tap the + button to add an item to your cart — go ahead and try it!',
      placement: 'left',
    },
    {
      target: '[data-tour="customization-modal-sheet"]',
      content: 'Here you can customize your choice with our variety of options! Adjust your selections, change quantities, then tap Next.',
      placement: 'right',
    },
    {
      target: '[data-tour="modal-confirm-add"]',
      content: 'Satisfied with your variations? Click here to add the customized choice directly into your order tracking list!',
      placement: 'top',
    },
  ],
  'detail-cart': [
    {
      // 🌟 Step 8: Highlights the navbar cart option
      target: '[data-tour="view-cart-bar"]',
      content: "Nice! Here is your cart option on the top bar. Click on it to see what you've added!",
      placement: 'bottom',
    },
    {
      // 🌟 Step 9: Shows the open cart drawer/dropdown view
      target: '[data-tour="cart-drawer-view"]',
      content: 'Here you can review your complete cart summary list!',
      placement: 'left',
    },
    {
      // 🌟 Step 10: Highlights the button that routes to checkout page
      target: '[data-tour="cart-go-to-checkout"]',
      content: "Ready to order? Tap right here to move forward to the secure checkout terminal.",
      placement: 'top',
    },
  ],
  checkout: [
    {
      target: '[data-tour="checkout-map"]',
      content: 'Drag the pin, or tap anywhere on the map, to set your exact delivery location.',
      placement: 'bottom',
    },
    {
      // 🌟 Step 12: Points out loyalty logic calculation
      target: '[data-tour="loyalty-points-section"]',
      content: 'Apply your loyalty points here! They are automatically deducted from your cart item total, and taxes are calculated right after on that adjusted remaining balance.',
      placement: 'right',
    },
    {
      // 🌟 Step 13: Order breakdown items and costs
      target: '[data-tour="checkout-summary-bill"]',
      content: 'Review your items and the final computed cost breakdown right here.',
      placement: 'top',
    },
    {
      // 🌟 Step 14: Payment options selector
      target: '[data-tour="payment-methods-box"]',
      content: 'Select your preferred layout option here: choose Cash on Delivery (COD) or enter your card details.',
      placement: 'top',
    },
    {
      target: '[data-tour="place-order-button"]',
      content: "Everything looks pristine! Click here to place your order. That's the complete loop — enjoy your food! 🎉",
      placement: 'top',
    },
  ],
};

// ─── Global step maths ───────────────────────────────────────────────────────

const GROUP_STEP_OFFSETS = TOUR_GROUPS.reduce((acc, group, i) => {
  acc[i] = i === 0 ? 0 : acc[i - 1] + (STEP_GROUPS[TOUR_GROUPS[i - 1].key] || []).length;
  return acc;
}, {});

const TOTAL_STEPS = TOUR_GROUPS.reduce(
  (sum, group) => sum + (STEP_GROUPS[group.key] || []).length,
  0,
);

function globalStepNumber(groupIndex, stepIndex) {
  return GROUP_STEP_OFFSETS[groupIndex] + stepIndex + 1;
}

// ─── Target tracking ─────────────────────────────────────────────────────────

function useTargetRect(selector, active) {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!active || !selector) {
      setRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(selector);
      if (!el) { setRect(null); return; }
      const r = el.getBoundingClientRect();
      setRect((prev) =>
        prev &&
        prev.top === r.top &&
        prev.left === r.left &&
        prev.width === r.width &&
        prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height },
      );
    };

    measure();
    const interval = setInterval(measure, 150);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [selector, active]);

  return rect;
}

// ─── Spotlight overlay ───────────────────────────────────────────────────────

const OVERLAY_BG = 'rgba(15, 23, 42, 0.72)';
const PAD = 10;
const RING_RADIUS = 12;

function SpotlightOverlay({ rect }) {
  const hx = rect.left - PAD;
  const hy = rect.top - PAD;
  const hw = rect.width + PAD * 2;
  const hh = rect.height + PAD * 2;

  const base = {
    position: 'fixed',
    background: OVERLAY_BG,
    zIndex: 9998,
  };

  return (
    <>
      <div style={{ ...base, top: 0, left: 0, right: 0, height: Math.max(hy, 0) }} />
      <div style={{ ...base, top: hy + hh, left: 0, right: 0, bottom: 0 }} />
      <div style={{ ...base, top: hy, left: 0, width: Math.max(hx, 0), height: hh }} />
      <div style={{ ...base, top: hy, left: hx + hw, right: 0, height: hh }} />

      <div
        style={{
          position: 'fixed',
          top: hy,
          left: hx,
          width: hw,
          height: hh,
          borderRadius: RING_RADIUS,
          boxShadow: '0 0 0 3px #f97316, 0 0 0 6px rgba(249,115,22,0.25)',
          zIndex: 9999,
          pointerEvents: 'none',
          animation: 'tourPulse 2s ease-in-out infinite',
        }}
      />
    </>
  );
}

// ─── Tooltip positioning ─────────────────────────────────────────────────────

const TOOLTIP_W = 320;
const GAP = 14;

function tooltipStyle(rect, placement) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cx = Math.min(Math.max(rect.left + rect.width / 2, TOOLTIP_W / 2 + 16), vw - TOOLTIP_W / 2 - 16);
  const cy = rect.top + rect.height / 2;

  switch (placement) {
    case 'left':
      return {
        top: cy,
        left: Math.max(rect.left - GAP, 16),
        transform: 'translate(-100%, -50%)',
      };
    case 'right':
      return {
        top: cy,
        left: Math.min(rect.left + rect.width + GAP, vw - 16),
        transform: 'translateY(-50%)',
      };
    case 'top':
      return {
        top: Math.max(rect.top - GAP, 16),
        left: cx,
        transform: 'translate(-50%, -100%)',
      };
    default:
      return {
        top: Math.min(rect.top + rect.height + GAP, vh - 16),
        left: cx,
        transform: 'translateX(-50%)',
      };
  }
}

// ─── Tooltip card ────────────────────────────────────────────────────────────

function TourTooltip({
  rect,
  step,
  globalStep,
  onNext,
  onBack,
  onSkip,
  onFinish,
  showNext,
  waitingForAction,
}) {
  const pos = tooltipStyle(rect, step.placement || 'bottom');

  return (
    <div
      className="card p-5 bg-white shadow-xl"
      style={{
        position: 'fixed',
        ...pos,
        width: `min(${TOOLTIP_W}px, calc(100vw - 32px))`,
        zIndex: 10000,
        animation: 'tourFadeUp 0.2s ease-out',
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-brand-500 uppercase tracking-wide">
          Step {globalStep} of {TOTAL_STEPS}
        </span>
        <button
          onClick={onSkip}
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
        >
          Skip tour
        </button>
      </div>

      <div className="w-full h-1 bg-gray-100 rounded-full mb-3 overflow-hidden">
        <div
          className="h-full bg-brand-500 rounded-full transition-all duration-300"
          style={{ width: `${(globalStep / TOTAL_STEPS) * 100}%` }}
        />
      </div>

      {step.title && (
        <h3 className="text-base font-semibold mb-1 text-gray-900">{step.title}</h3>
      )}
      <p className="text-sm text-gray-600 mb-4">{step.content}</p>

      <div className="flex items-center justify-between min-h-[36px] gap-2">
        {onBack ? (
          <button onClick={onBack} className="btn-ghost px-3 py-1.5 text-sm cursor-pointer">
            ← Back
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          {waitingForAction && (
            <span className="text-xs text-brand-500 font-medium italic animate-pulse">Go ahead →</span>
          )}
          {showNext && (
            <button onClick={onNext} className="btn-primary px-4 py-1.5 text-sm cursor-pointer">
              Next
            </button>
          )}
          {onFinish && (
            <button onClick={onFinish} className="btn-primary px-4 py-1.5 text-sm cursor-pointer">
              Finish 🎉
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function DemoTour() {
  const location = useLocation();
  const { user, isAuthenticated, completeTour } = useAuthStore();
  const { isActive, groupIndex, startTour, stopTour, goToGroup } = useDemoTourStore();
  const [hasOffered, setHasOffered] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    window.startFooDashDemoOnDemand = () => {
      localStorage.removeItem('foodash_demo_seen');
      setStepIndex(0);
      goToGroup(0);
      startTour();
    };
    return () => { delete window.startFooDashDemoOnDemand; };
  }, [startTour, goToGroup]);

  useEffect(() => {
    if (hasOffered || location.pathname !== '/') return;
    const seenLocally = localStorage.getItem('foodash_demo_seen');
    const seenOnAccount = isAuthenticated ? user?.has_completed_tour : false;
    setHasOffered(true);
    if (!seenLocally && !seenOnAccount) {
      const t = setTimeout(() => startTour(), 600);
      return () => clearTimeout(t);
    }
  }, [location.pathname, isAuthenticated, user?.has_completed_tour, hasOffered, startTour]);

  useEffect(() => {
    if (!isActive) return;
    const current = TOUR_GROUPS[groupIndex];
    const next = TOUR_GROUPS[groupIndex + 1];
    if (!next) return;
    if (!current?.routeTest(location.pathname) && next.routeTest(location.pathname)) {
      setStepIndex(0); 
      goToGroup(groupIndex + 1);
    }
  }, [location.pathname, isActive, groupIndex, goToGroup]);

  useEffect(() => {
    if (!isActive) return;
    const group = TOUR_GROUPS[groupIndex];
    if (!group?.gate) return;
    const check = () => { 
      if (group.gate()) {
        setStepIndex(0);
        goToGroup(groupIndex + 1);
      }
    };
    check();
    return useCartStore.subscribe(check);
  }, [isActive, groupIndex, goToGroup]);

  const currentGroup = TOUR_GROUPS[groupIndex];
  const onCurrentRoute = currentGroup?.routeTest(location.pathname);
  const steps = STEP_GROUPS[currentGroup?.key] || [];
  
  const step = steps[stepIndex] || steps[0];
  const showStep = isActive && onCurrentRoute && !!step;

  const rect = useTargetRect(step?.target, showStep);

  const finishTour = useCallback(() => {
    stopTour();
    localStorage.setItem('foodash_demo_seen', '1');
    if (isAuthenticated) completeTour?.().catch(() => {});
  }, [stopTour, isAuthenticated, completeTour]);

  if (!showStep || !rect) return null;

  const isLastStepInGroup = stepIndex === steps.length - 1;
  const isLastGroup = groupIndex === TOUR_GROUPS.length - 1; // 🟢 Add this line back!
  
  const showFinish = isLastStepInGroup && isLastGroup;
  const showNext = !isLastStepInGroup;
  const waitingForAction = isLastStepInGroup && !isLastGroup;

  return (
    <>
      <style>{`
        @keyframes tourPulse {
          0%, 100% { box-shadow: 0 0 0 3px #f97316, 0 0 0 6px rgba(249,115,22,0.25); }
          50%       { box-shadow: 0 0 0 3px #f97316, 0 0 0 10px rgba(249,115,22,0.10); }
        }
        @keyframes tourFadeUp {
          from { opacity: 0; transform-origin: top; translate: 0 6px; }
          to   { opacity: 1; translate: 0 0; }
        }
      `}</style>

      <SpotlightOverlay rect={rect} />

      <TourTooltip
        rect={rect}
        step={step}
        globalStep={globalStepNumber(groupIndex, stepIndex)}
        onNext={() => setStepIndex((i) => i + 1)}
        onBack={stepIndex > 0 ? () => setStepIndex((i) => i - 1) : null}
        onSkip={finishTour}
        onFinish={showFinish ? finishTour : null}
        showNext={showNext}
        waitingForAction={waitingForAction}
      />
    </>
  );
}