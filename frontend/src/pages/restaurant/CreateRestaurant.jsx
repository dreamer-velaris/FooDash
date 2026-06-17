import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Store, Clock, MapPin, Phone } from 'lucide-react';
import { restaurantAPI } from '../../api';
import ImageUpload from '../../components/common/ImageUpload';

export default function CreateRestaurant() {
  const navigate     = useNavigate();
  const queryClient  = useQueryClient();
  const [loading, setLoading]   = useState(false);
  const [logoUrl,  setLogoUrl]  = useState(null);
  const [coverUrl, setCoverUrl] = useState(null);

  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: {
      opening_time: '09:00',
      closing_time: '22:00',
      delivery_fee: 0,
      min_order_amount: 0,
      avg_delivery_time: 30,
    },
  });

  const onSubmit = async (data) => {
    setLoading(true);
    try {
      await restaurantAPI.create({
        ...data,
        logo_url:  logoUrl,
        cover_url: coverUrl,
      });
      queryClient.invalidateQueries('my-restaurants');
      toast.success('Restaurant created! 🎉');
      navigate('/restaurant/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create restaurant');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Create Your Restaurant</h1>
        <p className="text-gray-500 mt-1">Fill in the details to get listed on FooDash</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

        {/* Photos */}
        <div className="card p-6 space-y-5">
          <h3 className="font-bold text-gray-900">📸 Photos</h3>
          <ImageUpload uploadType="covers"      currentUrl={coverUrl} onSuccess={setCoverUrl}
            aspectRatio="cover" label="Cover / Banner Photo"
            hint="Wide banner shown at the top of your page · 1200×500 px recommended" />
          <ImageUpload uploadType="restaurants" currentUrl={logoUrl}  onSuccess={setLogoUrl}
            aspectRatio="square" label="Restaurant Logo"
            hint="Square logo shown on cards · 400×400 px recommended" />
        </div>

        {/* Basic info */}
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Store size={16} className="text-brand-500" /> Basic Info
          </h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Restaurant Name *</label>
            <input {...register('name', { required: 'Name is required' })}
              className="input" placeholder="e.g. Spice Garden" />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
            <textarea {...register('description')} className="input resize-none" rows={3}
              placeholder="Tell customers what makes your restaurant special..." />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Cuisine Type *</label>
              <input {...register('cuisine_type', { required: 'Required' })}
                className="input" placeholder="e.g. North Indian, Pizza" />
              {errors.cuisine_type && <p className="text-red-500 text-xs mt-1">{errors.cuisine_type.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
              <input {...register('phone')} className="input" placeholder="+91 9876543210" />
            </div>
          </div>
        </div>

        {/* Address */}
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <MapPin size={16} className="text-brand-500" /> Address
          </h3>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Street Address *</label>
            <input {...register('address_line1', { required: 'Address is required' })}
              className="input" placeholder="Building, Street, Area" />
            {errors.address_line1 && <p className="text-red-500 text-xs mt-1">{errors.address_line1.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">City *</label>
              <input {...register('city', { required: 'Required' })} className="input" placeholder="City" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">State *</label>
              <input {...register('state', { required: 'Required' })} className="input" placeholder="State" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">PIN Code *</label>
            <input {...register('postal_code', { required: 'Required' })} className="input" placeholder="800001" />
          </div>
        </div>

        {/* Hours & Delivery */}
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
              <input {...register('delivery_fee')} type="number" step="1" min="0" className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Min order (₹)</label>
              <input {...register('min_order_amount')} type="number" step="1" min="0" className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Avg time (min)</label>
              <input {...register('avg_delivery_time')} type="number" min="5" className="input" />
            </div>
          </div>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full py-4 text-base">
          {loading
            ? <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Creating...
              </span>
            : '🚀 Create Restaurant'
          }
        </button>
      </form>
    </div>
  );
}
