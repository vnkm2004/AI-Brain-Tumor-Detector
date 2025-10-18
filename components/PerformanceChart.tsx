import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { Metrics } from '../types';

interface PerformanceChartProps {
  metrics: Metrics;
}

const colors = ['#818cf8', '#60a5fa', '#34d399'];

export const PerformanceChart: React.FC<PerformanceChartProps> = ({ metrics }) => {
  const data = [
    { name: 'Precision', value: metrics.precision },
    { name: 'Recall', value: metrics.recall },
    { name: 'F1-Score', value: metrics.f1Score },
  ];

  return (
      <ResponsiveContainer width="100%" height={250}>
        <BarChart
          data={data}
          margin={{
            top: 5,
            right: 20,
            left: -10,
            bottom: 5,
          }}
          barSize={40}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#4a5568" />
          <XAxis dataKey="name" stroke="#a0aec0" fontSize={12} />
          <YAxis stroke="#a0aec0" domain={[0.9, 1]} ticks={[0.9, 0.95, 1]} fontSize={12} />
          <Tooltip 
             contentStyle={{ 
                backgroundColor: 'rgba(31, 41, 55, 0.8)', 
                borderColor: '#4a5568',
                borderRadius: '0.5rem'
             }} 
             labelStyle={{ color: '#e5e7eb' }}
          />
          <Bar dataKey="value" fill="#8884d8" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
  );
};