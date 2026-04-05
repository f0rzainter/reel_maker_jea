import React, { useState, useEffect } from 'react';
import { IMAGE_MODELS, GEMINI_TTS_VOICES } from '../services/gemini';
import AnimatedDots from './AnimatedDots';

/** At least one language per human-inhabited continent (Africa, Asia, Europe, North America, South America, Oceania). */
export const TRANSLATION_LANGUAGES = [
  { id: 'en-US', label: 'English (North America)' },
  { id: 'es', label: 'Spanish (South America)' },
  { id: 'pt', label: 'Portuguese (South America)' },
  { id: 'fr', label: 'French (Africa)' },
  { id: 'sw', label: 'Swahili (Africa)' },
  { id: 'ar', label: 'Arabic (Asia)' },
  { id: 'hi', label: 'Hindi (Asia)' },
  { id: 'ja', label: 'Japanese (Asia)' },
  { id: 'zh', label: 'Chinese (Asia)' },
  { id: 'de', label: 'German (Europe)' },
  { id: 'tr', label: 'Turkish (Europe/Asia)' },
  { id: 'mi', label: 'Maori (Oceania)' },
  { id: 'en-AU', label: 'English (Oceania)' },
];

function AudioPlayer({ blob }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (blob) {
      const u = URL.createObjectURL(blob);
      setUrl(u);
      return () => URL.revokeObjectURL(u);
    }
    setUrl(null);
  }, [blob]);
  if (!blob) return <span className="text-slate-500 text-xs">No audio</span>;
  if (!url) return <span className="text-slate-500 text-xs">Loading...</span>;
  return <audio src={url} controls className="w-48 h-8" />;
}

export default function SceneEditor({ scenes, onUpdate, onDeleteScene, narrationViewMode = 'original', onNarrationViewModeChange, imageModel, onImageModelChange, voiceProvider, onVoiceProviderChange, voice, onVoiceChange, elevenLabsVoices, elevenLabsVoiceId, onElevenLabsVoiceChange, onGenerateImage, onGenerateAudio, generating, onTranslateAll }) {
  const isGenerating = generating !== null;
  const [enlargedImage, setEnlargedImage] = useState(null);
  const [enlargedUrl, setEnlargedUrl] = useState(null);
  const viewMode = narrationViewMode;
  const setViewMode = onNarrationViewModeChange || (() => {});
  const [targetLanguage, setTargetLanguage] = useState(TRANSLATION_LANGUAGES[0].id);
  const [translateLoading, setTranslateLoading] = useState(false);

  useEffect(() => {
    if (enlargedImage) {
      const url = URL.createObjectURL(enlargedImage);
      setEnlargedUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setEnlargedUrl(null);
  }, [enlargedImage]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead>
          <tr className="border-b border-slate-600 text-slate-400">
            <th className="py-3 px-2">#</th>
            <th className="py-3 px-2">Description</th>
            <th className="py-3 px-2">Narration</th>
            <th className="py-3 px-2">Image</th>
            <th className="py-3 px-2">Audio</th>
            <th className="py-3 px-2 w-10"></th>
          </tr>
        </thead>
        <tbody>
          {scenes.map((scene, i) => (
            <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-800/30">
              <td className="py-2 px-2 text-slate-500">{scene.sceneNumber}</td>
              <td className="py-2 px-2">
                <textarea
                  value={scene.description}
                  onChange={(e) => onUpdate(i, 'description', e.target.value)}
                  className="w-full min-w-[200px] px-2 py-1 rounded bg-slate-800 border border-slate-600 text-slate-200 text-xs resize-y min-h-[80px]"
                  rows={4}
                />
              </td>
              <td className="py-2 px-2">
                <textarea
                  value={viewMode === 'translated' ? (scene.translatedNarration ?? '') : (scene.narration ?? '')}
                  onChange={(e) => onUpdate(i, viewMode === 'translated' ? 'translatedNarration' : 'narration', e.target.value)}
                  className="w-full min-w-[200px] px-2 py-1 rounded bg-slate-800 border border-slate-600 text-slate-200 text-xs resize-y min-h-[80px]"
                  rows={4}
                  placeholder={viewMode === 'translated' && !scene.translatedNarration ? 'Click Translate to generate' : ''}
                />
              </td>
              <td className="py-2 px-2">
                <div className="space-y-1">
                  {scene.imageBlob ? (
                    <button
                      type="button"
                      onClick={() => setEnlargedImage(scene.imageBlob)}
                      className="block w-full text-left"
                    >
                      <img src={URL.createObjectURL(scene.imageBlob)} alt="" className="w-32 h-32 object-cover rounded cursor-pointer hover:opacity-90 transition-opacity" />
                    </button>
                  ) : (
                    <div className="w-32 h-32 rounded bg-slate-700 flex items-center justify-center text-slate-500 text-xs">No image</div>
                  )}
                  <button
                    onClick={() => onGenerateImage(i)}
                    disabled={isGenerating}
                    className="text-xs px-2 py-1 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50"
                  >
                    {generating === i ? <AnimatedDots prefix="Generating" /> : 'Generate'}
                  </button>
                </div>
              </td>
              <td className="py-2 px-2">
                <div className="space-y-1">
                  <AudioPlayer blob={scene.audioBlob} />
                  <button
                    onClick={() => onGenerateAudio(i)}
                    disabled={isGenerating}
                    className="text-xs px-2 py-1 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50 block"
                  >
                    {generating === i ? <AnimatedDots prefix="Generating" /> : 'Generate'}
                  </button>
                </div>
              </td>
              <td className="py-2 px-2 text-center align-middle">
                {onDeleteScene && (
                  <button
                    type="button"
                    onClick={() => onDeleteScene(i)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-700 transition-colors"
                    title="Delete scene"
                    aria-label="Delete scene"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {enlargedImage && enlargedUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setEnlargedImage(null)}
        >
          <button type="button" className="absolute top-4 right-4 text-white text-2xl hover:opacity-80" onClick={() => setEnlargedImage(null)} aria-label="Close">
            ×
          </button>
          <img src={enlargedUrl} alt="" className="max-w-[90vw] max-h-[90vh] object-contain rounded" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
      <div className="mt-3 pt-3 border-t border-slate-600">
        <h3 className="text-sm font-medium text-slate-300 mb-2">Translation</h3>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <select
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm"
          >
            {TRANSLATION_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>{lang.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              if (!onTranslateAll) return;
              setTranslateLoading(true);
              try {
                await onTranslateAll(targetLanguage);
              } finally {
                setTranslateLoading(false);
              }
            }}
            disabled={translateLoading || isGenerating || !scenes.length}
            className="px-3 py-1.5 rounded bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-slate-200 text-sm font-medium"
          >
            {translateLoading ? <AnimatedDots prefix="Translating" /> : 'Translate'}
          </button>
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-sm">Narration view:</span>
            <button
              type="button"
              onClick={() => setViewMode('original')}
              className={`px-2 py-1 rounded text-sm ${viewMode === 'original' ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}
            >
              Original
            </button>
            <button
              type="button"
              onClick={() => setViewMode('translated')}
              className={`px-2 py-1 rounded text-sm ${viewMode === 'translated' ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}
            >
              Translated
            </button>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-sm">Image model:</span>
          <select
            value={imageModel}
            onChange={(e) => onImageModelChange(e.target.value)}
            className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm"
          >
            {IMAGE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-sm">Voice model:</span>
          <select
            value={voiceProvider}
            onChange={(e) => onVoiceProviderChange(e.target.value)}
            className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm"
          >
            <option value="gemini">Gemini</option>
            <option value="elevenlabs">ElevenLabs</option>
          </select>
          {voiceProvider === 'gemini' && (
            <select
              value={voice}
              onChange={(e) => onVoiceChange(e.target.value)}
              className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm min-w-[220px]"
              title={GEMINI_TTS_VOICES.find((v) => v.id === voice)?.tone}
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.id} value={v.id} title={`${v.tone} (${v.gender})`}>
                  {v.name} — {v.tone} ({v.gender})
                </option>
              ))}
            </select>
          )}
          {voiceProvider === 'elevenlabs' && (
            <select
              value={elevenLabsVoiceId}
              onChange={(e) => onElevenLabsVoiceChange?.(e.target.value)}
              className="px-2 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-sm min-w-[200px]"
              disabled={!elevenLabsVoices?.length}
            >
              {!elevenLabsVoices?.length ? (
                <option value="">Loading voices...</option>
              ) : (
                elevenLabsVoices.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))
              )}
            </select>
          )}
        </div>
      </div>
    </div>
  );
}
