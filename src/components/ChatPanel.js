import React, { useState, useRef, useEffect } from 'react';

/**
 * Inline chat panel: scrollable message list, multiline input, Enter to send / Shift+Enter newline.
 * Status: loading (sending), optional error message.
 */
export default function ChatPanel({ messages, onSend, loading, error }) {
  const [input, setInput] = useState('');
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    onSend(trimmed);
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <section className="mb-8 p-6 rounded-xl bg-slate-800/50 border border-slate-700">
      <h2 className="text-lg font-semibold text-slate-200 mb-4">5. AI Assistant</h2>
      <p className="text-slate-400 text-sm mb-3">
        Ask for script improvements, translate narrations, or generate YouTube title, description, and thumbnail. The current script is included as context when you have scenes.
      </p>

      <div
        ref={scrollRef}
        className="overflow-y-auto p-4 rounded-lg bg-slate-800/80 border border-slate-600 space-y-4 min-h-[180px] max-h-[320px] mb-4"
      >
        {messages.length === 0 ? (
          <p className="text-slate-500 text-sm">Send a message to start. Try: &quot;Suggest improvements to the generated script&quot; or &quot;Translate narrations to Spanish.&quot;</p>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                  m.role === 'user'
                    ? 'bg-emerald-600/80 text-white'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                <p className="whitespace-pre-wrap">
                  {m.content}
                  {loading && i === messages.length - 1 && m.role === 'assistant' && (
                    <span className="inline-block w-0.5 h-4 ml-0.5 bg-current animate-pulse align-middle" aria-hidden />
                  )}
                </p>
              </div>
            </div>
          ))
        )}
        {loading && messages.length > 0 && messages[messages.length - 1]?.role === 'user' && (
          <div className="flex justify-start">
            <div className="bg-slate-700 rounded-lg px-3 py-2 text-slate-400 text-sm">
              Sending…
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3 p-2 rounded bg-red-900/30 border border-red-700/50 text-red-200 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your message… (Enter to send, Shift+Enter for new line)"
          disabled={loading}
          rows={2}
          className="flex-1 px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-slate-100 placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm resize-y min-h-[44px] max-h-[120px] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-medium text-sm transition-colors self-end"
        >
          Send
        </button>
      </form>
    </section>
  );
}
