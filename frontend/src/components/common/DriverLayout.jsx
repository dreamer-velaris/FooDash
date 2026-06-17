import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Package, LogOut, Truck, IndianRupee } from 'lucide-react';
import useAuthStore from '../../store/authStore';
// Hypothetical hook connection for delivery tracking
// import useDeliveryStore from '../../store/deliveryStore'; 

export function DriverLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  
  // Example state: Track if driver is waiting for an OTP on an active run
  // const { activeDeliveryCount } = useDeliveryStore(); 
  const activeDeliveryCount = 0; // Temporary placeholder

  const handleLogout = async () => { 
    await logout(); 
    navigate('/login'); 
  };

  const nav = [
    { to: '/driver/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
    { 
      to: '/driver/deliveries', 
      icon: Package,          
      label: 'My Deliveries',
      badge: activeDeliveryCount > 0 ? activeDeliveryCount : null 
    },
    { to: '/driver/earnings',   icon: IndianRupee,     label: 'Earnings' },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-64 bg-white border-r border-gray-100 flex flex-col">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center">
              <Truck size={18} className="text-white" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Driver Portal</p>
              <p className="text-sm font-bold text-gray-900">FooDash</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {nav.map(({ to, icon: Icon, label, badge }) => (
            <NavLink 
              key={to} 
              to={to}
              className={({ isActive }) =>
                `flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive ? 'bg-green-50 text-green-600' : 'text-gray-600 hover:bg-gray-50'
                }`
              }
            >
              <div className="flex items-center gap-3">
                <Icon size={18} />
                <span>{label}</span>
              </div>
              
              {/* Optional dynamic notification badge for active jobs waiting for verification */}
              {badge && (
                <span className="bg-orange-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                  {badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center text-green-600 text-xs font-bold uppercase">
              {user?.full_name?.[0] || 'D'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name || 'Driver'}</p>
              <p className="text-xs text-gray-400 truncate">{user?.email}</p>
            </div>
            <button 
              onClick={handleLogout} 
              title="Log out" 
              className="text-gray-400 hover:text-red-500 transition-colors p-1 rounded-lg hover:bg-gray-100"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

export default DriverLayout;