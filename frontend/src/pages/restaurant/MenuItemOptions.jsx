// pages/restaurant/MenuItemOptions.jsx
// Accessible from the restaurant's Menu Management page.
// Shows a panel to add/edit/delete option groups and their options for one item.

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import toast from 'react-hot-toast';
import {
  Plus, Trash2, ChevronDown, ChevronUp,
  GripVertical, Save, X, Settings2
} from 'lucide-react';
import axios from 'axios';

// ── API helpers ───────────────────────────────────────────────────────────────
const api = {
  getGroups:     (itemId)            => axios.get(`/api/menu-items/${itemId}/options`).then(r => r.data.data),
  createGroup:   (itemId, data)      => axios.post(`/api/menu-items/${itemId}/option-groups`, data),
  updateGroup:   (groupId, data)     => axios.put(`/api/menu-items/option-groups/${groupId}`, data),
  deleteGroup:   (groupId)           => axios.delete(`/api/menu-items/option-groups/${groupId}`),
  createOption:  (groupId, data)     => axios.post(`/api/menu-items/option-groups/${groupId}/options`, data),
  updateOption:  (optionId, data)    => axios.put(`/api/menu-items/options/${optionId}`, data),
  deleteOption:  (optionId)          => axios.delete(`/api/menu-items/options/${optionId}`),
};

// ── Empty state templates ─────────────────────────────────────────────────────
const newGroup = () => ({
  name: '', selection_type: 'single', is_required: false,
  min_selections: 0, max_selections: 1,
});
const newOption = () => ({
  name: '', price_modifier: 0, is_default: false, is_available: true,
});

// ── Single option row ─────────────────────────────────────────────────────────
function OptionRow({ option, groupId, onDelete, qk }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm]       = useState({ ...option });

  useEffect(() => {
    setForm({ ...option });
  }, [option]);

  const saveMutation = useMutation(
    () => api.updateOption(option.id, form),
    {
      onSuccess: () => { 
        qc.invalidateQueries(qk); 
        setEditing(false); 
        toast.success('Option saved'); 
      },
      onError:   () => toast.error('Failed to save option'),
    }
  );

  if (!editing) {
    return (
      <div className="flex items-center gap-3 px-3 py-2 bg-gray-50 rounded-xl hover:bg-gray-100/70 transition-colors">
        <GripVertical size={14} className="text-gray-300 flex-shrink-0" />
        <span className="flex-1 text-sm text-gray-800">{option.name}</span>
        {option.is_default && (
          <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">Default</span>
        )}
        {!option.is_available && (
          <span className="text-xs bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-medium">Out of stock</span>
        )}
        <span className="text-sm font-medium text-gray-500 w-16 text-right">
          {option.price_modifier > 0 ? `+₹${option.price_modifier}` : option.price_modifier < 0 ? `-₹${Math.abs(option.price_modifier)}` : 'Free'}
        </span>
        <button onClick={() => setEditing(true)} className="text-gray-400 hover:text-blue-500 p-1 transition-colors">
          <Settings2 size={14} />
        </button>
        <button onClick={() => onDelete(option.id)} className="text-gray-400 hover:text-red-500 p-1 transition-colors">
          <Trash2 size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 bg-blue-50/50 rounded-xl space-y-2 border border-blue-100">
      <div className="flex gap-2">
        <input
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          placeholder="Option name"
          className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/2"
        />
        <input
          type="number"
          value={form.price_modifier}
          onChange={e => setForm(f => ({ ...f, price_modifier: Number(e.target.value) }))}
          placeholder="₹0"
          className="w-20 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/2"
        />
      </div>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={!!form.is_default}
            onChange={e => setForm(f => ({ ...f, is_default: e.target.checked }))}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Pre-selected by default
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.is_available ?? true}
            onChange={e => setForm(f => ({ ...f, is_available: e.target.checked }))}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Available
        </label>
      </div>
      <div className="flex gap-2 pt-1">
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isLoading || !form.name.trim()}
          className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          <Save size={12} /> Save
        </button>
        <button
          onClick={() => { setForm({ ...option }); setEditing(false); }}
          className="px-3 py-1.5 bg-white text-gray-600 text-xs rounded-lg border border-gray-200 font-medium hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Single group panel ────────────────────────────────────────────────────────
function GroupPanel({ group, itemId, onDelete, qk }) {
  const qc = useQueryClient();
  const [open, setOpen]   = useState(true);
  const [adding, setAdding] = useState(false);
  const [newOpt, setNewOpt] = useState(newOption());
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupForm, setGroupForm]       = useState({ ...group });

  useEffect(() => {
    setGroupForm({ ...group });
  }, [group]);

  const saveGroupMutation = useMutation(
    () => api.updateGroup(group.id, groupForm),
    {
      onSuccess: () => { qc.invalidateQueries(qk); setEditingGroup(false); toast.success('Group saved'); },
      onError:   () => toast.error('Failed to save group'),
    }
  );

  const addOptionMutation = useMutation(
    () => api.createOption(group.id, newOpt),
    {
      onSuccess: () => { qc.invalidateQueries(qk); setNewOpt(newOption()); setAdding(false); toast.success('Option added'); },
      onError:   () => toast.error('Failed to add option'),
    }
  );

  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
      {/* Group header */}
      <div className="flex items-center gap-3 p-4 bg-gray-50 border-b border-gray-100">
        <button onClick={() => setOpen(o => !o)} className="text-gray-400 hover:text-gray-600 transition-colors">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {editingGroup ? (
          <div className="flex-1 flex flex-wrap gap-2 items-center">
            <input
              value={groupForm.name}
              onChange={e => setGroupForm(f => ({ ...f, name: e.target.value }))}
              className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium bg-white focus:outline-none"
            />
            <select
              value={groupForm.selection_type}
              onChange={e => setGroupForm(f => ({ ...f, selection_type: e.target.value }))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs bg-white focus:outline-none"
            >
              <option value="single">Single choice</option>
              <option value="multiple">Multiple choice</option>
            </select>
            <label className="flex items-center gap-1 text-xs text-gray-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={!!groupForm.is_required}
                onChange={e => setGroupForm(f => ({ ...f, is_required: e.target.checked }))}
                className="rounded border-gray-300 text-green-600"
              />
              Required
            </label>
            {groupForm.selection_type === 'multiple' && (
              <input
                type="number"
                min={1}
                value={groupForm.max_selections}
                onChange={e => setGroupForm(f => ({ ...f, max_selections: Number(e.target.value) }))}
                className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 text-xs bg-white text-center"
                placeholder="Max"
              />
            )}
            <div className="flex gap-1 ml-auto">
              <button
                onClick={() => saveGroupMutation.mutate()}
                disabled={!groupForm.name.trim() || saveGroupMutation.isLoading}
                className="px-2.5 py-1.5 bg-green-600 text-white text-xs rounded-lg font-medium hover:bg-green-700 transition-colors"
              >Save</button>
              <button
                onClick={() => { setGroupForm({ ...group }); setEditingGroup(false); }}
                className="px-2.5 py-1.5 bg-white border border-gray-200 text-gray-600 text-xs rounded-lg font-medium hover:bg-gray-50 transition-colors"
              >Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1">
              <p className="font-semibold text-gray-900 text-sm">{group.name}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {group.selection_type === 'single' ? 'Single choice' : `Multiple (max ${group.max_selections ?? 1})`}
                {group.is_required && <span className="ml-2 font-medium text-red-500">Required</span>}
              </p>
            </div>
            <button onClick={() => setEditingGroup(true)} className="text-gray-400 hover:text-blue-500 p-1 transition-colors">
              <Settings2 size={15} />
            </button>
            <button onClick={() => onDelete(group.id)} className="text-gray-400 hover:text-red-500 p-1 transition-colors">
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>

      {/* Options list */}
      {open && (
        <div className="p-4 space-y-2">
          {group.options?.map(opt => (
            <OptionRow
              key={opt.id}
              option={opt}
              groupId={group.id}
              onDelete={(id) => qc.setQueryData(qk, old => old.map(g => g.id === group.id ? { ...g, options: g.options.filter(o => o.id !== id) } : g)) || api.deleteOption(id).catch(() => qc.invalidateQueries(qk))}
              qk={qk}
            />
          ))}

          {/* Add option inline form */}
          {adding ? (
            <div className="p-3 bg-green-50/40 rounded-xl space-y-2 border border-green-100 mt-2">
              <div className="flex gap-2">
                <input
                  value={newOpt.name}
                  onChange={e => setNewOpt(o => ({ ...o, name: e.target.value }))}
                  placeholder="e.g. Oat Milk"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none"
                />
                <input
                  type="number"
                  value={newOpt.price_modifier === 0 ? '' : newOpt.price_modifier}
                  onChange={e => setNewOpt(o => ({ ...o, price_modifier: Number(e.target.value) }))}
                  placeholder="₹0"
                  className="w-20 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none"
                  title="Extra charge (0 = free, negative = discount)"
                />
              </div>
              <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!!newOpt.is_default}
                  onChange={e => setNewOpt(o => ({ ...o, is_default: e.target.checked }))}
                  className="rounded border-gray-300 text-green-600"
                />
                Pre-selected by default
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => addOptionMutation.mutate()}
                  disabled={!newOpt.name.trim() || addOptionMutation.isLoading}
                  className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white text-xs rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  <Plus size={12} /> Add
                </button>
                <button
                  onClick={() => { setAdding(false); setNewOpt(newOption()); }}
                  className="px-3 py-1.5 bg-white text-gray-600 text-xs rounded-lg border border-gray-200 font-medium hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center gap-1.5 text-xs text-green-600 font-semibold hover:text-green-700 px-1 pt-1 transition-colors"
            >
              <Plus size={13} /> Add option
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function MenuItemOptions({ item, onClose }) {
  const qk = ['item-options-manage', item.id];
  const qc = useQueryClient();

  const { data: groups, isLoading } = useQuery(qk, () => api.getGroups(item.id));

  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupForm, setNewGroupForm] = useState(newGroup());

  const createGroupMutation = useMutation(
    () => api.createGroup(item.id, newGroupForm),
    {
      onSuccess: () => {
        qc.invalidateQueries(qk);
        setNewGroupForm(newGroup());
        setAddingGroup(false);
        toast.success('Group created');
      },
      onError: () => toast.error('Failed to create group'),
    }
  );

  const deleteGroupMutation = useMutation(
    (groupId) => api.deleteGroup(groupId),
    {
      onSuccess: () => { qc.invalidateQueries(qk); toast.success('Group deleted'); },
      onError:   () => toast.error('Failed to delete group'),
    }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative bg-white w-full max-w-xl rounded-2xl shadow-2xl max-h-[90vh] flex flex-col pointer-events-auto overflow-hidden animate-in fade-in zoom-in-95 duration-150">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900 text-base">Customizations</h2>
            <p className="text-xs text-gray-400 mt-0.5">{item.name}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gray-50/40">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="animate-pulse bg-gray-100 h-24 rounded-2xl w-full" />
              ))}
            </div>
          ) : groups?.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-2xl border border-gray-100 p-6">
              <Settings2 size={32} className="mx-auto mb-2 text-gray-300 stroke-[1.5]" />
              <p className="text-sm font-medium text-gray-700">No customization groups yet.</p>
              <p className="text-xs text-gray-400 mt-1">Add a group like "Size" or "Milk Type".</p>
            </div>
          ) : (
            groups.map(group => (
              <GroupPanel
                key={group.id}
                group={group}
                itemId={item.id}
                onDelete={(id) => deleteGroupMutation.mutate(id)}
                qk={qk}
              />
            ))
          )}

          {/* New group form */}
          {addingGroup ? (
            <div className="bg-white rounded-2xl p-4 border-2 border-green-500/30 shadow-sm space-y-3">
              <p className="font-bold text-sm text-gray-900">New Customization Group</p>
              <input
                value={newGroupForm.name}
                onChange={e => setNewGroupForm(f => ({ ...f, name: e.target.value }))}
                placeholder='Group name, e.g. "Milk Type", "Size", "Add-ons"'
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none"
              />
              <div className="flex flex-wrap gap-4 items-center text-sm">
                <select
                  value={newGroupForm.selection_type}
                  onChange={e => setNewGroupForm(f => ({ ...f, selection_type: e.target.value }))}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none"
                >
                  <option value="single">Single choice (radio)</option>
                  <option value="multiple">Multiple choice (checkbox)</option>
                </select>

                {newGroupForm.selection_type === 'multiple' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">Max choices:</span>
                    <input
                      type="number" min={1} max={10}
                      value={newGroupForm.max_selections}
                      onChange={e => setNewGroupForm(f => ({ ...f, max_selections: Number(e.target.value) }))}
                      className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 text-xs text-center focus:outline-none"
                    />
                  </div>
                )}

                <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!!newGroupForm.is_required}
                    onChange={e => setNewGroupForm(f => ({ ...f, is_required: e.target.checked }))}
                    className="rounded border-gray-300 text-green-600"
                  />
                  Customer must pick
                </label>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => createGroupMutation.mutate()}
                  disabled={!newGroupForm.name.trim() || createGroupMutation.isLoading}
                  className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white text-sm rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  <Plus size={14} /> Create Group
                </button>
                <button
                  onClick={() => { setAddingGroup(false); setNewGroupForm(newGroup()); }}
                  className="px-4 py-2 text-gray-600 text-sm rounded-xl border border-gray-200 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAddingGroup(true)}
              className="w-full bg-white flex items-center justify-center gap-2 p-4 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400 text-sm font-semibold hover:border-green-400 hover:text-green-600 hover:bg-green-50/10 transition-all duration-150"
            >
              <Plus size={16} className="stroke-[2.5]" /> Add Customization Group
            </button>
          )}
        </div>
      </div>
    </div>
  );
}