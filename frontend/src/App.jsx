//App.jsx
import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast'; // 🛠️ ADDED: Required wrapper context for toast notifications to show
import useAuthStore from './store/authStore';
import useSocket from './hooks/useSocket'; // ✅ Correct path for App.jsx

// Global Background Listening Components
import NotificationListener from './components/common/NotificationListener'; // 🛠️ ADDED: Listen for the backend OTP alerts globally

// Layouts
import CustomerLayout from './components/common/CustomerLayout';
import RestaurantLayout from './components/common/RestaurantLayout';
import DriverLayout from './components/common/DriverLayout';
import AdminLayout from './components/common/AdminLayout';

// Auth pages
import Login from './pages/Login';
import Register        from './pages/Register';
//import ForgotPassword from './pages/ForgotPassword';
//import ResetPassword  from './pages/ResetPassword';

// Customer pages
import Home from './pages/customer/Home';
import RestaurantList from './pages/customer/RestaurantList';
import RestaurantDetail from './pages/customer/RestaurantDetail';
import Checkout from './pages/customer/Checkout';
import OrderTracking from './pages/customer/OrderTracking';
import OrderHistory from './pages/customer/OrderHistory';
import CustomerProfile  from './pages/customer/Profile';
import PaymentSuccess  from './pages/customer/PaymentSuccess';

// STEP 12 IMPORT
import LoyaltyPage from './pages/customer/LoyaltyPage';

// Restaurant owner pages
import RestaurantDashboard from './pages/restaurant/Dashboard';
import RestaurantOrders from './pages/restaurant/Orders';
import MenuManagement from './pages/restaurant/MenuManagement';
import RestaurantSettings    from './pages/restaurant/Settings';
import CreateRestaurant      from './pages/restaurant/CreateRestaurant';

// Driver pages
import DriverDashboard from './pages/driver/DriverDashboard';
import DriverDeliveries from './pages/driver/DriverDeliveries';
import DriverEarnings from './pages/driver/DriverEarnings';

// Admin pages
import AdminDashboard from './pages/admin/Dashboard';
import AdminUsers from './pages/admin/Users';
import AdminRestaurants from './pages/admin/Restaurants';
import AdminOrders from './pages/admin/Orders';

import LoadingScreen from './components/common/LoadingScreen';

// Route guards
const ProtectedRoute = ({ children, roles }) => {
  const { isAuthenticated, user, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/" replace />;
  return children;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated, user, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  if (isAuthenticated) {
    const redirectMap = {
      restaurant_owner: '/restaurant/dashboard',
      delivery_agent: '/driver/dashboard',
      admin: '/admin/dashboard',
    };
    return <Navigate to={redirectMap[user?.role] || '/'} replace />;
  }
  return children;
};

export default function App() {
  const { init } = useAuthStore();
  useSocket(); // Initialize global socket

  useEffect(() => { init(); }, [init]);

  return (
    <>
      {/* 🛠️ Global Background Listeners & Display Containers */}
      <NotificationListener />
      <Toaster position="top-right" reverseOrder={false} />

      <Routes>
        {/* Public auth routes */}
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/register"         element={<PublicRoute><Register /></PublicRoute>} />
        {/* <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} /> */}
        {/* <Route path="/reset-password"  element={<ResetPassword />} /> */}

        {/* Customer routes */}
        <Route path="/" element={<CustomerLayout />}>
          <Route index element={<Home />} />
          <Route path="restaurants" element={<RestaurantList />} />
          <Route path="restaurants/:id" element={<RestaurantDetail />} />
          <Route path="checkout" element={<ProtectedRoute roles={['customer']}><Checkout /></ProtectedRoute>} />
          <Route path="orders" element={<ProtectedRoute roles={['customer']}><OrderHistory /></ProtectedRoute>} />
          <Route path="orders/:id" element={<ProtectedRoute roles={['customer']}><OrderTracking /></ProtectedRoute>} />
          
          {/* 💡 STEP 10 ADDITION: Explicit absolute mapping matching simulation hook queries */}
          <Route path="customer/orders/:orderId/track" element={<ProtectedRoute roles={['customer']}><OrderTracking /></ProtectedRoute>} />
          
          <Route path="profile" element={<ProtectedRoute roles={['customer']}><CustomerProfile /></ProtectedRoute>} />
          <Route path="payment-success/:orderId" element={<ProtectedRoute roles={['customer']}><PaymentSuccess /></ProtectedRoute>} />
          
          {/* STEP 12: Integrated Loyalty Route (Resolves at /loyalty) */}
          <Route path="loyalty" element={<ProtectedRoute roles={['customer']}><LoyaltyPage /></ProtectedRoute>} />
        </Route>

        {/* Restaurant owner routes */}
        <Route path="/restaurant" element={<ProtectedRoute roles={['restaurant_owner']}><RestaurantLayout /></ProtectedRoute>}>
          <Route path="dashboard" element={<RestaurantDashboard />} />
          <Route path="orders" element={<RestaurantOrders />} />
          <Route path="menu" element={<MenuManagement />} />
          <Route path="settings" element={<RestaurantSettings />} />
          <Route path="create"   element={<CreateRestaurant />} />
        </Route>

        {/* Driver routes */}
        <Route path="/driver" element={<ProtectedRoute roles={['delivery_agent']}><DriverLayout /></ProtectedRoute>}>
          <Route path="dashboard" element={<DriverDashboard />} />
          <Route path="deliveries" element={<DriverDeliveries />} />
        </Route>

        {/* Admin routes */}
        <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminLayout /></ProtectedRoute>}>
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="restaurants" element={<AdminRestaurants />} />
          <Route path="orders" element={<AdminOrders />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}