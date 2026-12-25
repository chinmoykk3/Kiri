import { useRef, useState } from 'react';
import { Button } from './Button.jsx';

const DEFAULT_MAX_DIMENSION = 800;
const MAX_DATA_URL_LENGTH = 340_000;

function compressImageToDataUrl(file, maxDimension = DEFAULT_MAX_DIMENSION) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      reject(new Error('Upload a JPEG, PNG, WebP, or GIF photo.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_DATA_URL_LENGTH && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          reject(new Error('Image is still too large after compression. Try a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function ProductImageInput({
  value,
  onChange,
  label = 'Product photo (optional)',
  hint,
  maxDimension = DEFAULT_MAX_DIMENSION,
  previewClassName = '',
}) {
  const initialMode = value && value.startsWith('http') ? 'url' : 'upload';
  const [mode, setMode] = useState(initialMode);
  const [uploadError, setUploadError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const fileRef = useRef(null);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setCompressing(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, maxDimension);
      onChange(dataUrl);
    } catch (err) {
      setUploadError(err.message || 'Could not process image.');
    } finally {
      setCompressing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="photo-input-wrap">
      <div className="photo-input-top">
        <span className="mono-meta">{label}</span>
        <div className="view-toggle" role="group" aria-label={`${label} source`}>
          <button
            type="button"
            className={`view-toggle-btn mono-meta ${mode === 'upload' ? 'view-toggle-btn--active' : ''}`}
            aria-pressed={mode === 'upload'}
            onClick={() => setMode('upload')}
          >
            Upload
          </button>
          <button
            type="button"
            className={`view-toggle-btn mono-meta ${mode === 'url' ? 'view-toggle-btn--active' : ''}`}
            aria-pressed={mode === 'url'}
            onClick={() => setMode('url')}
          >
            Photo URL
          </button>
        </div>
      </div>

      <div className="photo-input-row">
        <div className={`photo-preview ${previewClassName}`.trim()}>
          {value ? (
            <img src={value} alt="Preview" className="product-img" />
          ) : (
            <span className="mono-meta product-placeholder">NO PHOTO</span>
          )}
        </div>

        <div className="photo-input-controls">
          {mode === 'upload' ? (
            <div className="actions-inline">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                onChange={handleFileChange}
              />
              <Button
                variant="outline"
                className="btn--sm"
                disabled={compressing}
                onClick={() => fileRef.current?.click()}
              >
                {compressing ? 'Optimizing...' : value ? 'Replace photo' : 'Choose photo'}
              </Button>
              {value && (
                <button
                  type="button"
                  className="avatar-clear-btn mono-meta"
                  onClick={() => onChange('')}
                >
                  Remove
                </button>
              )}
            </div>
          ) : (
            <input
              type="url"
              className="text-input"
              placeholder="https://example.com/photo.jpg"
              value={value.startsWith('data:') ? '' : value}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
          <span className="mono-meta muted-copy">
            {hint ||
              (mode === 'upload'
                ? 'JPEG, PNG, WebP, or GIF — auto-resized to fit cleanly.'
                : 'Paste any direct https:// image URL.')}
          </span>
          {uploadError && <span className="form-error">{uploadError}</span>}
        </div>
      </div>
    </div>
  );
}
