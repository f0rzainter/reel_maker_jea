import React, { useState, useCallback, useRef } from 'react';
import { generateScenes, generateImage, generateTTS, fetchElevenLabsVoices, translateNarrations, generateYouTubeTitle, generateYouTubeDescription, generateYouTubeThumbnail } from './services/gemini';
import { assembleVideo } from './services/ffmpegService';
import { createAssistantChat, sendAssistantMessage, buildScriptContext } from './services/apiService';
import MovieInput from './components/MovieInput';
import AnchorImages from './components/AnchorImages';
import AnimatedDots from './components/AnimatedDots';
import SceneEditor, { TRANSLATION_LANGUAGES } from './components/SceneEditor';
import VideoAssembly from './components/VideoAssembly';
import YouTubeMetadata from './components/YouTubeMetadata';
import ChatPanel from './components/ChatPanel';

function getProjectName() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `video_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

const initialScene = (item) => ({
  sceneNumber: item.sceneNumber ?? 0,
  description: item.description ?? '',
  narration: item.narration ?? '',
  translatedNarration: item.translatedNarration ?? '',
  imageBlob: null,
  audioBlob: null,
});

/** Single source of truth for narration text used for TTS/video: use translated when mode is translated and non-empty, else original. */
function getNarrationForTTS(scene, viewMode) {
  if (!scene) return '';
  if (viewMode === 'translated' && (scene.translatedNarration ?? '').trim() !== '') {
    return scene.translatedNarration.trim();
  }
  return (scene.narration ?? '').trim();
}

function App() {
  const [projectName, setProjectName] = useState(null);
  const [movieIdea, setMovieIdea] = useState('');
  const [anchorImages, setAnchorImages] = useState([null, null, null]);
  const [scenes, setScenes] = useState([]);
  const [maxScenes, setMaxScenes] = useState(6);
  const [imageModel, setImageModel] = useState('gemini-2.5-flash-image');
  const [voiceProvider, setVoiceProvider] = useState('gemini');
  const [voice, setVoice] = useState('Kore');
  const [elevenLabsVoices, setElevenLabsVoices] = useState([]);
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatingIndex, setGeneratingIndex] = useState(null);
  const [assembleProgress, setAssembleProgress] = useState(null);
  const [assembleStatus, setAssembleStatus] = useState({ currentScene: null, totalScenes: 0 });
  const [includeSubtitles, setIncludeSubtitles] = useState(true);
  const [outputBlob, setOutputBlob] = useState(null);
  const [error, setError] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [youtubeTitle, setYoutubeTitle] = useState('');
  const [youtubeDescription, setYoutubeDescription] = useState('');
  const [youtubeThumbnailBlob, setYoutubeThumbnailBlob] = useState(null);
  const [youtubeThumbnailModelTier, setYoutubeThumbnailModelTier] = useState('cheap');
  const [youtubeTitleLoading, setYoutubeTitleLoading] = useState(false);
  const [youtubeDescriptionLoading, setYoutubeDescriptionLoading] = useState(false);
  const [youtubeThumbnailLoading, setYoutubeThumbnailLoading] = useState(false);
  const [narrationViewMode, setNarrationViewMode] = useState('original'); // 'original' | 'translated' — which text is used for TTS
  const assistantChatRef = useRef(null);

  const handleGenerateScenes = useCallback(async () => {
    if (!movieIdea.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const generated = await generateScenes(movieIdea.trim(), maxScenes);
      const capped = generated.slice(0, Math.min(15, Math.max(1, Number(maxScenes) || 6)));
      setScenes(capped.map((s, i) => ({ ...initialScene(s), sceneNumber: i + 1 })));
      setProjectName(getProjectName());
    } catch (err) {
      setError(err?.message || 'Failed to generate scenes');
    } finally {
      setLoading(false);
    }
  }, [movieIdea, maxScenes]);

  const handleUpdateScene = useCallback((index, field, value) => {
    setScenes((prev) =>
      prev.map((s, i) => {
        const next = i === index ? { ...s, [field]: value } : s;
        if (i === index && (field === 'narration' || field === 'translatedNarration')) {
          return { ...next, audioBlob: null };
        }
        return next;
      })
    );
  }, []);

  const handleDeleteScene = useCallback((index) => {
    setScenes((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.map((s, i) => ({ ...s, sceneNumber: i + 1 }));
    });
  }, []);

  const handleGenerateImage = useCallback(async (index) => {
    const scene = scenes[index];
    if (!scene?.description) return;
    setGeneratingIndex(index);
    setError(null);
    try {
      const blob = await generateImage(scene.description, anchorImages, imageModel);
      setScenes((prev) =>
        prev.map((s, i) => (i === index ? { ...s, imageBlob: blob } : s))
      );
    } catch (err) {
      setError(err?.message || 'Failed to generate image');
    } finally {
      setGeneratingIndex(null);
    }
  }, [scenes, anchorImages, imageModel]);

  React.useEffect(() => {
    if (voiceProvider === 'elevenlabs') {
      fetchElevenLabsVoices()
        .then((voices) => {
          setElevenLabsVoices(voices);
          if (voices.length > 0 && !elevenLabsVoiceId) setElevenLabsVoiceId(voices[0].id);
        })
        .catch((err) => console.error('Error loading ElevenLabs voices:', err));
    }
  }, [voiceProvider]);

  const handleAnchorChange = useCallback((index, file) => {
    setAnchorImages((prev) => {
      const next = [...prev];
      next[index] = file;
      return next;
    });
  }, []);

  const handleGenerateAudio = useCallback(async (index) => {
    const scene = scenes[index];
    const textForTTS = getNarrationForTTS(scene, narrationViewMode);
    if (!textForTTS) return;
    setGeneratingIndex(index);
    setError(null);
    try {
      const voiceToUse = voiceProvider === 'elevenlabs' ? elevenLabsVoiceId : voice;
      const blob = await generateTTS(textForTTS, voiceProvider, voiceToUse);
      setScenes((prev) =>
        prev.map((s, i) => (i === index ? { ...s, audioBlob: blob } : s))
      );
    } catch (err) {
      setError(err?.message || 'Failed to generate audio');
    } finally {
      setGeneratingIndex(null);
    }
  }, [scenes, narrationViewMode, voice, voiceProvider, elevenLabsVoiceId]);

  const handleAssistantScript = useCallback((args) => {
    if (!args?.scenes || !Array.isArray(args.scenes)) return;
    const normalized = args.scenes.map((s) => initialScene(s));
    setScenes(normalized);
    setProjectName(getProjectName());
  }, []);

  const handleTranslateNarrations = useCallback(async (langId) => {
    const label = TRANSLATION_LANGUAGES.find((l) => l.id === langId)?.label || langId;
    setError(null);
    try {
      const narrations = scenes.map((s) => s.narration ?? '');
      const translated = await translateNarrations(narrations, label);
      setScenes((prev) =>
        prev.map((s, i) => ({
          ...s,
          translatedNarration: translated[i] ?? s.translatedNarration ?? '',
          audioBlob: null,
        }))
      );
    } catch (err) {
      setError(err?.message || 'Translation failed');
    }
  }, [scenes]);

  const handleTranslateNarrationsFromChat = useCallback(async (languageLabel) => {
    setError(null);
    try {
      const narrations = scenes.map((s) => s.narration ?? '');
      const translated = await translateNarrations(narrations, languageLabel);
      setScenes((prev) =>
        prev.map((s, i) => ({
          ...s,
          translatedNarration: translated[i] ?? s.translatedNarration ?? '',
          audioBlob: null,
        }))
      );
    } catch (err) {
      setError(err?.message || 'Translation failed');
    }
  }, [scenes]);

  const youtubeContextBlobs = useCallback(() => {
    const blobs = [];
    anchorImages.forEach((img) => { if (img) blobs.push(img); });
    scenes.forEach((s) => { if (s?.imageBlob) blobs.push(s.imageBlob); });
    return blobs.slice(0, 5);
  }, [anchorImages, scenes]);

  const handleGenerateYouTubeTitle = useCallback(async () => {
    setError(null);
    setYoutubeTitleLoading(true);
    try {
      const scriptContext = buildScriptContext(scenes);
      const title = await generateYouTubeTitle(scriptContext, youtubeContextBlobs());
      setYoutubeTitle(title);
    } catch (err) {
      setError(err?.message || 'Failed to generate title');
    } finally {
      setYoutubeTitleLoading(false);
    }
  }, [scenes, youtubeContextBlobs]);

  const handleGenerateYouTubeDescription = useCallback(async () => {
    setError(null);
    setYoutubeDescriptionLoading(true);
    try {
      const scriptContext = buildScriptContext(scenes);
      const desc = await generateYouTubeDescription(scriptContext, youtubeContextBlobs());
      setYoutubeDescription(desc);
    } catch (err) {
      setError(err?.message || 'Failed to generate description');
    } finally {
      setYoutubeDescriptionLoading(false);
    }
  }, [scenes, youtubeContextBlobs]);

  const handleGenerateYouTubeThumbnail = useCallback(async (modelTierFromChat) => {
    setError(null);
    setYoutubeThumbnailLoading(true);
    try {
      const validTier = (modelTierFromChat === 'expensive' || modelTierFromChat === 'cheap') ? modelTierFromChat : undefined;
      const tier = validTier ?? youtubeThumbnailModelTier;
      const scriptContext = buildScriptContext(scenes);
      const blob = await generateYouTubeThumbnail(scriptContext, youtubeContextBlobs(), tier);
      setYoutubeThumbnailBlob(blob);
    } catch (err) {
      setError(err?.message || 'Failed to generate thumbnail');
    } finally {
      setYoutubeThumbnailLoading(false);
    }
  }, [scenes, youtubeContextBlobs, youtubeThumbnailModelTier]);

  const handleChatSend = useCallback(
    async (message) => {
      if (!message.trim()) return;
      setChatMessages((prev) => [...prev, { role: 'user', content: message }]);
      setChatLoading(true);
      setError(null);
      try {
        console.log('[AI Reel Maker] Sending message...');
        if (!assistantChatRef.current) {
          assistantChatRef.current = await createAssistantChat();
          console.log('[AI Reel Maker] Chat created');
        }
        const chat = assistantChatRef.current;
        if (!chat) {
          setChatMessages((prev) => [...prev, { role: 'assistant', content: 'API key not configured. Add REACT_APP_GEMINI_API_KEY to .env' }]);
          return;
        }
        setChatMessages((prev) => [...prev, { role: 'assistant', content: '' }]);
        const onChunk = (text) => {
          setChatMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: text };
            return next;
          });
        };
        const scriptContext = buildScriptContext(scenes);
        const toolHandlers = {
          onTranslateNarrations: handleTranslateNarrationsFromChat,
          onGenerateYouTubeTitle: handleGenerateYouTubeTitle,
          onGenerateYouTubeDescription: handleGenerateYouTubeDescription,
          onGenerateYouTubeThumbnail: handleGenerateYouTubeThumbnail,
        };
        await sendAssistantMessage(chat, message, handleAssistantScript, anchorImages, onChunk, scriptContext, toolHandlers);
      } catch (err) {
        console.error('[AI Reel Maker] Error:', err);
        setChatMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant' && last?.content === '') {
            next[next.length - 1] = { ...last, content: err?.message || 'Failed to get response' };
          } else {
            next.push({ role: 'assistant', content: err?.message || 'Failed to get response' });
          }
          return next;
        });
        setError(err?.message || 'Assistant error');
      } finally {
        setChatLoading(false);
      }
    },
    [handleAssistantScript, anchorImages, scenes, handleTranslateNarrationsFromChat, handleGenerateYouTubeTitle, handleGenerateYouTubeDescription, handleGenerateYouTubeThumbnail]
  );

  const handleAssemble = useCallback(async () => {
    const ready = scenes.filter((s) => s.imageBlob && s.audioBlob);
    if (ready.length !== scenes.length) {
      setError('Generate images and audio for all scenes first');
      return;
    }
    setAssembleProgress(0);
    setAssembleStatus({ currentScene: null, totalScenes: scenes.length });
    setError(null);
    try {
      const scenesWithEffectiveNarration = scenes.map((s) => ({
        ...s,
        narration: getNarrationForTTS(s, narrationViewMode) || (s.narration ?? ''),
      }));
      const blob = await assembleVideo(
        scenesWithEffectiveNarration,
        (p, status) => {
          setAssembleProgress(p);
          if (status) setAssembleStatus(status);
        },
        { includeSubtitles }
      );
      setOutputBlob(blob);
      setAssembleProgress(1);
      setAssembleStatus({ currentScene: null, totalScenes: scenes.length });
    } catch (err) {
      setError(err?.message || 'Failed to assemble video');
      setAssembleProgress(null);
      setAssembleStatus({ currentScene: null, totalScenes: 0 });
    }
  }, [scenes, narrationViewMode, includeSubtitles]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-100">Reel Maker</h1>
          <p className="text-slate-400 mt-1">Create videos from ideas with AI-generated scenes, images, and narration</p>
        </header>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/30 border border-red-700 text-red-200 text-sm">
            {error}
          </div>
        )}

        <section className="mb-8 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
          <h2 className="text-lg font-semibold text-slate-200 mb-4">1. Movie Idea</h2>
          <MovieInput
            value={movieIdea}
            onChange={setMovieIdea}
            disabled={loading}
          />
          <div className="mt-6 pt-6 border-t border-slate-600">
            <h3 className="text-sm font-medium text-slate-300 mb-3">Anchor Images (optional)</h3>
            <AnchorImages anchorImages={anchorImages} onAnchorChange={handleAnchorChange} />
          </div>
          <div className="mt-6 pt-6 border-t border-slate-600 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <span className="text-slate-400 text-sm">Max scenes</span>
              <select
                value={maxScenes}
                onChange={(e) => setMaxScenes(Number(e.target.value))}
                className="px-2 py-1.5 rounded-lg bg-slate-700 border border-slate-600 text-slate-200 text-sm"
              >
                {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <button
              onClick={handleGenerateScenes}
              disabled={loading || !movieIdea.trim()}
              className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-medium transition-colors"
            >
              {loading ? <AnimatedDots prefix="Generating" /> : 'Generate Scenes'}
            </button>
          </div>
        </section>

        {scenes.length > 0 && (
          <>
            <section className="mb-8 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
              <h2 className="text-lg font-semibold text-slate-200 mb-4">2. Edit Scenes</h2>
              <SceneEditor
                scenes={scenes}
                onUpdate={handleUpdateScene}
                onDeleteScene={handleDeleteScene}
                narrationViewMode={narrationViewMode}
                onNarrationViewModeChange={setNarrationViewMode}
                imageModel={imageModel}
                onImageModelChange={setImageModel}
                voiceProvider={voiceProvider}
                onVoiceProviderChange={setVoiceProvider}
                voice={voice}
                onVoiceChange={setVoice}
                elevenLabsVoices={elevenLabsVoices}
                elevenLabsVoiceId={elevenLabsVoiceId}
                onElevenLabsVoiceChange={setElevenLabsVoiceId}
                onGenerateImage={handleGenerateImage}
                onGenerateAudio={handleGenerateAudio}
                generating={generatingIndex}
                onTranslateAll={handleTranslateNarrations}
              />
            </section>

            <section className="mb-8 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
              <h2 className="text-lg font-semibold text-slate-200 mb-4">3. YouTube Metadata</h2>
              <YouTubeMetadata
                title={youtubeTitle}
                description={youtubeDescription}
                thumbnailBlob={youtubeThumbnailBlob}
                onGenerateTitle={handleGenerateYouTubeTitle}
                onGenerateDescription={handleGenerateYouTubeDescription}
                onGenerateThumbnail={handleGenerateYouTubeThumbnail}
                titleLoading={youtubeTitleLoading}
                descriptionLoading={youtubeDescriptionLoading}
                thumbnailLoading={youtubeThumbnailLoading}
                thumbnailModelTier={youtubeThumbnailModelTier}
                onThumbnailModelTierChange={setYoutubeThumbnailModelTier}
                disabled={!scenes.length}
              />
            </section>

            <section className="mb-8 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
              <h2 className="text-lg font-semibold text-slate-200 mb-4">4. Video Generation</h2>
              <VideoAssembly
                onAssemble={handleAssemble}
                assembleProgress={assembleProgress}
                assembleStatus={assembleStatus}
                includeSubtitles={includeSubtitles}
                onIncludeSubtitlesChange={setIncludeSubtitles}
                outputBlob={outputBlob}
                projectName={projectName}
              />
            </section>
          </>
        )}

        <ChatPanel
          messages={chatMessages}
          onSend={handleChatSend}
          loading={chatLoading}
          error={error}
        />
      </div>
    </div>
  );
}

export default App;
