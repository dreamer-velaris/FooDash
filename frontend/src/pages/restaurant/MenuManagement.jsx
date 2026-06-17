import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useForm } from 'react-hook-form';
import { Plus, Edit, Trash2, ToggleLeft, ToggleRight, X, ImageIcon, Settings2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { restaurantAPI, menuAPI } from '../../api';
import ImageUpload from '../../components/common/ImageUpload';

// STEP 13 IMPORT
import MenuItemOptions from './MenuItemOptions';

// ─── Add / Edit modal ────────────────────────────────────────────────────────
function MenuItemModal({ item, categories, restaurantId, onClose }) {
  const queryClient = useQueryClient();
  const [imageUrl, setImageUrl] = useState(item?.image_url || null);

  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: item || {
      is_available: true,
      is_veg: false,
      is_featured: false,
      price: '',
      prep_time: 15,
      spice_level: 0,
    },
  });

  const mutation = useMutation(
    (data) => item
      ? menuAPI.updateItem(item.id, { ...data, image_url: imageUrl })
      : menuAPI.createItem(restaurantId, { ...data, image_url: imageUrl }),
    {
      onSuccess: () => {
        queryClient.invalidateQueries('menu-items');
        toast.success(item ? 'Item updated' : 'Item added');
        onClose();
      },
      onError: () => toast.error('Failed to save item'),
    }
  );

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Modal header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h2 className="font-bold text-gray-900 text-lg">{item ? 'Edit Menu Item' : 'Add New Item'}</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="p-6 space-y-5">

          {/* ── Image upload ─────────────────────────────────────────── */}
          <ImageUpload
            uploadType="menu"
            currentUrl={imageUrl}
            onSuccess={setImageUrl}
            aspectRatio="square"
            label="Item Photo"
            hint="Square photo works best · JPEG, PNG, WebP · max 5 MB"
          />

          {/* ── Name ─────────────────────────────────────────────────── */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Item Name *</label>
            <input
              {...register('name', { required: 'Name is required' })}
              className="input"
              placeholder="e.g. Butter Chicken"
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>

          {/* ── Description ──────────────────────────────────────────── */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
            <textarea
              {...register('description')}
              className="input resize-none"
              rows={2}
              placeholder="Short description of the dish..."
            />
          </div>

          {/* ── Price + Prep time ─────────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Price (₹) *</label>
              <input
                {...register('price', { required: true, min: { value: 0, message: 'Must be ≥ 0' } })}
                type="number"
                step="0.01"
                className="input"
                placeholder="199"
              />
              {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Prep Time (min)</label>
              <input {...register('prep_time')} type="number" className="input" placeholder="15" />
            </div>
          </div>

          {/* ── Category + Spice ─────────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Category</label>
              <select {...register('category_id')} className="input">
                <option value="">No category</option>
                {categories?.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Spice Level</label>
              <select {...register('spice_level')} className="input">
                <option value={0}>🌿 Mild</option>
                <option value={1}>🌶️ Medium</option>
                <option value={2}>🌶️🌶️ Hot</option>
                <option value={3}>🔥 Extra Hot</option>
              </select>
            </div>
          </div>

          {/* ── Calories ─────────────────────────────────────────────── */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Calories (optional)</label>
            <input {...register('calories')} type="number" className="input" placeholder="e.g. 450 kcal" />
          </div>

          {/* ── Toggles ───────────────────────────────────────────────── */}
          <div className="flex flex-wrap gap-4 pt-1">
            {[
              { name: 'is_veg',       label: '🌿 Vegetarian' },
              { name: 'is_featured',  label: '⭐ Mark as Popular' },
              { name: 'is_available', label: '✅ Available now' },
            ].map(({ name, label }) => (
              <label key={name} className="flex items-center gap-2 cursor-pointer">
                <input
                  {...register(name)}
                  type="checkbox"
                  className="w-4 h-4 rounded text-brand-500 border-gray-300"
                />
                <span className="text-sm text-gray-700">{label}</span>
              </label>
            ))}
          </div>

          {/* ── Buttons ───────────────────────────────────────────────── */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" disabled={mutation.isLoading} className="btn-primary flex-1">
              {mutation.isLoading ? 'Saving...' : item ? 'Update Item' : 'Add Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────
const SPICE_LABELS = ['', '🌶️', '🌶️🌶️', '🔥'];

export default function MenuManagement() {
  const [editItem, setEditItem]   = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const queryClient = useQueryClient();

  // STEP 13 STATE
  const [optionsItem, setOptionsItem] = useState(null);

  const { data: restaurants } = useQuery('my-restaurants', restaurantAPI.getMine, {
    select: (r) => r.data.data,
  });
  const restaurantId = restaurants?.[0]?.id;

  const { data: items, isLoading } = useQuery(
    ['menu-items', restaurantId, categoryFilter],
    () => menuAPI.getItems(restaurantId, { category_id: categoryFilter || undefined }),
    { enabled: !!restaurantId, select: (r) => r.data.data }
  );

  const { data: categories } = useQuery(
    ['categories', restaurantId],
    () => menuAPI.getCategories(restaurantId),
    { enabled: !!restaurantId, select: (r) => r.data.data }
  );

  const deleteMutation = useMutation(menuAPI.deleteItem, {
    onSuccess: () => { queryClient.invalidateQueries('menu-items'); toast.success('Item deleted'); },
  });

  const toggleMutation = useMutation(
    ({ id, is_available }) => menuAPI.updateItem(id, { is_available: !is_available }),
    { onSuccess: () => queryClient.invalidateQueries('menu-items') }
  );

  const openAdd  = () => { setEditItem(null);  setShowModal(true); };
  const openEdit = (item) => { setEditItem(item); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditItem(null); };

  return (
    <div className="p-8">
      {/* Page header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Menu Management</h1>
          <p className="text-sm text-gray-500 mt-1">{items?.length || 0} items</p>
        </div>
        <button onClick={openAdd} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Add Item
        </button>
      </div>

      {/* Category filter pills */}
      {categories?.length > 0 && (
        <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
          <button
            onClick={() => setCategoryFilter('')}
            className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
              !categoryFilter ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-brand-300'
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryFilter(c.id)}
              className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                categoryFilter === c.id ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-brand-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Menu items grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-48 rounded-2xl" />
          ))}
        </div>
      ) : !items?.length ? (
        <div className="text-center py-20">
          <ImageIcon size={48} className="text-gray-200 mx-auto mb-4" />
          <p className="text-gray-500 font-medium">No menu items yet</p>
          <button onClick={openAdd} className="btn-primary mt-4 text-sm py-2.5 px-6">
            Add your first item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className={`card overflow-hidden transition-all hover:shadow-md ${!item.is_available ? 'opacity-60' : ''}`}
            >
              {/* Item image */}
              <div className="relative h-44 bg-gray-100">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-5xl bg-gradient-to-br from-gray-100 to-gray-200">
                    🍽️
                  </div>
                )}

                {/* Badges */}
                <div className="absolute top-2 left-2 flex gap-1">
                  {item.is_veg && (
                    <span className="bg-green-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">VEG</span>
                  )}
                  {item.is_featured && (
                    <span className="bg-yellow-400 text-yellow-900 text-xs font-bold px-2 py-0.5 rounded-full">⭐ Popular</span>
                  )}
                </div>

                {/* Spice level */}
                {item.spice_level > 0 && (
                  <div className="absolute top-2 right-2 bg-white/90 text-xs px-1.5 py-0.5 rounded-full">
                    {SPICE_LABELS[item.spice_level]}
                  </div>
                )}

                {/* Unavailable overlay */}
                {!item.is_available && (
                  <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                    <span className="bg-gray-800 text-white text-xs font-semibold px-3 py-1 rounded-full">
                      Unavailable
                    </span>
                  </div>
                )}
              </div>

              {/* Item info */}
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">{item.name}</h3>
                    {item.description && (
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                  <span className="font-extrabold text-gray-900 ml-2 flex-shrink-0">₹{item.price}</span>
                </div>

                <div className="flex items-center gap-1 mt-3">
                  {item.prep_time && (
                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">
                      ⏱ {item.prep_time} min
                    </span>
                  )}
                  {item.calories && (
                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">
                      🔥 {item.calories} cal
                    </span>
                  )}
                </div>

                {/* Action row */}
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                  {/* Toggle availability */}
                  <button
                    onClick={() => toggleMutation.mutate({ id: item.id, is_available: item.is_available })}
                    title={item.is_available ? 'Mark unavailable' : 'Mark available'}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      item.is_available
                        ? 'bg-green-50 text-green-700 hover:bg-green-100'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {item.is_available ? '✅ Available' : '⏸ Unavailable'}
                  </button>

                  {/* STEP 13: Customizations configuration button */}
                  <button
                    onClick={() => setOptionsItem(item)}
                    className="p-2 text-gray-400 hover:text-brand-500 hover:bg-brand-50 rounded-lg transition-colors"
                    title="Customizations"
                  >
                    <Settings2 size={15} />
                  </button>

                  <button
                    onClick={() => openEdit(item)}
                    className="p-2 text-gray-400 hover:text-brand-500 hover:bg-brand-50 rounded-lg transition-colors"
                    title="Edit"
                  >
                    <Edit size={15} />
                  </button>

                  <button
                    onClick={() => { if (window.confirm(`Delete "${item.name}"?`)) deleteMutation.mutate(item.id); }}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <MenuItemModal
          item={editItem}
          categories={categories}
          restaurantId={restaurantId}
          onClose={closeModal}
        />
      )}

      {/* STEP 13: MenuItemOptions Modal Mount Point */}
      {optionsItem && (
        <MenuItemOptions
          item={optionsItem}
          onClose={() => setOptionsItem(null)}
        />
      )}
    </div>
  );
}