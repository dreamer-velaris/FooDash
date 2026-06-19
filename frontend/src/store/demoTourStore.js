import { create } from 'zustand';
import useCartStore from './cartStore';

// Each "group" is one stage of the tour, tied to a page via routeTest.
// `gate`, if present, must return true before advancing — used when progress
// depends on a user action (adding a cart item) rather than a navigation.
export const TOUR_GROUPS = [
  { key: 'home', routeTest: (path) => path === '/' },
  {
    key: 'detail-add',
    routeTest: (path) => /^\/restaurants\/[^/]+$/.test(path),
    gate: () => useCartStore.getState().getItemCount() > 0,
  },
  { key: 'detail-cart', routeTest: (path) => /^\/restaurants\/[^/]+$/.test(path) },
  { key: 'checkout', routeTest: (path) => path === '/checkout' },
];

const useDemoTourStore = create((set) => ({
  isActive: false,
  groupIndex: 0,

  startTour: () => set({ isActive: true, groupIndex: 0 }),
  stopTour: () => set({ isActive: false }),
  goToGroup: (index) => set({ groupIndex: index }),
}));

export default useDemoTourStore;