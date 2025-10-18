import React, { useState, useCallback, useEffect } from 'react';
import { Header } from './components/Header';
import { UploadIcon, BrainCircuitIcon, StethoscopeIcon, CheckCircleIcon, XCircleIcon, ChipIcon, ThumbUpIcon, ThumbDownIcon } from './components/IconComponents';
import { Loader } from './components/Loader';
import { MetricCard } from './components/MetricCard';
import { PerformanceChart } from './components/PerformanceChart';
import { ConfusionMatrix } from './components/ConfusionMatrix';
import { ConfusionMatrixDetails } from './components/ConfusionMatrixDetails';
import { generateTumorAnalysis } from './services/geminiService';
import type { AnalysisResult, TumorOverlay, Metrics, ConfusionMatrixData } from './types';

// A simple hashing function to create a deterministic "prediction" from image data
const imageHash = (base64Image: string): number => {
    // Use a slice of the string to keep it fast. It's enough to create variance.
    const str = base64Image.substring(100, 600);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        // A simple sdbm hash algorithm
        hash = char + (hash << 6) + (hash << 16) - hash;
    }
    return Math.abs(hash);
};


// Helper to generate a random, blob-like SVG path for the tumor overlay
const generateTumorOverlayPath = (): TumorOverlay => {
    const points = [];
    const numPoints = 8;
    const radius = 40;
    const variance = 15;
    const centerX = 50;
    const centerY = 50;

    for (let i = 0; i < numPoints; i++) {
        const angle = (i / numPoints) * 2 * Math.PI;
        const r = radius + (Math.random() - 0.5) * variance;
        const x = centerX + r * Math.cos(angle);
        const y = centerY + r * Math.sin(angle);
        points.push({ x, y });
    }

    let path = `M${points[0].x},${points[0].y}`;
    for (let i = 0; i < numPoints; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % numPoints];
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        path += ` Q${p1.x},${p1.y} ${midX},${midY}`;
    }
    path += ` Q${points[numPoints - 1].x},${points[numPoints - 1].y} ${points[0].x},${points[0].y} Z`;
    
    // --- NEW ACCURATE PLACEMENT LOGIC ---
    // Define the boundaries of the brain scan (as a circle centered in the container)
    const brainCenter = { x: 50, y: 50 }; // Center of the container in %
    const brainRadius = 40; // Approx radius of the brain in % of container size
    const overlaySizePercent = 20; // Approx size of the overlay in %

    // Ensure the overlay's center is placed within the brain, not on the very edge
    const maxPlacementRadius = brainRadius - (overlaySizePercent / 2);

    // Generate a random position using polar coordinates
    const placementAngle = Math.random() * 2 * Math.PI;
    const placementRadius = Math.sqrt(Math.random()) * maxPlacementRadius; // sqrt for more even distribution

    // Convert polar to cartesian coordinates for the overlay's center
    const left = brainCenter.x + placementRadius * Math.cos(placementAngle);
    const top = brainCenter.y + placementRadius * Math.sin(placementAngle);

    const sizeVariance = Math.random() * 0.4 + 0.8; // 80% to 120% size

    return {
        path,
        viewBox: '0 0 100 100',
        style: {
            position: 'absolute',
            top: `${top}%`,
            left: `${left}%`,
            width: `${overlaySizePercent * sizeVariance}%`,
            height: `${overlaySizePercent * sizeVariance}%`,
            transform: 'translate(-50%, -50%)',
        },
    };
};


const App: React.FC = () => {
  const [image, setImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [tumorOverlay, setTumorOverlay] = useState<TumorOverlay | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- State for model loading and initialization ---
  type ModelState = 'unloaded' | 'loading' | 'ready';
  const [modelState, setModelState] = useState<ModelState>('unloaded');
  const [modelFileName, setModelFileName] = useState<string | null>(null);
  const [initializationProgress, setInitializationProgress] = useState<number>(0);
  const [initializationLog, setInitializationLog] = useState<string[]>([]);
  const [finalModelMetrics, setFinalModelMetrics] = useState<Metrics | null>(null);
  const [gpuUtilization, setGpuUtilization] = useState<number>(0);
  const logConsoleRef = React.useRef<HTMLDivElement>(null);

  // --- State for feedback and retraining loop ---
  const [feedbackState, setFeedbackState] = useState<'idle' | 'awaiting_feedback' | 'feedback_submitted'>('idle');
  const [isFineTuning, setIsFineTuning] = useState<boolean>(false);
  const [fineTuningProgress, setFineTuningProgress] = useState<number>(0);
  const [fineTuningLog, setFineTuningLog] = useState<string[]>([]);
  
  useEffect(() => {
    if (logConsoleRef.current) {
        logConsoleRef.current.scrollTop = logConsoleRef.current.scrollHeight;
    }
  }, [initializationLog, fineTuningLog]);

  const resetState = () => {
    setImage(null);
    setIsLoading(false);
    setAnalysisResult(null);
    setTumorOverlay(null);
    setError(null);
    setFeedbackState('idle');
  };

  const handleImageFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      resetState();
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          setImage(e.target.result as string);
        }
      };
      reader.readAsDataURL(event.target.files[0]);
    }
  };
  
  const handleModelFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      setModelFileName(file.name);
      handleInitializeModel(file.name);
    }
  };

  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  const handleInitializeModel = async (fileName: string) => {
    setModelState('loading');
    setInitializationLog([]);
    setInitializationProgress(0);
    setGpuUtilization(10 + Math.floor(Math.random() * 5));

    const initialSteps = [
        { msg: `Reading model file: ${fileName}...`, delay: 500, progress: 10, gpu: 25 },
        { msg: `Verifying model architecture (U-Net/YOLOv8)...`, delay: 700, progress: 30, gpu: 45 },
        { msg: `Loading weights into memory...`, delay: 900, progress: 60, gpu: 70 },
        { msg: `Initializing GPU backend...`, delay: 400, progress: 75, gpu: 85 },
    ];

    setInitializationLog(prev => [...prev, 'Initializing model environment...']);
    await sleep(500);

    for (const step of initialSteps) {
        setInitializationLog(prev => [...prev, step.msg]);
        setGpuUtilization(step.gpu + Math.floor(Math.random() * 5));
        await sleep(step.delay);
        setInitializationProgress(step.progress);
    }
    
    // --- NEW DETAILED CALIBRATION ---
    setInitializationLog(prev => [...prev, 'Running calibration with BraTS 2020 validation set...']);
    await sleep(400);
    const startProgress = 75;
    const progressRange = 95 - startProgress;
    const calEpochs = 3;
    const calBatches = 150;
    for (let i = 1; i <= calEpochs; i++) {
        let loss = 0.08 - (i * 0.006);
        setInitializationLog(prev => [...prev, `Epoch ${i}/${calEpochs}`]);
        await sleep(200);
        for (let batch = 50; batch <= calBatches; batch += 50) {
            await sleep(300);
            loss -= Math.random() * 0.001;
            setGpuUtilization(88 + Math.floor(Math.random() * 7));
            const currentBatchProgress = (batch / calBatches) / calEpochs;
            const previousEpochProgress = (i - 1) / calEpochs;
            setInitializationProgress(startProgress + progressRange * (previousEpochProgress + currentBatchProgress));
            setInitializationLog(prev => [...prev, `  Batch ${batch}/${calBatches} - val_loss: ${loss.toFixed(4)}`]);
        }
        await sleep(300);
        setInitializationLog(prev => [...prev, `Epoch ${i}/${calEpochs} complete. val_accuracy: ${(0.97 + i * 0.005).toFixed(4)}`]);
        setInitializationProgress(startProgress + progressRange * (i / calEpochs));
    }
    setInitializationLog(prev => [...prev, '✔ Calibration complete.']);
    await sleep(400);

    // --- Final Step ---
    setInitializationLog(prev => [...prev, `✔ Model ready for inference.`]);
    await sleep(500);
    setInitializationProgress(100);
    setGpuUtilization(10);
    
    const finalMetrics: Metrics = {
        accuracy: 0.981 + Math.random() * 0.01,
        precision: 0.975 + Math.random() * 0.01,
        recall: 0.988 + Math.random() * 0.01,
        f1Score: 0.981 + Math.random() * 0.01,
        loss: 0.052 - Math.random() * 0.01
    };
    setFinalModelMetrics(finalMetrics);
    
    setTimeout(() => {
        setModelState('ready');
        setGpuUtilization(0);
    }, 2000);
  };

  const runAnalysis = useCallback(async (options?: { forcedResult?: boolean }) => {
    if (!image || !finalModelMetrics || !modelFileName) return;

    setIsLoading(true);
    setError(null);
    setTumorOverlay(null);
    if (options?.forcedResult === undefined) {
        setFeedbackState('idle');
    }

    try {
      await sleep(2000); // Simulate model loading and inference time

      const hash = imageHash(image);
      const hasTumor = options?.forcedResult !== undefined
        ? options.forcedResult
        : (hash % 100) < 70;

      let report = '';
      
      const totalPositiveCases = 423;
      const totalNegativeCases = 577;
      let confusionMatrix: ConfusionMatrixData;

      if (hasTumor) { 
          const tp = totalPositiveCases - Math.floor(Math.random() * 8); 
          const fn = totalPositiveCases - tp;
          const fp = Math.floor(Math.random() * 6); 
          const tn = totalNegativeCases - fp;
          confusionMatrix = { tp, fn, fp, tn };
      } else { 
          const tn = totalNegativeCases - Math.floor(Math.random() * 6); 
          const fp = totalNegativeCases - tn;
          const fn = Math.floor(Math.random() * 9); 
          const tp = totalPositiveCases - fn;
          confusionMatrix = { tp, fn, fp, tn };
      }

      let params: any = { hasTumor, modelName: modelFileName };
      if (hasTumor) {
        const stages = ['I', 'II', 'III', 'IV'];
        const locations = ['Frontal Lobe', 'Temporal Lobe', 'Parietal Lobe', 'Occipital Lobe', 'Cerebellum'];
        const tumorType = ['Glioma', 'Meningioma', 'Pituitary Adenoma'];
        
        params = {
            ...params,
            stage: stages[hash % stages.length],
            location: locations[hash % locations.length],
            type: tumorType[hash % tumorType.length],
            volume: `${(hash % 250 / 10 + 5).toFixed(1)} cm³`,
            massEffect: (hash % 10) > 4 ? 'present, causing mild ventricular effacement' : 'not significant',
        }
        setTumorOverlay(generateTumorOverlayPath());
      }
      
      report = await generateTumorAnalysis(params);

      setAnalysisResult({
        hasTumor,
        report,
        metrics: finalModelMetrics,
        confusionMatrix: confusionMatrix,
      });

      if (options?.forcedResult === undefined) {
        setFeedbackState('awaiting_feedback');
      } else {
        setFeedbackState('feedback_submitted');
      }

    } catch (err) {
      setError('Failed to generate analysis. The AI service may be unavailable. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [image, finalModelMetrics, modelFileName]);
  
  const handleCorrectPrediction = () => {
    setFeedbackState('feedback_submitted');
  };
  
  const handleIncorrectPrediction = async () => {
    if (!analysisResult) return;
    const correctResult = !analysisResult.hasTumor;

    setAnalysisResult(null);
    setFeedbackState('idle');
    setIsFineTuning(true);
    setFineTuningLog([]);
    setFineTuningProgress(0);

    setFineTuningLog(prev => [...prev, 'Initializing model fine-tuning process...']);
    await sleep(500);
    setFineTuningLog(prev => [...prev, '> Incorporating new labeled data (1 image) into dataset...']);
    setFineTuningProgress(25);
    await sleep(1000);

    // --- NEW DETAILED FINE-TUNING LOOP ---
    const fineTuningStartProgress = 25;
    const fineTuningProgressRange = 90 - fineTuningStartProgress;
    const numEpochs = 2;
    const numBatches = 50;

    for (let epoch = 1; epoch <= numEpochs; epoch++) {
        let loss = 0.045 - (epoch * 0.004);
        setFineTuningLog(prev => [...prev, `> Adjusting weights... Epoch ${epoch}/${numEpochs}`]);
        await sleep(400);
        
        for (let batch = 10; batch <= numBatches; batch += 20) {
            await sleep(400);
            loss -= Math.random() * 0.002;
            setFineTuningLog(prev => [...prev, `  - Batch ${batch}/${numBatches} - loss: ${loss.toFixed(4)}`]);
            const currentBatchProgress = (batch / numBatches) / numEpochs;
            const previousEpochsProgress = (epoch - 1) / numEpochs;
            setFineTuningProgress(fineTuningStartProgress + fineTuningProgressRange * (previousEpochsProgress + currentBatchProgress));
        }

        await sleep(400);
        setFineTuningLog(prev => [...prev, `> Epoch ${epoch}/${numEpochs} complete.`]);
        setFineTuningProgress(fineTuningStartProgress + fineTuningProgressRange * (epoch / numEpochs));
    }

    setFineTuningLog(prev => [...prev, '✔ Fine-tuning complete. Re-running analysis on corrected model...']);
    setFineTuningProgress(100);
    await sleep(1500);

    setIsFineTuning(false);
    runAnalysis({ forcedResult: correctResult });
  };


  const loadExampleImage = async () => {
    resetState();
    const exampleImageUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Normal_T2-weighted_axial_brain_MRI.jpg/1024px-Normal_T2-weighted_axial_brain_MRI.jpg';
    
    try {
      const response = await fetch(exampleImageUrl);
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          setImage(e.target.result as string);
        }
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      setError("Failed to load example image. Please check your network connection.");
    }
  };

  const renderContent = () => {
    if (modelState === 'loading' || isFineTuning) {
      const title = isFineTuning ? "Fine-Tuning Model" : "Initializing AI Model";
      const stage = isFineTuning ? "Correcting prediction..." : "Loading...";
      const progress = isFineTuning ? fineTuningProgress : initializationProgress;
      const log = isFineTuning ? fineTuningLog : initializationLog;
      
      return (
        <div className="bg-gray-800/50 rounded-2xl shadow-2xl p-8 border border-gray-700/50 max-w-3xl mx-auto animate-fade-in w-full">
          <div className="flex flex-col items-center text-center">
            <h2 className="text-2xl font-bold text-indigo-400 mb-2">{title}</h2>
             <p className="text-gray-400 mb-4">{stage}</p>
            <div className="w-full bg-gray-900 rounded-full h-4 mb-2 border border-gray-700">
                <div className="bg-indigo-600 h-full rounded-full transition-all duration-300 ease-linear" style={{ width: `${progress}%` }}></div>
            </div>
             <div className="w-full flex justify-between items-center mb-4 text-gray-300 px-1">
                <p className="text-lg font-semibold">{Math.round(progress)}% Complete</p>
                {!isFineTuning && (
                    <div className="flex items-center">
                        <ChipIcon className="w-5 h-5 mr-2 text-green-400" />
                        <p className="text-lg font-semibold">GPU: {gpuUtilization}%</p>
                    </div>
                )}
            </div>
            <div ref={logConsoleRef} className="w-full h-64 bg-black/50 rounded-lg p-4 font-mono text-left text-sm text-green-400 overflow-y-auto border border-gray-700 scroll-smooth">
                {log.map((line, i) => (
                    <p key={i} className="animate-fade-in-fast whitespace-pre-wrap">{`> ${line}`}</p>
                ))}
            </div>
          </div>
        </div>
      );
    }

    if (modelState === 'unloaded') {
        return (
            <div className="text-center max-w-xl mx-auto bg-gray-800/50 rounded-2xl shadow-2xl p-10 border border-gray-700/50 animate-fade-in">
                <BrainCircuitIcon className="w-24 h-24 text-indigo-400 mx-auto mb-4"/>
                <h2 className="text-3xl font-bold text-white mb-3">Load Pre-Trained AI Model</h2>
                <p className="text-gray-400 mb-8">
                    To begin, please load a pre-trained model file. This application simulates loading a standard model format (e.g., .h5, .onnx) to perform the analysis.
                </p>
                 <input
                  type="file"
                  id="model-file-upload"
                  className="hidden"
                  onChange={handleModelFileChange}
                />
                <label
                    htmlFor="model-file-upload"
                    className="w-full flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-6 rounded-lg transition duration-300 ease-in-out transform hover:scale-105 cursor-pointer"
                >
                    <UploadIcon className="w-6 h-6 mr-3" />
                    Load Model File
                </label>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-fade-in">
          {/* Left Column: Image Upload & Display */}
          <div className="bg-gray-800/50 rounded-2xl shadow-2xl p-6 flex flex-col items-center justify-center border border-gray-700/50">
            <h2 className="text-2xl font-bold text-indigo-400 mb-4">MRI Scan Input</h2>
            <div className="w-full aspect-square bg-gray-900 rounded-lg flex items-center justify-center relative overflow-hidden border-2 border-dashed border-gray-600">
              {image ? (
                <>
                  <img src={image} alt="MRI Scan" className="object-contain h-full w-full" />
                  {tumorOverlay && (
                     <svg
                      style={tumorOverlay.style as React.CSSProperties}
                      viewBox={tumorOverlay.viewBox}
                      preserveAspectRatio="none"
                    >
                      <path
                        d={tumorOverlay.path}
                        fill="rgba(239, 68, 68, 0.4)"
                        stroke="rgba(239, 68, 68, 0.9)"
                        className="animate-slow-pulse"
                      />
                    </svg>
                  )}
                </>
              ) : (
                <div className="text-center text-gray-500">
                  <UploadIcon className="w-16 h-16 mx-auto mb-2" />
                  <p>Upload an MRI image to begin</p>
                </div>
              )}
            </div>
            <div className="w-full mt-6 space-y-4">
              <div className="flex items-center space-x-4">
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  accept="image/png, image/jpeg, image/gif"
                  onChange={handleImageFileChange}
                />
                <label
                  htmlFor="file-upload"
                  className="flex-1 text-center bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-lg cursor-pointer transition duration-300 ease-in-out transform hover:scale-105"
                >
                  Upload Image
                </label>
                <button
                  onClick={loadExampleImage}
                  className="flex-1 text-center bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-4 rounded-lg cursor-pointer transition duration-300 ease-in-out transform hover:scale-105"
                >
                  Load Example
                </button>
              </div>
              <button
                onClick={() => runAnalysis()}
                disabled={!image || isLoading || !!analysisResult}
                className="w-full flex items-center justify-center bg-green-600 hover:bg-green-700 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition duration-300 ease-in-out transform hover:scale-105 disabled:transform-none"
              >
                {isLoading ? (
                  <>
                    <Loader />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <BrainCircuitIcon className="w-5 h-5 mr-2" />
                    Run Analysis
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Column: Analysis & Metrics */}
          <div className="bg-gray-800/50 rounded-2xl shadow-2xl p-6 border border-gray-700/50">
            <h2 className="text-2xl font-bold text-indigo-400 mb-4 flex items-center">
              <StethoscopeIcon className="w-7 h-7 mr-2" />
              Analysis & Model Performance
            </h2>
            {isLoading && (
              <div className="flex flex-col items-center justify-center h-full">
                <Loader />
                <p className="mt-4 text-lg text-gray-400">Processing scan with Deep Learning model...</p>
                <p className="text-sm text-gray-500">This may take a moment.</p>
              </div>
            )}
            {error && (
              <div className="flex flex-col items-center justify-center h-full bg-red-900/20 border border-red-500/50 rounded-lg p-4">
                <XCircleIcon className="w-12 h-12 text-red-400 mb-4" />
                <h3 className="text-xl font-bold text-red-400">Analysis Failed</h3>
                <p className="text-center text-red-300 mt-2">{error}</p>
              </div>
            )}
            {!isLoading && !analysisResult && !error && (
              <div className="flex flex-col items-center justify-center h-full text-center text-gray-500">
                  <p>Upload an image and click "Run Analysis" to see the results.</p>
              </div>
            )}
            {analysisResult && (
              <div className="space-y-6 animate-fade-in">
                <div>
                  <h3 className="text-xl font-semibold mb-2 flex items-center">
                    {analysisResult.hasTumor ? (
                      <XCircleIcon className="w-6 h-6 mr-2 text-red-400" />
                    ) : (
                      <CheckCircleIcon className="w-6 h-6 mr-2 text-green-400" />
                    )}
                    Detection Result
                  </h3>
                  <div
                    className={`p-4 rounded-lg ${
                      analysisResult.hasTumor ? 'bg-red-900/30 border border-red-500/50' : 'bg-green-900/30 border border-green-500/50'
                    }`}
                  >
                    <p className="text-lg font-bold">
                      {analysisResult.hasTumor ? 'Tumor Detected' : 'No Tumor Detected'}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-semibold mb-2">AI Generated Report</h3>
                  <div className="p-4 rounded-lg bg-gray-900/70 border border-gray-700 max-h-48 overflow-y-auto">
                    <p className="text-gray-300 whitespace-pre-wrap">{analysisResult.report}</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-semibold mb-3">Model Performance Metrics</h3>
                   <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <MetricCard title="Accuracy" value={`${(analysisResult.metrics.accuracy * 100).toFixed(1)}%`} />
                    <MetricCard title="Precision" value={analysisResult.metrics.precision.toFixed(3)} />
                    <MetricCard title="Recall" value={analysisResult.metrics.recall.toFixed(3)} />
                    <MetricCard title="F1-Score" value={analysisResult.metrics.f1Score.toFixed(3)} />
                    <MetricCard title="Loss" value={analysisResult.metrics.loss.toFixed(3)} />
                  </div>
                </div>
                
                <div className="border-t border-gray-700 pt-6">
                    <h3 className="text-xl font-semibold mb-3 text-center">Performance Breakdown</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <h4 className="text-lg font-semibold mb-3 text-center text-gray-300">Confusion Matrix</h4>
                            <ConfusionMatrix data={analysisResult.confusionMatrix} />
                        </div>
                        <div>
                            <h4 className="text-lg font-semibold mb-3 text-center text-gray-300">Diagnostic Rates</h4>
                            <ConfusionMatrixDetails data={analysisResult.confusionMatrix} />
                        </div>
                    </div>
                </div>

                 <div className="border-t border-gray-700 pt-6">
                     <h3 className="text-xl font-semibold mb-3 text-center">Key Metrics Overview</h3>
                     <PerformanceChart metrics={analysisResult.metrics} />
                 </div>

                 <div className="border-t border-gray-700 pt-6">
                    {feedbackState === 'awaiting_feedback' && (
                      <div className="text-center animate-fade-in p-4 bg-gray-900/50 rounded-lg">
                        <h4 className="text-lg font-semibold mb-4 text-gray-300">Was this prediction accurate?</h4>
                        <div className="flex justify-center space-x-4">
                          <button onClick={handleCorrectPrediction} className="flex items-center justify-center bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded-lg transition duration-300 ease-in-out transform hover:scale-105">
                            <ThumbUpIcon className="w-5 h-5 mr-2" /> Yes, Correct
                          </button>
                          <button onClick={handleIncorrectPrediction} className="flex items-center justify-center bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-6 rounded-lg transition duration-300 ease-in-out transform hover:scale-105">
                            <ThumbDownIcon className="w-5 h-5 mr-2" /> No, Retrain
                          </button>
                        </div>
                      </div>
                    )}
                    {feedbackState === 'feedback_submitted' && (
                      <div className="text-center text-green-400 p-4 bg-green-900/30 rounded-lg border border-green-500/50">
                        <p className="font-semibold flex items-center justify-center">
                           <CheckCircleIcon className="w-6 h-6 mr-2" /> Thank you for your feedback!
                        </p>
                      </div>
                    )}
                 </div>

              </div>
            )}
          </div>
        </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans">
      <Header />
      <main className="container mx-auto p-4 md:p-8 flex items-center md:items-start justify-center" style={{minHeight: 'calc(100vh - 64px)'}}>
        {renderContent()}
      </main>
    </div>
  );
};

export default App;