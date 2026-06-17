import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import { Search, CheckCircle, XCircle, Star } from 'lucide-react';
import { adminAPI } from '../../api';

export default function AdminRestaurants() {
  const [filter, setFilter] = useState('');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery(
    ['admin-restaurants', filter],
    () => adminAPI.getRestaurants({ is_active: filter }),
    { select: r => r.data.data }
  );

  const toggleMutation = useMutation(
    ({ id, is_active }) => adminAPI.updateRestaurant(id, { is_active }),
    { onSuccess: () => { queryClient.invalidateQueries('admin-restaurants'); toast.success('Restaurant updated'); } }
  );

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Restaurants</h1>

      <div className="flex gap-2 mb-6">
        {[{v:'',l:'All'},{v:'true',l:'Active'},{v:'false',l:'Inactive'}].map(f => (
          <button key={f.v} onClick={() => setFilter(f.v)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${filter === f.v ? 'bg-brand-500 text-white' : 'bg-white text-gray-600 border border-gray-200'}`}>
            {f.l}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-gray-400 text-xs border-b border-gray-100 bg-gray-50">
              {['Restaurant','Owner','City','Rating','Orders','Status','Actions'].map(h => (
                <th key={h} className="text-left px-5 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? Array.from({length:6}).map((_,i) => (
              <tr key={i}><td colSpan={7} className="px-5 py-3"><div className="skeleton h-5 rounded" /></td></tr>
            )) : data?.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-5 py-3">
                  <p className="font-medium text-gray-900">{r.name}</p>
                  <p className="text-xs text-gray-400">{r.cuisine_type}</p>
                </td>
                <td className="px-5 py-3">
                  <p className="text-gray-700">{r.owner_name}</p>
                  <p className="text-xs text-gray-400">{r.owner_email}</p>
                </td>
                <td className="px-5 py-3 text-gray-600">{r.city}</td>
                <td className="px-5 py-3">
                  <span className="flex items-center gap-1 text-yellow-600 font-semibold">
                    <Star size={12} fill="currentColor" />{r.avg_rating > 0 ? r.avg_rating.toFixed(1) : '—'}
                  </span>
                </td>
                <td className="px-5 py-3 text-gray-600">{r.total_orders}</td>
                <td className="px-5 py-3">
                  <span className={`badge ${r.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {r.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => toggleMutation.mutate({ id: r.id, is_active: !r.is_active })}
                    className={`p-1.5 rounded-lg transition-colors ${r.is_active ? 'text-red-400 hover:bg-red-50' : 'text-green-500 hover:bg-green-50'}`}
                  >
                    {r.is_active ? <XCircle size={16} /> : <CheckCircle size={16} />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && !data?.length && <div className="text-center py-12 text-gray-400">No restaurants found</div>}
      </div>
    </div>
  );
}
