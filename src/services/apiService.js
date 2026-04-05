import { GoogleGenAI, Type } from '@google/genai';

const API_KEY = (process.env.REACT_APP_GEMINI_API_KEY || '').trim();
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null;

async function loadChatPrompt() {
  const res = await fetch('/chat_prompt.txt');
  if (!res.ok) throw new Error('Failed to load chat_prompt.txt');
  return res.text();
}

async function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

/**
 * Tool definition for generateMovieScript.
 * Takes an object with a scenes array. Each scene has sceneNumber (int), description (string), narration (string).
 */
export const movieTool = {
  functionDeclarations: [
    {
      name: 'generateMovieScript',
      description: 'Writes the generated movie script with scenes into the scene editor. Call this when the user has described their idea and you are ready to produce the script.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          scenes: {
            type: Type.ARRAY,
            description: 'Array of scene objects for the video reel',
            items: {
              type: Type.OBJECT,
              properties: {
                sceneNumber: {
                  type: Type.INTEGER,
                  description: 'Scene number (1-based index)',
                },
                description: {
                  type: Type.STRING,
                  description: 'Vivid visual description for image generation',
                },
                narration: {
                  type: Type.STRING,
                  description: 'Narration text with optional TTS tags like [excited] or [whispering]',
                },
              },
              required: ['sceneNumber', 'description', 'narration'],
            },
          },
        },
        required: ['scenes'],
      },
    },
    {
      name: 'translateNarrations',
      description: 'Translates all scene narrations to the given target language and updates the translated narration boxes in the scene editor. Use when the user asks to translate the script or narrations to another language.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          language: {
            type: Type.STRING,
            description: 'Target language name, e.g. "Spanish (South America)", "French (Africa)", "Japanese (Asia)", "German (Europe)", "Maori (Oceania)". Use a clear language and region label.',
          },
        },
        required: ['language'],
      },
    },
    {
      name: 'generateYouTubeTitle',
      description: 'Generates a YouTube video title from the current script and images, and displays it in the YouTube metadata section. Call when the user asks for a YouTube title or video title.',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'generateYouTubeDescription',
      description: 'Generates a YouTube video description from the current script and images, and displays it in the YouTube metadata section. Call when the user asks for a YouTube description or video description.',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'generateYouTubeThumbnail',
      description: 'Generates a YouTube thumbnail image from the current script and images, and displays it in the YouTube metadata section. Call when the user asks for a thumbnail or YouTube thumbnail.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          modelTier: {
            type: Type.STRING,
            description: 'Image model tier: "cheap" for faster/cheaper, "expensive" for higher quality.',
            enum: ['cheap', 'expensive'],
          },
        },
        required: [],
      },
    },
  ],
};

/**
 * Create and return a chat session configured with the movie tool and system prompt.
 * Uses ai.chats.create() (not getGenerativeModel/startChat - those are from the older @google/generative-ai SDK).
 * @returns {Promise<Object|null>} Chat instance or null if API key missing
 */
export async function createAssistantChat() {
  if (!ai) return null;

  const systemInstruction = await loadChatPrompt();

  const chat = ai.chats.create({
    model: 'gemini-2.5-flash',
    config: {
      systemInstruction,
      tools: [movieTool],
      toolConfig: {
        functionCallingConfig: {
          mode: 'AUTO',
        },
      },
    },
  });

  return chat;
}

/**
 * Build a "Script Context" string from scenes for chat context.
 * Includes description, original narration, translated narration (if any), and image indicator.
 * @param {Array<{sceneNumber: number, description: string, narration: string, translatedNarration?: string, imageBlob?: Blob}>} scenes
 * @returns {string}
 */
export function buildScriptContext(scenes) {
  if (!scenes?.length) return '';
  return scenes
    .map((s) => {
      const lines = [
        `Scene ${s.sceneNumber ?? 0}:`,
        `  Description: ${s.description ?? ''}`,
        `  Narration (Original): ${s.narration ?? ''}`,
      ];
      if (s.translatedNarration != null && String(s.translatedNarration).trim() !== '') {
        lines.push(`  Narration (Translated): ${s.translatedNarration}`);
      }
      lines.push(`  Image: ${s.imageBlob ? 'present' : 'none'}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Send a message to the assistant and process the response (streaming).
 * Calls onChunk(text) as text arrives. If the response contains function calls (generateMovieScript), executes onScript.
 * @param {Object} chat - Chat instance from createAssistantChat
 * @param {string} message - User message
 * @param {Function} onScript - Callback (args) => void when generateMovieScript is called
 * @param {Array<Blob|File|null>} [anchorImages] - Optional anchor images [image1, image2, image3] to include in context
 * @param {Function} [onChunk] - Callback (text) => void for streaming text as it arrives
 * @param {string} [scriptContext] - Optional script context (scenes) to inject so the AI can reference specific scenes
 * @param {Object} [toolHandlers] - Optional handlers for chat tools (translateNarrations, generateYouTubeTitle, etc.)
 * @returns {Promise<{text: string, functionCalled: boolean}>}
 */
export async function sendAssistantMessage(chat, message, onScript, anchorImages = [], onChunk, scriptContext = '', toolHandlers = {}) {
  if (!chat) throw new Error('API key not configured');
  console.log('[AI Reel Maker] sendAssistantMessage called');

  const userText = scriptContext && scriptContext.trim()
    ? `Current generated script (use this to reference specific scenes when the user asks for improvements or suggestions):\n\n${scriptContext.trim()}\n\n---\n\nUser message: ${message}`
    : message;

  let messageContent = userText;
  const hasImages = anchorImages?.some((img) => img != null);
  if (hasImages) {
    const parts = [{ text: userText }];
    for (let i = 0; i < 3; i++) {
      const img = anchorImages[i];
      if (img) {
        const base64 = await blobToBase64(img);
        const mime = img.type || 'image/png';
        parts.push({ inlineData: { mimeType: mime, data: base64 } });
      }
    }
    messageContent = parts;
  }

  // Use non-streaming: streaming + function calls can hang (API waits for function response before stream ends)
  const response = await chat.sendMessage({ message: messageContent });

  // Extract function calls - check both getter and parts (SDK structure can vary)
  let functionCalls = response?.functionCalls;
  if (!functionCalls?.length) {
    const parts = response?.candidates?.[0]?.content?.parts || [];
    functionCalls = parts.filter((p) => p.functionCall).map((p) => p.functionCall).filter(Boolean);
  }
  const text = response?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .filter(Boolean)
    .join('')
    .trim() || '';

  console.log('[AI Reel Maker] hasFunctionCalls:', !!functionCalls?.length, '| functionCallNames:', functionCalls?.map((fc) => fc?.name) || [], '| textLength:', text?.length || 0);
  if (functionCalls && functionCalls.length > 0) {
    console.log('[AI Reel Maker] Tool called:', functionCalls.map((fc) => ({ name: fc?.name, args: fc?.args })));
    const confirmMessages = [];
    for (const fc of functionCalls) {
      const args = fc?.args || {};
      if (fc?.name === 'generateMovieScript' && fc?.args) {
        console.log('[AI Reel Maker] Executing generateMovieScript, scenes count:', fc.args.scenes?.length);
        onScript(fc.args);
        confirmMessages.push('I\'ve added the script to your scene editor. You can review and edit it there, then generate images and audio for each scene.');
      } else if (fc?.name === 'translateNarrations' && toolHandlers.onTranslateNarrations) {
        const lang = args.language || 'English';
        await toolHandlers.onTranslateNarrations(lang);
        confirmMessages.push(`I've translated all narrations to ${lang}. Switch to "Translated" view in the scene editor to see them.`);
      } else if (fc?.name === 'generateYouTubeTitle' && toolHandlers.onGenerateYouTubeTitle) {
        await toolHandlers.onGenerateYouTubeTitle();
        confirmMessages.push('I\'ve generated a YouTube title. Check the YouTube Metadata section.');
      } else if (fc?.name === 'generateYouTubeDescription' && toolHandlers.onGenerateYouTubeDescription) {
        await toolHandlers.onGenerateYouTubeDescription();
        confirmMessages.push('I\'ve generated a YouTube description. Check the YouTube Metadata section.');
      } else if (fc?.name === 'generateYouTubeThumbnail' && toolHandlers.onGenerateYouTubeThumbnail) {
        await toolHandlers.onGenerateYouTubeThumbnail(args?.modelTier);
        confirmMessages.push('I\'ve generated a YouTube thumbnail. Check the YouTube Metadata section.');
      }
    }
    const confirmText = confirmMessages.length > 0 ? confirmMessages.join(' ') : 'Done.';
    onChunk?.(confirmText);
    return { text: confirmText, functionCalled: true };
  }

  console.log('[AI Reel Maker] Text response (no tool call), length:', text?.length);

  // Fallback: model sometimes outputs JSON as text instead of calling the tool - try to parse and apply
  const parsed = tryParseScriptFromText(text);
  if (parsed) {
    console.log('[AI Reel Maker] Parsed script from text fallback, scenes count:', parsed.scenes?.length);
    onScript(parsed);
    const confirmText = 'I\'ve added the script to your scene editor. You can review and edit it there, then generate images and audio for each scene.';
    onChunk?.(confirmText);
    return { text: confirmText, functionCalled: true };
  }

  onChunk?.(text);
  return { text, functionCalled: false };
}

/** Try to extract and parse a scenes array from model text (fallback when model outputs JSON instead of calling tool) */
function tryParseScriptFromText(text) {
  if (!text?.trim()) return null;
  try {
    const cleaned = text.replace(/```json\n?|\n?```/g, '').trim();
    const match = cleaned.match(/\[[\s\S]*\]/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const scenes = arr.filter((s) => s && (s.description || s.narration));
    if (scenes.length === 0) return null;
    return { scenes };
  } catch {
    return null;
  }
}
