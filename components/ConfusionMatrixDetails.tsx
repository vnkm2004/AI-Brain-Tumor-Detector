import React from 'react';
import type { ConfusionMatrixData } from '../types';

interface ConfusionMatrixDetailsProps {
  data: ConfusionMatrixData;
}

const MetricRow: React.FC<{ label: string; value: string | number; description: string; className?: string }> = ({ label, value, description, className = 'text-gray-300' }) => (
    <div className="flex justify-between items-baseline py-2 border-b border-gray-700/50">
        <div>
            <p className="font-semibold text-indigo-300">{label}</p>
            <p className="text-xs text-gray-500">{description}</p>
        </div>
        <p className={`text-lg font-mono font-bold ${className}`}>{value}</p>
    </div>
);


export const ConfusionMatrixDetails: React.FC<ConfusionMatrixDetailsProps> = ({ data }) => {
    const { tp, tn, fp, fn } = data;

    // Derived Metrics Calculations
    const totalActualPositive = tp + fn;
    const totalActualNegative = tn + fp;
    const totalPredictedPositive = tp + fp;

    const tpr = totalActualPositive > 0 ? (tp / totalActualPositive) : 0; // True Positive Rate (Recall)
    const tnr = totalActualNegative > 0 ? (tn / totalActualNegative) : 0; // True Negative Rate (Specificity)
    const fpr = totalActualNegative > 0 ? (fp / totalActualNegative) : 0; // False Positive Rate
    const fdr = totalPredictedPositive > 0 ? (fp / totalPredictedPositive) : 0; // False Discovery Rate

  return (
    <div className="bg-gray-900/50 p-4 rounded-lg border border-gray-700/80 w-full h-full flex flex-col justify-center">
       <div className="space-y-2">
            <MetricRow label="True Positive Rate" value={`${(tpr * 100).toFixed(1)}%`} description="Recall / Sensitivity" className="text-green-400" />
            <MetricRow label="True Negative Rate" value={`${(tnr * 100).toFixed(1)}%`} description="Specificity" className="text-green-400" />
            <MetricRow label="False Positive Rate" value={`${(fpr * 100).toFixed(1)}%`} description="Type I Error" className="text-orange-400" />
            <MetricRow label="False Discovery Rate" value={`${(fdr * 100).toFixed(1)}%`} description="Incorrect Positives" className="text-red-400" />
       </div>
    </div>
  );
};