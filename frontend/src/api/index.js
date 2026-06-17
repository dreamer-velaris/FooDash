import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Attach JWT token to every outgoing request smoothly
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    // Standard safe setter pattern compatible with all versions of Axios
    if (config.headers.set) {
      config.headers.set('Authorization', `Bearer ${token}`);
    } else {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Thread-safe Token Refresh Queue State
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

// Handle 401 Responses via Interceptor Engine
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Guard against infinite retry loops if the refresh endpoint itself returns a 401
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          // 🚀 FIXED: Use internal Axios header class set method if available, fallback to plain object mutate
          if (originalRequest.headers.set) {
            originalRequest.headers.set('Authorization', `Bearer ${token}`);
          } else {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
        return Promise.reject(error);
      }

      try {
        // Run silent token rotation query against backend auth router
        const { data } = await axios.post('/api/auth/refresh', { refreshToken });
        
        // Account for standard payload nesting data wrappers safely
        const tokenPayload = data?.data || data;
        const { accessToken, refreshToken: newRefresh } = tokenPayload;

        if (!accessToken) throw new Error('Invalid token payload structure returned from server');

        localStorage.setItem('accessToken', accessToken);
        if (newRefresh) localStorage.setItem('refreshToken', newRefresh);
        
        // FIXED: Targeted instance header replacement to avoid override anomalies
        if (api.defaults.headers.set) {
          api.defaults.headers.set('Authorization', `Bearer ${accessToken}`);
        } else {
          api.defaults.headers.Authorization = `Bearer ${accessToken}`;
        }

        if (originalRequest.headers.set) {
          originalRequest.headers.set('Authorization', `Bearer ${accessToken}`);
        } else {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        }
        
        processQueue(null, accessToken);
        return api(originalRequest);
      } catch (refreshError) {
        console.error('Session expired. Clearing tracking credentials and logging out.', refreshError);
        processQueue(refreshError, null);
        
        // Safely wipe invalid properties without clearing custom user app preferences
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ==========================================
// API Endpoint Matrix Modules
// ==========================================

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
};

export const restaurantAPI = {
  getAll: (params) => api.get('/restaurants', { params }),
  getOne: (id) => api.get(`/restaurants/${id}`),
  getById: (id) => api.get(`/restaurants/${id}`), 
  create: (data) => api.post('/restaurants', data),
  update: (id, data) => api.put(`/restaurants/${id}`, data),
  getMine: () => api.get('/restaurants/owner/me'),
  updateUserLocation: (data) => api.post('/restaurants/update-location', data),
  getOrders: (id, params) => api.get(`/restaurants/${id}/orders`, { params }),
};

export const menuAPI = {
  getItems: (restaurantId, params) => api.get(`/menu/${restaurantId}/items`, { params }),
  createItem: (restaurantId, data) => api.post(`/menu/${restaurantId}/items`, data),
  updateItem: (id, data) => api.put(`/menu/items/${id}`, data),
  deleteItem: (id) => api.delete(`/menu/items/${id}`),
  getCategories: (restaurantId) => api.get(`/menu/${restaurantId}/categories`),
  createCategory: (restaurantId, data) => api.post(`/menu/${restaurantId}/categories`, data),

  getItemOptions: (itemId) => 
    api.get(`/menu-items/${itemId}/options`),

  getItemPriceComparison: (itemId) => 
    api.get(`/menu-items/${itemId}/price-comparison`),

  getRestaurantPriceSummary: (restaurantId) => 
    api.get(`/restaurants/${restaurantId}/price-comparison`),

  createOptionGroup: (itemId, data) => 
    api.post(`/menu-items/${itemId}/option-groups`, data),

  updateOptionGroup: (groupId, data) => 
    api.put(`/menu-items/option-groups/${groupId}`, data),

  deleteOptionGroup: (groupId) => 
    api.delete(`/menu-items/option-groups/${groupId}`),

  createOption: (groupId, data) => 
    api.post(`/menu-items/option-groups/${groupId}/options`, data),

  updateOption: (optionId, data) => 
    api.put(`/menu-items/options/${optionId}`, data),

  deleteOption: (optionId) => 
    api.delete(`/menu-items/options/${optionId}`),
};

export const orderAPI = {
  create: (data) => api.post('/orders', data),
  getMy: (params) => api.get('/orders/my', { params }),
  getOne: (id) => api.get(`/orders/${id}`),
  updateStatus: (id, data) => api.patch(`/orders/${id}/status`, data),
  verifyDelivery: (id, otp) => api.patch(`/orders/${id}/verify-delivery`, { otp }),
  getDetail: (orderId) => api.get(`/orders/${orderId}`),
  toggleFavourite: (orderId) => api.post(`/orders/${orderId}/favourite`),
};

export const paymentAPI = {
  createIntent: (data) => api.post('/payments/create-intent', data),
  getStatus: (orderId) => api.get(`/payments/order/${orderId}/status`),
  refund: (data) => api.post('/payments/refund', data),
};

export const deliveryAPI = {
  getAvailableOrders: () => api.get('/delivery/available-orders'),
  getMyDeliveries: (params) => api.get('/delivery/my-deliveries', { params }),
  acceptOrder: (orderId) => api.post(`/delivery/orders/${orderId}/accept`),
  updateLocation: (data) => api.patch('/delivery/location', data),
  updateStatus: (data) => api.patch('/delivery/status', data),
  getStats: () => api.get('/delivery/stats'),
};

export const userAPI = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (data) => api.put('/users/profile', data),
  changePassword: (data) => api.put('/users/password', data),
  addAddress: (data) => api.post('/users/addresses', data),
  deleteAddress: (id) => api.delete(`/users/addresses/${id}`),
  getNotifications: () => api.get('/users/notifications'),
  markAllRead: () => api.patch('/users/notifications/read-all'),
  savePushSubscription: (sub) => api.post('/users/push-subscription', { subscription: sub }),
  removePushSubscription: () => api.delete('/users/push-subscription'),
  getLoyalty: () => api.get('/users/me/loyalty'),
};

export const adminAPI = {
  getDashboard: () => api.get('/admin/dashboard'),
  getUsers: (params) => api.get('/admin/users', { params }),
  updateUser: (id, data) => api.patch(`/admin/users/${id}`, data),
  getRestaurants: (params) => api.get('/admin/restaurants', { params }),
  updateRestaurant: (id, data) => api.patch(`/admin/restaurants/${id}`, data),
  getOrders: (params) => api.get('/admin/orders', { params }),
  createCoupon: (data) => api.post('/admin/coupons', data),
  verifyAgent: (id) => api.post(`/admin/agents/${id}/verify`),
};

export const simulationAPI = {
  getRoute: (orderId) => api.get(`/simulation/route/${orderId}`),
  start: (orderId) => api.post(`/simulation/start/${orderId}`),
  resendOtp: (orderId) => api.post(`/simulation/resend-otp/${orderId}`),
  verifyOtp: (orderId, otp) => api.post(`/simulation/verify-otp/${orderId}`, { otp }),
  getDriverApproach: (orderId) => api.get(`/simulation/driver-approach/${orderId}`),
};

export default api;