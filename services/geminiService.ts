import { GoogleGenAI } from "@google/genai";
import type { AnalysisParams } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

export const generateTumorAnalysis = async (params: AnalysisParams): Promise<string> => {
    let prompt;
    const modelInfo = `The analysis was performed using the pre-trained model: ${params.modelName || 'proprietary deep learning model'}, which features a hybrid U-Net (for segmentation) and YOLOv8 (for detection) architecture.`;

    if (params.hasTumor) {
        prompt = `
        You are a medical AI assistant providing a summary for a medical professional.
        ${modelInfo}

        The model analyzed a brain MRI and detected an anomalous mass consistent with a tumor.

        Model Findings:
        - Classification: ${params.type || 'Not Specified'}
        - Estimated Stage: ${params.stage || 'Not Specified'}
        - Approximate Location: ${params.location || 'Not Specified'}
        - Estimated Tumor Volume: ${params.volume || 'Not Calculated'}
        - Observed Mass Effect: ${params.massEffect || 'None observed'}

        Write a concise, professional-sounding analysis report based on these simulated findings.
        - Start with a clear statement of the detection and the model used.
        - Describe the characteristics (type, location, volume, mass effect).
        - Conclude with a recommendation for further clinical correlation and histopathological analysis.
        - Do not provide a definitive diagnosis. The language should be neutral and technical.
        - Keep the report to 2-3 short paragraphs.
        `;
    } else {
        prompt = `
        You are a medical AI assistant providing a summary for a medical professional.
        ${modelInfo}
        The model analyzed a brain MRI scan and found no evidence of neoplastic formations or other significant anomalies.

        Write a concise, professional-sounding analysis report confirming the negative result.
        - State clearly that no abnormalities consistent with a tumor were detected by the model.
        - Mention that the visible brain structures and ventricular system appear within normal limits.
        - Conclude by stating that the scan is clear from the perspective of the model's analysis.
        - Do not provide medical advice.
        - Keep the report to one short paragraph.
        `;
    }

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                temperature: 0.4,
                topP: 0.95,
                topK: 40
            }
        });
        return response.text.trim();
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        throw new Error("Failed to communicate with the AI analysis service.");
    }
};