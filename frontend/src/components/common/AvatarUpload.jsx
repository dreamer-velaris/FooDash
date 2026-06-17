import { useState } from 'react';
import { Camera, User } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import useAuthStore from '../../store/authStore';

/**
 * AvatarUpload — circular avatar with camera button overlay
 * Used on the customer/driver profile page
 */
export default function AvatarUpload({ size = 'lg' }) {
  const { user, updateUser } = useAuthStore();
  const [loading, setLoading] = useState(false);

  const sizeClass = size === 'lg' ? 'w-24 h-24' : 'w-16 h-16';
  const iconSize  = size === 'lg' ? 32 : 20;
  const camSize   = size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  const handleChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be under 5 MB'); return; }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/upload/avatars', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      updateUser({ avatar_url: data.data.url });
      toast.success('Profile photo updated');
    } catch (err) {
      toast.error('Upload failed');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  return (
    <label className={`relative ${sizeClass} cursor-pointer group`}>
      {/* Avatar circle */}
      <div className={`${sizeClass} rounded-full overflow-hidden bg-brand-100 flex items-center justify-center border-4 border-white shadow-md`}>
        {user?.avatar_url ? (
          <img src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
        ) : (
          <User size={iconSize} className="text-brand-400" />
        )}

        {/* Loading overlay */}
        {loading && (
          <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center">
            <svg className="animate-spin w-6 h-6 text-white" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          </div>
        )}
      </div>

      {/* Camera button */}
      <div className={`absolute bottom-0 right-0 ${camSize} bg-brand-500 rounded-full flex items-center justify-center border-2 border-white shadow group-hover:bg-brand-600 transition-colors`}>
        <Camera size={size === 'lg' ? 14 : 10} className="text-white" />
      </div>

      <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" onChange={handleChange} />
    </label>
  );
}
