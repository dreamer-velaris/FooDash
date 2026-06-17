import { useState, useRef, useCallback } from 'react';
import { Upload, X, Loader, ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';

/**
 * ImageUpload — drag-and-drop image uploader with live preview
 *
 * Props:
 *   uploadType   : 'menu' | 'restaurants' | 'covers' | 'avatars'
 *   currentUrl   : existing image URL to show as default preview
 *   onSuccess(url): called with the new image URL after upload
 *   aspectRatio  : 'square' | 'wide' | 'cover'  (controls preview shape)
 *   label        : string shown above the dropzone
 *   hint         : small helper text below the dropzone
 */
export default function ImageUpload({
  uploadType = 'menu',
  currentUrl = null,
  onSuccess,
  aspectRatio = 'square',
  label = 'Upload Image',
  hint = 'JPEG, PNG or WebP · max 5 MB',
}) {
  const [preview, setPreview]   = useState(currentUrl);
  const [loading, setLoading]   = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const heightClass = {
    square: 'h-40',
    wide:   'h-32',
    cover:  'h-28',
  }[aspectRatio] || 'h-40';

  const doUpload = useCallback(async (file) => {
    if (!file) return;

    // Client-side validation
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only JPEG, PNG, or WebP images are allowed');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5 MB');
      return;
    }

    // Show local preview immediately
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const { data } = await api.post(`/upload/${uploadType}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      onSuccess?.(data.data.url);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Upload failed');
      setPreview(currentUrl); // revert on error
    } finally {
      setLoading(false);
    }
  }, [uploadType, currentUrl, onSuccess]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) doUpload(file);
    e.target.value = ''; // allow re-selecting same file
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUpload(file);
  };

  const handleDragOver = (e) => { e.preventDefault(); setDragging(true); };
  const handleDragLeave = () => setDragging(false);

  const clearImage = (e) => {
    e.stopPropagation();
    setPreview(null);
    onSuccess?.(null);
  };

  return (
    <div className="w-full">
      {label && <p className="text-sm font-medium text-gray-700 mb-1.5">{label}</p>}

      <div
        onClick={() => !loading && inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`
          relative w-full ${heightClass} rounded-xl border-2 transition-all cursor-pointer overflow-hidden
          ${dragging ? 'border-brand-400 bg-brand-50 scale-[1.01]' : 'border-dashed border-gray-300 hover:border-brand-400 hover:bg-brand-50/30'}
          ${loading ? 'pointer-events-none' : ''}
        `}
      >
        {/* Preview image */}
        {preview ? (
          <>
            <img
              src={preview}
              alt="Preview"
              className="w-full h-full object-cover"
            />
            {/* Overlay on hover */}
            <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-all flex items-center justify-center group">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2">
                <span className="bg-white text-gray-800 text-xs font-semibold px-3 py-1.5 rounded-full shadow">
                  Change photo
                </span>
                <button
                  onClick={clearImage}
                  className="bg-red-500 text-white p-1.5 rounded-full shadow hover:bg-red-600"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full gap-2 text-gray-400 px-4">
            {loading
              ? <Loader size={24} className="animate-spin text-brand-400" />
              : <ImageIcon size={28} className={dragging ? 'text-brand-400' : ''} />
            }
            <p className="text-sm font-medium text-center">
              {loading ? 'Uploading...' : dragging ? 'Drop image here' : 'Click or drag to upload'}
            </p>
          </div>
        )}

        {/* Loading overlay on top of preview */}
        {loading && preview && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader size={28} className="animate-spin text-white" />
          </div>
        )}
      </div>

      {hint && <p className="text-xs text-gray-400 mt-1.5">{hint}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
