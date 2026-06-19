import { Outlet, Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, User, LogOut, ChefHat, Menu, X, Gift } from 'lucide-react';
import { useState } from 'react';
import useAuthStore from '../../store/authStore';
import useCartStore from '../../store/cartStore';
import CartDrawer from '../customer/CartDrawer';
// Placeholder for future real-time notification component(notification bell, see claude)
import LocationPicker from './LocationPicker';

export default function CustomerLayout() {
  const { user, isAuthenticated, logout } = useAuthStore();
  // Fixed selector strategy for Zustand to properly track length/count changes safely
  const itemCount = useCartStore((s) => s.getItemCount());
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navbar Layout */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            
            {/* Left Block: Logo + Location Picker */}
            <div className="flex items-center gap-6">
              <Link to="/" className="flex items-center gap-2 shrink-0">
                <div className="w-8 h-8 bg-brand-500 rounded-lg flex items-center justify-center">
                  <ChefHat size={18} className="text-white" />
                </div>
                <span className="text-xl font-bold text-gray-900">
                  Foo<span className="text-brand-500">Dash</span>
                </span>
              </Link>

              {/* Location Selector */}
              <LocationPicker compact />
            </div>

            {/* Desktop Navigation Blocks */}
            <div className="hidden md:flex items-center gap-3">
              <Link to="/restaurants" className="text-sm font-medium text-gray-600 hover:text-brand-500 px-3 py-2 rounded-lg transition-colors">
                Restaurants
              </Link>

              {isAuthenticated ? (
                <>
                  {/* <NotificationBell /> */}
                  <Link to="/loyalty" className="text-sm font-medium text-gray-600 hover:text-brand-500 px-3 py-2 rounded-lg transition-colors flex items-center gap-1.5">
                    <Gift size={16} className="text-brand-500" />
                    Rewards
                  </Link>
                  <Link to="/orders" className="text-sm font-medium text-gray-600 hover:text-brand-500 px-3 py-2 rounded-lg transition-colors">
                    Orders
                  </Link>
                  
                  {/* 🌟 DESKTOP CART ACTION: Added data-tour hook here */}
                  <button
                    data-tour="view-cart-bar"
                    onClick={() => setCartOpen(true)}
                    className="relative p-2 text-gray-600 hover:text-brand-500 hover:bg-brand-50 rounded-lg transition-colors"
                  >
                    <ShoppingCart size={20} />
                    {itemCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-brand-500 text-white text-xs font-bold rounded-full flex items-center justify-center animate-pulse">
                        {itemCount > 9 ? '9+' : itemCount}
                      </span>
                    )}
                  </button>
                  
                  <div className="flex items-center gap-2 ml-2 pl-2 border-l border-gray-200">
                    <Link to="/profile" className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-brand-500 transition-colors">
                      {user?.avatar_url ? (
                        <img src={user.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover" />
                      ) : (
                        <div className="w-7 h-7 bg-brand-100 rounded-full flex items-center justify-center">
                          <User size={14} className="text-brand-600" />
                        </div>
                      )}
                      <span className="hidden lg:inline">{user?.full_name?.split(' ')[0]}</span>
                    </Link>
                    <button 
                      onClick={handleLogout} 
                      className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition-colors" 
                      title="Logout"
                    >
                      <LogOut size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <Link to="/login" className="btn-secondary py-2 px-4 text-sm">Log in</Link>
                  <Link to="/register" className="btn-primary py-2 px-4 text-sm">Sign up</Link>
                </div>
              )}
            </div>

            {/* Mobile View: Actions and Toggles */}
            <div className="flex items-center gap-2 md:hidden">
              {isAuthenticated && (
                /* 🌟 MOBILE CART ACTION: Also added data-tour backup fallback hook here */
                <button 
                  data-tour="view-cart-bar"
                  onClick={() => setCartOpen(true)} 
                  className="relative p-2 text-gray-600"
                >
                  <ShoppingCart size={20} />
                  {itemCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-brand-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                      {itemCount > 9 ? '9+' : itemCount}
                    </span>
                  )}
                </button>
              )}
              <button 
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
                className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
              >
                {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>

          {/* Mobile Slide-Down Drawer Menu */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-gray-100 py-3 space-y-1 animate-slide-down">
              <Link 
                to="/restaurants" 
                className="block px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg transition-colors" 
                onClick={() => setMobileMenuOpen(false)}
              >
                Restaurants
              </Link>
              
              {isAuthenticated ? (
                <>
                  <Link 
                    to="/loyalty" 
                    className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg transition-colors" 
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Gift size={16} className="text-brand-500" />
                    Rewards
                  </Link>
                  <Link 
                    to="/orders" 
                    className="block px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg transition-colors" 
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    My Orders
                  </Link>
                  <Link 
                    to="/profile" 
                    className="block px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg transition-colors" 
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Profile
                  </Link>
                  <button 
                    onClick={() => { handleLogout(); setMobileMenuOpen(false); }} 
                    className="block w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link 
                    to="/login" 
                    className="block px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg transition-colors" 
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link 
                    to="/register" 
                    className="block px-4 py-2 text-sm font-semibold text-brand-500 hover:bg-brand-50 rounded-lg transition-colors" 
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </nav>

      {/* Main View Router Injection Target */}
      <main>
        <Outlet />
      </main>

      {/* Slide-out Sidebar Cart Overlay */}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}