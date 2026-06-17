// Admin Users page
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Search, UserCheck, UserX } from 'lucide-react';
import { adminAPI } from '../../api';

export default function AdminUsers() {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery(
    ['admin-users', search, roleFilter],
    () => adminAPI.getUsers({ search, role: roleFilter }),
    { select: r => r.data.data }
  );

  const updateMutation = useMutation(
    ({ id, data }) => adminAPI.updateUser(id, data),
    { onSuccess: () => { queryClient.invalidateQueries('admin-users'); toast.success('User updated'); } }
  );

  const roles = ['', 'customer', 'restaurant_owner', 'delivery_agent', 'admin'];
  const ROLE_COLORS = {
    customer: 'bg-blue-100 text-blue-700', restaurant_owner: 'bg-purple-100 text-purple-700',
    delivery_agent: 'bg-green-100 text-green-700', admin: 'bg-red-100 text-red-700',
  };

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Users</h1>
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1 max-w-xs">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." className="input pl-10 text-sm" />
        </div>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="input max-w-[160px] text-sm">
          {roles.map(r => <option key={r} value={r}>{r || 'All roles'}</option>)}
        </select>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-gray-400 text-xs border-b border-gray-100 bg-gray-50">
              {['User','Role','Phone','Joined','Status','Actions'].map(h => (
                <th key={h} className="text-left px-5 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? (
              Array.from({length:8}).map((_,i) => (
                <tr key={i}><td colSpan={6} className="px-5 py-3"><div className="skeleton h-5 rounded" /></td></tr>
              ))
            ) : data?.users?.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-xs font-bold text-gray-500">
                      {u.full_name?.[0]}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{u.full_name}</p>
                      <p className="text-xs text-gray-400">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <span className={`badge ${ROLE_COLORS[u.role] || 'bg-gray-100 text-gray-600'}`}>{u.role.replace(/_/g,' ')}</span>
                </td>
                <td className="px-5 py-3 text-gray-600">{u.phone || '—'}</td>
                <td className="px-5 py-3 text-gray-400 text-xs">{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="px-5 py-3">
                  <span className={`badge ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {u.is_active ? 'Active' : 'Banned'}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => updateMutation.mutate({ id: u.id, data: { is_active: !u.is_active } })}
                    className={`p-1.5 rounded-lg transition-colors ${u.is_active ? 'text-red-400 hover:bg-red-50' : 'text-green-500 hover:bg-green-50'}`}
                    title={u.is_active ? 'Ban user' : 'Unban user'}
                  >
                    {u.is_active ? <UserX size={16} /> : <UserCheck size={16} />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && !data?.users?.length && (
          <div className="text-center py-12 text-gray-400">No users found</div>
        )}
      </div>
    </div>
  );
}
