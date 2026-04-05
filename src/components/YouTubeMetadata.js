import React, { useState, useEffect } from 'react';
import AnimatedDots from './AnimatedDots';

export default function YouTubeMetadata({
  title,
  description,
  thumbnailBlob,
  onGenerateTitle,
  onGenerateDescription,
  onGenerateThumbnail,
  titleLoading,
  descriptionLoading,
  thumbnailLoading,
  thumbnailModelTier,
  onThumbnailModelTierChange,
  disabled,
}) {
  const [thumbUrl, setThumbUrl] = useState(null);

  useEffect(() => {
    if (thumbnailBlob) {
      const url = URL.createObjectURL(thumbnailBlob);
      setThumbUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setThumbUrl(null);
  }, [thumbnailBlob]);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-slate-300">Title & Description</h3>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onGenerateTitle}
          disabled={disabled || titleLoading}
          className="px-3 py-1.5 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-slate-200 text-sm font-medium"
        >
          {titleLoading ? <AnimatedDots prefix="Generating" /> : 'Generate Title'}
        </button>
        <button
          type="button"
          onClick={onGenerateDescription}
          disabled={disabled || descriptionLoading}
          className="px-3 py-1.5 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-slate-200 text-sm font-medium"
        >
          {descriptionLoading ? <AnimatedDots prefix="Generating" /> : 'Generate Description'}
        </button>
      </div>
      {title && (
        <div>
          <span className="text-slate-400 text-xs block mb-1">Title</span>
          <p className="text-slate-200 text-sm font-medium">{title}</p>
        </div>
      )}
      {description && (
        <div>
          <span className="text-slate-400 text-xs block mb-1">Description</span>
          <p className="text-slate-200 text-sm whitespace-pre-wrap">{description}</p>
        </div>
      )}

      <div className="pt-3 border-t border-slate-600">
        <h3 className="text-sm font-medium text-slate-300 mb-2">Thumbnail</h3>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <select
            value={thumbnailModelTier}
            onChange={(e) => onThumbnailModelTierChange(e.target.value)}
            className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm"
          >
            <option value="cheap">cheap</option>
            <option value="expensive">expensive</option>
          </select>
          <button
            type="button"
            onClick={onGenerateThumbnail}
            disabled={disabled || thumbnailLoading}
            className="px-3 py-1.5 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-slate-200 text-sm font-medium"
          >
            {thumbnailLoading ? <AnimatedDots prefix="Generating" /> : 'Generate Image'}
          </button>
        </div>
        {thumbUrl && (
          <div className="mt-2">
            <img src={thumbUrl} alt="YouTube thumbnail" className="max-w-xs rounded-lg border border-slate-600 object-cover" />
          </div>
        )}
      </div>
    </div>
  );
}
