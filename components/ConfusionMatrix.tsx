import React from 'react';
import type { ConfusionMatrixData } from '../types';

interface ConfusionMatrixProps {
  data: ConfusionMatrixData;
}

export const ConfusionMatrix: React.FC<ConfusionMatrixProps> = ({ data }) => {
  return (
    <div className="flex justify-center items-center">
        <div className="grid grid-cols-[auto_1fr_1fr] grid-rows-[auto_1fr_1fr] gap-1 text-xs text-center font-mono">
            {/* Corner */}
            <div className="p-2"></div>
            {/* Predicted Labels */}
            <div className="p-2 font-bold text-indigo-300">Predicted: Tumor</div>
            <div className="p-2 font-bold text-indigo-300">Predicted: No Tumor</div>
            
            {/* Actual Label: Positive */}
            <div className="p-2 -rotate-90 font-bold text-indigo-300 whitespace-nowrap">Actual: Tumor</div>
            <div className="bg-green-800/50 rounded-lg p-4 flex flex-col justify-center items-center border border-green-500/50 min-w-[100px]">
                <span className="font-bold text-2xl text-white">{data.tp}</span>
                <span className="text-green-300">True Positive</span>
            </div>
            <div className="bg-red-800/50 rounded-lg p-4 flex flex-col justify-center items-center border border-red-500/50">
                <span className="font-bold text-2xl text-white">{data.fn}</span>
                <span className="text-red-300">False Negative</span>
            </div>
            
            {/* Actual Label: Negative */}
            <div className="p-2 -rotate-90 font-bold text-indigo-300 whitespace-nowrap">Actual: No Tumor</div>
            <div className="bg-orange-800/50 rounded-lg p-4 flex flex-col justify-center items-center border border-orange-500/50">
                <span className="font-bold text-2xl text-white">{data.fp}</span>
                <span className="text-orange-300">False Positive</span>
            </div>
            <div className="bg-green-800/50 rounded-lg p-4 flex flex-col justify-center items-center border border-green-500/50">
                <span className="font-bold text-2xl text-white">{data.tn}</span>
                <span className="text-green-300">True Negative</span>
            </div>
        </div>
    </div>
  );
};