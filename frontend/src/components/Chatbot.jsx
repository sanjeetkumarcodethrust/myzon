import React, { useState } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import { MyZonAiWorkspace } from './ai/MyZonAiWorkspace';

export const Chatbot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="fixed bottom-5 right-5 z-50 select-none">
      {isOpen && (
        <div
          className={`rounded-3xl shadow-2xl overflow-hidden mb-3 animate-in slide-in-from-bottom-5 fade-in duration-200 transition-all ${
            isExpanded
              ? 'w-[calc(100vw-2rem)] sm:w-[680px] h-[80vh] max-h-[760px]'
              : 'w-[calc(100vw-2rem)] sm:w-[410px] h-[540px] max-h-[80vh]'
          }`}
        >
          <MyZonAiWorkspace
            mode="panel"
            isExpanded={isExpanded}
            onToggleExpand={() => setIsExpanded((e) => !e)}
            onClose={() => setIsOpen(false)}
          />
        </div>
      )}

      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="bg-[#121316] hover:bg-neutral-900 text-amber-400 border border-amber-500/40 px-4 py-3.5 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 group cursor-pointer flex items-center gap-2"
          aria-label="Open MyZon AI Assistant"
        >
          <Bot size={22} className="group-hover:scale-110 transition-transform" />
          <span className="text-xs font-black tracking-wide hidden sm:inline">MyZon AI</span>
          <Sparkles size={13} className="text-amber-300 hidden sm:inline" />
        </button>
      )}
    </div>
  );
};
