import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from 'react-query';
import { User, Mail, Phone, Lock, MapPin, Plus, Trash2, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '../../store/authStore';
import { userAPI } from '../../api';
import { useNavigate } from 'react-router-dom';
import AvatarUpload from '../../components/common/AvatarUpload';

export default function CustomerProfile() {
  const { user, updateUser, logout } = useAuthStore();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);

  const { register: regProfile, handleSubmit: handleProfile } = useForm({
    defaultValues: { full_name: user?.full_name, phone: user?.phone }
  });
  const { register: regPass, handleSubmit: handlePass, reset: resetPass } = useForm();

  const { data: profile } = useQuery('profile', userAPI.getProfile, { select: r => r.data.data });

  const onSaveProfile = async (data) => {
    setSaving(true);
    try {
      const res = await userAPI.updateProfile(data);
      updateUser(res.data.data);
      toast.success('Profile updated');
    } catch { toast.error('Failed to update profile'); }
    finally { setSaving(false); }
  };

  const onChangePassword = async (data) => {
    setSaving(true);
    try {
      await userAPI.changePassword(data);
      toast.success('Password changed');
      resetPass();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleLogout = async () => { await logout(); navigate('/login'); };

  const tabs = [
    { key: 'profile', label: '👤 Profile' },
    { key: 'addresses', label: '📍 Addresses' },
    { key: 'security', label: '🔒 Security' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <AvatarUpload size="lg" />
          {user?.full_name?.[0]}
          <div>
            <h1 className="text-xl font-bold text-gray-900">{user?.full_name}</h1>
            <p className="text-sm text-gray-500">{user?.email}</p>
          </div>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-red-500 hover:bg-red-50 px-3 py-2 rounded-lg transition-colors">
          <LogOut size={16} /> Logout
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-all ${activeTab === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Profile tab */}
      {activeTab === 'profile' && (
        <form onSubmit={handleProfile(onSaveProfile)} className="card p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label>
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input {...regProfile('full_name')} className="input pl-10" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
            <div className="relative">
              <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={user?.email} disabled className="input pl-10 bg-gray-50 text-gray-500 cursor-not-allowed" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
            <div className="relative">
              <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input {...regProfile('phone')} className="input pl-10" placeholder="+91 9876543210" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* Addresses tab */}
      {activeTab === 'addresses' && (
        <div className="space-y-3">
          {profile?.addresses?.filter(Boolean).map((addr) => (
            <div key={addr.id} className="card p-4 flex items-start gap-3">
              <MapPin size={18} className="text-brand-500 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="font-semibold text-gray-900 text-sm">{addr.label || 'Address'}</p>
                <p className="text-sm text-gray-500">{addr.address_line1}, {addr.city}, {addr.state} {addr.postal_code}</p>
                {addr.is_default && <span className="text-xs text-brand-500 font-medium">Default</span>}
              </div>
              <button onClick={async () => { await userAPI.deleteAddress(addr.id); toast.success('Address deleted'); }}
                className="text-gray-400 hover:text-red-500 transition-colors p-1">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button className="card p-4 w-full flex items-center gap-3 text-brand-500 hover:bg-brand-50 transition-colors">
            <Plus size={18} />
            <span className="font-medium text-sm">Add new address</span>
          </button>
        </div>
      )}

      {/* Security tab */}
      {activeTab === 'security' && (
        <form onSubmit={handlePass(onChangePassword)} className="card p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Password</label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input {...regPass('current_password', { required: true })} type="password" className="input pl-10" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">New Password</label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input {...regPass('new_password', { required: true, minLength: 6 })} type="password" className="input pl-10" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? 'Updating...' : 'Change Password'}
          </button>
        </form>
      )}
    </div>
  );
}