
import React from 'react';
import { BrainCircuitIcon } from './IconComponents';

export const Header: React.FC = () => {
  return (
    <header className="bg-gray-900/80 backdrop-blur-sm border-b border-gray-700/50 sticky top-0 z-10">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center">
            <BrainCircuitIcon className="h-8 w-8 text-indigo-400" />
            <h1 className="ml-3 text-2xl font-bold text-white tracking-tight">
              AI Brain Tumor Detector
            </h1>
          </div>
          <div className="hidden md:block">
            <p className="text-sm text-gray-400">Powered by Gemini AI</p>
          </div>
        </div>
      </div>
    </header>
  );
};
