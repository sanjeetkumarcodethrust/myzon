import React from 'react';
import { MyZonAiWorkspace } from '../components/ai/MyZonAiWorkspace';

export const AIChatPage = () => {
  return (
    <div className="bg-[#0a0b0e] min-h-[calc(100vh-140px)] py-4 px-3 sm:px-6 lg:px-8">
      <div className="max-w-[1400px] mx-auto h-[calc(100vh-180px)] min-h-[560px] rounded-3xl overflow-hidden shadow-2xl">
        <MyZonAiWorkspace mode="full" />
      </div>
    </div>
  );
};
