
import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
}

export const MetricCard: React.FC<MetricCardProps> = ({ title, value }) => {
  return (
    <div className="bg-gray-900/50 p-4 rounded-lg text-center border border-gray-700/80 transition-all duration-300 hover:bg-gray-800/70 hover:border-indigo-500">
      <p className="text-sm text-gray-400 font-medium">{title}</p>
      <p className="text-2xl font-bold text-indigo-300 mt-1">{value}</p>
    </div>
  );
};
