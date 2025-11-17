import RNFS from 'react-native-fs';
import ImageResizer from '@bam.tech/react-native-image-resizer';
import GeminiService from './geminiService';

class TensorFlowLiteService {
  static isInitialized = false;

  static async initialize() {
    try {
      console.log('🧠 [GEMINI-ONLY] Initializing Gemini-only detection...');
      // No model loading needed - just Gemini API
      await new Promise(resolve => setTimeout(resolve, 100)); // Minimal delay
      this.isInitialized = true;
      console.log('✅ [GEMINI-ONLY] Gemini detection ready!');
      console.log('🎯 [GEMINI-ONLY] Real AI accuracy with no fallbacks');
      return true;
    } catch (error) {
      console.error('❌ [GEMINI-ONLY] Initialization failed:', error);
      this.isInitialized = false;
      return false;
    }
  }

  static async detectWasteItem(imagePath) {
    try {
      console.log('🧠 [GEMINI-ONLY] Starting real Gemini detection...');

      if (!this.isInitialized) {
        throw new Error('Gemini detection not ready');
      }

      // Step 1: Optimize image for Gemini API
      console.log('🖼️ [GEMINI-ONLY] Optimizing image...');
      const startPreprocess = Date.now();
      const processedPath = await this.preprocessImage(imagePath);
      const base64Image = await RNFS.readFile(processedPath, 'base64');
      const preprocessTime = Date.now() - startPreprocess;
      console.log(`✅ [GEMINI-ONLY] Image optimized in ${preprocessTime}ms`);

      // Step 2: Real Gemini analysis - no fallbacks
      console.log('🚀 [GEMINI-ONLY] Running real Gemini AI analysis...');
      const startAnalysis = Date.now();

      try {
        const analysisResult = await GeminiService.analyzeWasteImage(
          base64Image,
        );
        const analysisTime = Date.now() - startAnalysis;

        console.log(
          `⚡ [GEMINI-ONLY] Real analysis completed in ${analysisTime}ms`,
        );
        console.log(`🎯 [GEMINI-ONLY] Detected: ${analysisResult.item_name}`);

        // Format result to match expected structure
        return {
          success: true,
          item: analysisResult.item_name,
          confidence: analysisResult.confidence,
          category: this.mapToCategory(analysisResult),
          inferenceTime: preprocessTime + analysisTime,
          rawPredictions: [
            {
              label: analysisResult.item_name,
              confidence: analysisResult.confidence,
            },
          ],
          detectionMethod: 'Real Gemini AI Only',
          fullAnalysis: analysisResult,
        };
      } catch (geminiError) {
        // Pass Gemini errors directly to UI - no fallbacks
        console.error(
          '❌ [GEMINI-ONLY] Gemini analysis failed:',
          geminiError.message,
        );
        throw geminiError; // This will show "try again tomorrow" message
      }
    } catch (error) {
      console.error('❌ [GEMINI-ONLY] Detection failed:', error);
      throw error; // Pass error to UI for proper handling
    }
  }

  static async preprocessImage(imagePath) {
    // Optimize image for faster Gemini processing
    const resized = await ImageResizer.createResizedImage(
      imagePath,
      800, // Good quality for accurate detection
      600,
      'JPEG',
      75, // Balanced quality/size
      0,
      null,
      false,
      { mode: 'contain', onlyScaleDown: true },
    );
    return resized.path;
  }

  static mapToCategory(analysisResult) {
    // Simple category mapping based on analysis
    if (analysisResult.biodegradable) {
      return 'biodegradable';
    } else if (analysisResult.recyclability_score >= 7) {
      return 'recyclable';
    } else if (analysisResult.material_type === 'electronic') {
      return 'e-waste';
    } else {
      return 'non-recyclable';
    }
  }
}

export default TensorFlowLiteService;
