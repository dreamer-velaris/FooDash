import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Store, Clock, ToggleLeft, ToggleRight } from 'lucide-react';
import { restaurantAPI } from '../../api';
import ImageUpload from '../../components/common/ImageUpload';

export default function RestaurantSettings() {
  const queryClient = useQueryClient();

  const { data: restaurants } = useQuery('my-restaurants', restaurantAPI.getMine, {
    select: (r) => r.data.data,
  });
  const restaurant = restaurants?.[0];

  const [logoUrl,  setLogoUrl]  = useState(null);
  const [coverUrl, setCoverUrl] = useState(null);

  const { register, handleSubmit, reset } = useForm();

  useEffect(() => {
    if (restaurant) {
      reset(restaurant);
      setLogoUrl(restaurant.logo_url  || null);
      setCoverUrl(restaurant.cover_url || null);
    }
  }, [restaurant, reset]);

  const updateMutation = useMutation(
    (data) => restaurantAPI.update(restaurant.id, data),
    {
      onSuccess: () => {
        queryClient.invalidateQueries('my-restaurants');
        toast.success('Settings saved');
      },
      onError: () => toast.error('Failed to save'),
    }
  );

  const toggleOpen = () => updateMutation.mutate({ is_open: !restaurant?.is_open });

  const onSubmit = (data) =>
    updateMutation.mutate({ ...data, logo_url: logoUrl, cover_url: coverUrl });

  if (!restaurant) return (
    <div className="p-8 text-center text-gray-500">
      <Store size={40} className="mx-auto mb-3 opacity-30" />
      <p className="font-medium">No restaurant found.</p>
      <p className="text-sm mt-1 text-gray-400">Create one to get started.</p>
    </div>
  );

  return (
    <div className="p-8 max-w-2xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Restaurant Settings</h1>
        <button
          onClick={toggleOpen}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all ${
            restaurant.is_open
              ? 'bg-green-50 text-green-700 hover:bg-green-100'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {restaurant.is_open ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
          {restaurant.is_open ? 'Open for orders' : 'Currently closed'}
        </button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

        {/* ── Photos ──────────────────────────────────────────────────── */}
        <div className="card p-6 space-y-5">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            📸 Restaurant Photos
          </h3>

          {/* Cover photo — full width banner */}
          <ImageUpload
            uploadType="covers"
            currentUrl={coverUrl}
            onSuccess={setCoverUrl}
            aspectRatio="cover"
            label="Cover / Banner Photo"
            hint="Shown at the top of your restaurant page · recommended 1200×500 px"
          />

          {/* Logo — square */}
          <ImageUpload
            uploadType="restaurants"
            currentUrl={logoUrl}
            onSuccess={setLogoUrl}
            aspectRatio="square"
            label="Restaurant Logo"
            hint="Square logo shown on cards and order receipts · recommended 400×400 px"
          />
        </div>

        {/* ── Basic info ───────────────────────────────────────────────── */}
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Store size={16} className="text-brand-500" /> Basic Info
          </h3>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Restaurant Name</label>
            <input {...register('name')} className="input" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
            <textarea {...register('description')} className="input resize-none" rows={3}
              placeholder="Tell customers what makes your restaurant special..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Cuisine Type</label>
              <input {...register('cuisine_type')} className="input" placeholder="e.g. North Indian, Chinese" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
              <input {...register('phone')} className="input" placeholder="+91 9876543210" />
            </div>
          </div>
        </div>

        {/* ── Hours & Delivery ─────────────────────────────────────────── */}
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Clock size={16} className="text-brand-500" /> Hours & Delivery
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Opens at</label>
              <input {...register('opening_time')} type="time" className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Closes at</label>
              <input {...register('closing_time')} type="time" className="input" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Delivery fee (₹)</label>
              <input {...register('delivery_fee')} type="number" step="0.01" className="input" placeholder="0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Min order (₹)</label>
              <input {...register('min_order_amount')} type="number" step="0.01" className="input" placeholder="0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Delivery time (min)</label>
              <input {...register('avg_delivery_time')} type="number" className="input" placeholder="30" />
            </div>
          </div>
        </div>

        {/* ── Address ──────────────────────────────────────────────────── */}
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-gray-900">Address</h3>
          <input {...register('address_line1')} className="input" placeholder="Street address" />
          <div className="grid grid-cols-2 gap-3">
            <input {...register('city')}  className="input" placeholder="City" />
            <input {...register('state')} className="input" placeholder="State" />
          </div>
          <input {...register('postal_code')} className="input" placeholder="PIN code" />
        </div>

        <button
          type="submit"
          disabled={updateMutation.isLoading}
          className="btn-primary w-full py-3 text-base"
        >
          {updateMutation.isLoading ? 'Saving...' : 'Save All Settings'}
        </button>
      </form>
    </div>
  );
}
