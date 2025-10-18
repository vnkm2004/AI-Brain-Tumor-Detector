export interface Metrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  loss: number;
}

export interface ConfusionMatrixData {
  tp: number;
  tn: number;
  fp: number;
  fn: number;
}

export interface AnalysisResult {
  hasTumor: boolean;
  report: string;
  metrics: Metrics;
  confusionMatrix: ConfusionMatrixData;
}

export interface TumorOverlay {
  path: string;
  viewBox: string;
  style: React.CSSProperties;
}

export interface AnalysisParams {
  hasTumor: boolean;
  modelName?: string;
  stage?: string;
  location?: string;
  type?: string;
  volume?: string;
  massEffect?: string;
}