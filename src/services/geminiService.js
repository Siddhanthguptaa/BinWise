// // src/services/geminiService.js

// import { GEMINI_API_KEY } from '@env';

// const GEMINI_API_ENDPOINT =
//   'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

// class GeminiService {
//   constructor() {
//     this.apiKey = GEMINI_API_KEY;
//     this.lastImageRequest = 0;
//     this.minImageInterval = 3000; // 3 seconds between image requests
//     this.retryCount = 0;
//     this.maxRetries = 2;
//   }

//   // ===== HELPER METHODS =====

//   // Exponential backoff retry logic
//   async retryWithBackoff(fn, retries = 2) {
//     for (let attempt = 0; attempt <= retries; attempt++) {
//       try {
//         return await fn();
//       } catch (error) {
//         const isRetryableError = 
//           error.message === 'SERVICE_OVERLOADED' ||
//           error.message?.includes('503') ||
//           error.message?.includes('overloaded');
        
//         if (isRetryableError && attempt < retries) {
//           const delay = 2000 * Math.pow(2, attempt); // 2s, 4s, 8s
//           console.log(`⏳ [GEMINI] Retrying in ${delay/1000}s... (attempt ${attempt + 1}/${retries})`);
//           await new Promise(resolve => setTimeout(resolve, delay));
//         } else {
//           throw error;
//         }
//       }
//     }
//   }

//   // Rate limiting to prevent overwhelming the API
//   async enforceRateLimit() {
//     const now = Date.now();
//     const timeSinceLastRequest = now - this.lastImageRequest;
    
//     if (timeSinceLastRequest < this.minImageInterval) {
//       const waitTime = this.minImageInterval - timeSinceLastRequest;
//       console.log(`⏳ [GEMINI] Rate limiting: waiting ${waitTime}ms...`);
//       await new Promise(resolve => setTimeout(resolve, waitTime));
//     }
    
//     this.lastImageRequest = Date.now();
//   }

//   // ===== MAIN ANALYSIS METHODS =====

//   // MAIN METHOD: Direct Gemini analysis with retry logic
//   async analyzeWasteImage(base64Image, mimeType = 'image/jpeg') {
//     return this.retryWithBackoff(async () => {
//       try {
//         // Enforce rate limiting
//         await this.enforceRateLimit();
        
//         console.log('🧠 [GEMINI] Starting Gemini analysis...');
//         console.log('📊 [GEMINI] Image size:', Math.round(base64Image.length / 1024), 'KB');

//         // Simplified, shorter prompt for faster processing
//         const prompt = `Analyze this waste item. Return ONLY valid JSON:
// {
//   "item_name": "item name (NO BRANDS)",
//   "biodegradable": true/false,
//   "recyclability_score": 0-10,
//   "material_type": "plastic/metal/glass/paper/organic/electronic/textile/other",
//   "confidence": 0.0-1.0,
//   "environmental_impact": "brief impact description",
//   "disposal_method": "how to dispose properly",
//   "reuse_suggestions": ["idea1", "idea2", "idea3"],
//   "recycling_tips": "recycling tips",
//   "decomposition_time": "time estimate"
// }`;

//         const requestBody = {
//           contents: [
//             {
//               parts: [
//                 { text: prompt },
//                 {
//                   inline_data: {
//                     mime_type: mimeType,
//                     data: base64Image,
//                   },
//                 },
//               ],
//             },
//           ],
//           generationConfig: {
//             temperature: 0.2,
//             topK: 20,
//             topP: 0.9,
//             maxOutputTokens: 1024,
//           },
//         };

//         const response = await fetch(
//           `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//           {
//             method: 'POST',
//             headers: { 'Content-Type': 'application/json' },
//             body: JSON.stringify(requestBody),
//           }
//         );

//         // Handle API errors
//         if (!response.ok) {
//           if (response.status === 429) {
//             console.log('❌ [GEMINI] Rate limit exceeded (429)');
//             throw new Error('RATE_LIMIT_EXCEEDED');
//           }
//           if (response.status === 403) {
//             console.log('❌ [GEMINI] API quota exceeded (403)');
//             throw new Error('QUOTA_EXCEEDED');
//           }
//           if (response.status === 503) {
//             console.log('❌ [GEMINI] Service overloaded (503)');
//             throw new Error('SERVICE_OVERLOADED');
//           }
//           console.log(`❌ [GEMINI] API error: ${response.status}`);
//           throw new Error(`API_ERROR_${response.status}`);
//         }

//         const data = await response.json();
//         const analysisText = data.candidates?.[0]?.content?.parts?.[0]?.text;

//         if (!analysisText) {
//           throw new Error('NO_RESPONSE_TEXT');
//         }

//         console.log('📝 [GEMINI] Raw response received');

//         // Parse JSON response
//         let result = {};
//         try {
//           const jsonMatch = analysisText.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g);
//           if (jsonMatch && jsonMatch.length > 0) {
//             const largestJson = jsonMatch.reduce((a, b) =>
//               a.length > b.length ? a : b
//             );
//             const cleanJson = largestJson
//               .replace(/,(\s*[}\]])/g, '$1')
//               .replace(/'/g, '"')
//               .replace(/([{,]\s*)(\w+):/g, '$1"$2":')
//               .replace(/:\s*([a-zA-Z][a-zA-Z0-9_]*)\s*([,}])/g, ':"$1"$2');
//             result = JSON.parse(cleanJson);
//             console.log('✅ [GEMINI] JSON parsed successfully');
//           } else {
//             throw new Error('NO_VALID_JSON');
//           }
//         } catch (parseError) {
//           console.log('⚠️ [GEMINI] JSON parsing failed, using regex extraction...');
//           result = this.extractWithRegex(analysisText);
//         }

//         console.log('✅ [GEMINI] Analysis complete');
//         result.full_analysis = analysisText;
//         return result;

//       } catch (error) {
//         console.error('❌ [GEMINI] Analysis failed:', error);
        
//         if (error.message === 'RATE_LIMIT_EXCEEDED' || error.message === 'QUOTA_EXCEEDED') {
//           throw new Error(
//             'Your daily API limit has been reached. Please try again tomorrow.'
//           );
//         }
        
//         if (error.message === 'SERVICE_OVERLOADED') {
//           throw new Error(
//             'AI service is temporarily busy. Please wait a moment and try again.'
//           );
//         }
        
//         throw new Error(
//           'Unable to analyze image. Please check your connection and try again.'
//         );
//       }
//     }, this.maxRetries);
//   }

//   // Fast analysis - uses main method with retry
//   async analyzeWasteImageFast(base64Image, mimeType = 'image/jpeg') {
//     console.log('🔄 [GEMINI] Using Gemini analysis...');
//     return this.analyzeWasteImage(base64Image, mimeType);
//   }

//   // TensorFlow + Gemini analysis - with retry
//   async analyzeDetectedWaste(detectionResult, base64Image = null) {
//     return this.retryWithBackoff(async () => {
//       console.log('🧠 [GEMINI] Analyzing detected item:', detectionResult.item);
      
//       try {
//         await this.enforceRateLimit();
        
//         const prompt = `A vision model detected "${detectionResult.item}" with ${Math.round(
//           detectionResult.confidence * 100
//         )}% confidence. Provide waste analysis in JSON format with these fields: item_name, biodegradable, recyclability_score, material_type, environmental_impact, disposal_method, reuse_suggestions, recycling_tips, decomposition_time. Return ONLY valid JSON.`;

//         const requestBody = {
//           contents: [
//             {
//               parts: base64Image
//                 ? [
//                     { text: prompt },
//                     {
//                       inline_data: {
//                         mime_type: 'image/jpeg',
//                         data: base64Image,
//                       },
//                     },
//                   ]
//                 : [{ text: prompt }],
//             },
//           ],
//           generationConfig: {
//             temperature: 0.2,
//             topK: 20,
//             topP: 0.9,
//             maxOutputTokens: 1024,
//           },
//         };

//         const response = await fetch(
//           `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//           {
//             method: 'POST',
//             headers: { 'Content-Type': 'application/json' },
//             body: JSON.stringify(requestBody),
//           }
//         );

//         if (!response.ok) {
//           if (response.status === 429 || response.status === 403) {
//             throw new Error('Your daily API limit has been reached.');
//           }
//           if (response.status === 503) {
//             throw new Error('SERVICE_OVERLOADED');
//           }
//           throw new Error(`Gemini API error: ${response.status}`);
//         }

//         const data = await response.json();
//         const analysisText = data.candidates?.[0]?.content?.parts?.[0]?.text;

//         if (!analysisText) {
//           throw new Error('No response from Gemini API');
//         }

//         let analysisResult = {};
//         try {
//           const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
//           if (jsonMatch) {
//             const jsonString = jsonMatch[0]
//               .replace(/,(\s*[}\]])/g, '$1')
//               .replace(/'/g, '"')
//               .replace(/([{,]\s*)(\w+):/g, '$1"$2":')
//               .trim();
//             analysisResult = JSON.parse(jsonString);
//           } else {
//             throw new Error('No JSON found in response');
//           }
//         } catch (parseError) {
//           console.warn('JSON parse failed, using regex extraction');
//           analysisResult = this.extractWithRegex(analysisText);
//         }

//         analysisResult.confidence = detectionResult.confidence;
//         analysisResult.full_analysis = `Vision Detection: ${detectionResult.item} (${Math.round(
//           detectionResult.confidence * 100
//         )}% confidence)\n\nGemini Analysis:\n${analysisText}`;
//         analysisResult.detection_method = 'Vision + Gemini AI';
//         return analysisResult;

//       } catch (error) {
//         console.error('❌ [GEMINI] TensorFlow+Gemini analysis failed:', error);
//         throw error;
//       }
//     }, 1); // Only 1 retry for this method
//   }

//   // ===== CHATBOT METHODS =====

//   async chat(message, conversationHistory = []) {
//     try {
//       console.log('💬 [GEMINI] Processing chat message...');

//       const contents = conversationHistory.map((msg) => ({
//         role: msg.isUser ? 'user' : 'model',
//         parts: [{ text: msg.text }],
//       }));

//       contents.push({
//         role: 'user',
//         parts: [{ text: message }],
//       });

//       const requestBody = {
//         contents,
//         generationConfig: {
//           temperature: 0.7,
//           topK: 40,
//           topP: 0.95,
//           maxOutputTokens: 512,
//         },
//       };

//       const response = await fetch(
//         `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//         {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       if (!response.ok) {
//         throw new Error(`Chat API error: ${response.status}`);
//       }

//       const data = await response.json();
//       const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;

//       if (!reply) {
//         throw new Error('No response from chat');
//       }

//       console.log('✅ [GEMINI] Chat response received');
//       return reply;
//     } catch (error) {
//       console.error('❌ [GEMINI] Chat failed:', error);
//       throw new Error('Sorry, I encountered an error. Please try again.');
//     }
//   }

//   async generatePersonalizedTips(prompt) {
//     try {
//       const requestBody = {
//         contents: [{ parts: [{ text: prompt }] }],
//         generationConfig: {
//           temperature: 0.7,
//           maxOutputTokens: 256,
//         },
//       };

//       const response = await fetch(
//         `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//         {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       if (!response.ok) {
//         throw new Error('Tips generation failed');
//       }

//       const data = await response.json();
//       const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

//       const jsonMatch = text.match(/\[[\s\S]*\]/);
//       if (jsonMatch) {
//         return JSON.parse(jsonMatch[0]);
//       }

//       return text.split('\n').filter(line => line.trim()).slice(0, 3);
//     } catch (error) {
//       console.error('❌ [GEMINI] Tips generation failed:', error);
//       return [];
//     }
//   }

//   // ===== REGEX EXTRACTION HELPERS =====

//   extractField(text, fieldName, defaultValue = '') {
//     const regex = new RegExp(`"${fieldName}"\\s*:\\s*"([^"]*)"`, 'i');
//     const match = text.match(regex);
//     return match ? match[1] : defaultValue;
//   }

//   extractBoolean(text, fieldName, defaultValue = false) {
//     const regex = new RegExp(`"${fieldName}"\\s*:\\s*(true|false)`, 'i');
//     const match = text.match(regex);
//     return match ? match[1] === 'true' : defaultValue;
//   }

//   extractNumber(text, fieldName, defaultValue = 0) {
//     const regex = new RegExp(`"${fieldName}"\\s*:\\s*(\\d+\\.?\\d*)`, 'i');
//     const match = text.match(regex);
//     return match ? parseFloat(match[1]) : defaultValue;
//   }

//   extractArray(text, fieldName) {
//     const regex = new RegExp(`"${fieldName}"\\s*:\\s*\\[(.*?)\\]`, 'is');
//     const match = text.match(regex);
//     if (!match) return ['No suggestions available'];
//     const items = match[1]
//       .split(',')
//       .map(item => item.replace(/["\s]/g, ''))
//       .filter(item => item.length > 0);
//     return items.length > 0 ? items : ['No suggestions available'];
//   }

//   extractWithRegex(text) {
//     return {
//       item_name: this.extractField(text, 'item_name', 'Unknown Item'),
//       biodegradable: this.extractBoolean(text, 'biodegradable'),
//       recyclability_score: this.extractNumber(text, 'recyclability_score', 5),
//       material_type: this.extractField(text, 'material_type', 'other'),
//       confidence: this.extractNumber(text, 'confidence', 0.8),
//       environmental_impact: this.extractField(
//         text,
//         'environmental_impact',
//         'Impact varies depending on disposal method'
//       ),
//       disposal_method: this.extractField(
//         text,
//         'disposal_method',
//         'Check local waste management guidelines'
//       ),
//       reuse_suggestions: this.extractArray(text, 'reuse_suggestions'),
//       recycling_tips: this.extractField(
//         text,
//         'recycling_tips',
//         'Follow local recycling guidelines'
//       ),
//       decomposition_time: this.extractField(text, 'decomposition_time', 'Unknown'),
//     };
//   }

//   // ===== EDUCATIONAL CONTENT =====

//   async getEducationalContent(topic) {
//     try {
//       const prompt = `Provide educational content about ${topic} related to waste management, recycling, and environmental impact. Keep it concise and informative (max 200 words).`;

//       const requestBody = {
//         contents: [{ parts: [{ text: prompt }] }],
//         generationConfig: {
//           temperature: 0.7,
//           maxOutputTokens: 300,
//         },
//       };

//       const response = await fetch(
//         `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//         {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       if (!response.ok) {
//         throw new Error('Educational content request failed');
//       }

//       const data = await response.json();
//       return data.candidates?.[0]?.content?.parts?.[0]?.text || 'Content unavailable';
//     } catch (error) {
//       console.error('❌ [GEMINI] Educational content failed:', error);
//       return 'Unable to load educational content at this time.';
//     }
//   }

//   // ===== API CONNECTION TEST =====

//   async testApiConnection() {
//     try {
//       console.log('🔍 [GEMINI] Testing API connection...');

//       const requestBody = {
//         contents: [{ parts: [{ text: 'Hello, test connection' }] }],
//         generationConfig: {
//           maxOutputTokens: 50,
//         },
//       };

//       const response = await fetch(
//         `${GEMINI_API_ENDPOINT}?key=${this.apiKey}`,
//         {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       if (response.ok) {
//         console.log('✅ [GEMINI] API connection successful');
//         return { success: true, message: 'API connection successful' };
//       } else {
//         console.log('❌ [GEMINI] API connection failed:', response.status);
//         return {
//           success: false,
//           message: `API error: ${response.status}`,
//         };
//       }
//     } catch (error) {
//       console.error('❌ [GEMINI] Connection test failed:', error);
//       return {
//         success: false,
//         message: error.message,
//       };
//     }
//   }
// }

// export default new GeminiService();




// src/services/geminiService.js

import { OPENROUTER_API_KEY } from '@env'; // Add to .env

const OPENROUTER_API_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

class GeminiService {
  constructor() {
    this.apiKey = OPENROUTER_API_KEY;
   
    this.lastImageRequest = 0;
    this.minImageInterval = 3000;
    this.maxRetries = 3;
  }

  async retryWithBackoff(fn, retries = 3) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        const isRetryableError = 
          error.message?.includes('503') ||
          error.message?.includes('overloaded') ||
          error.message?.includes('unavailable');
        
        if (isRetryableError && attempt < retries) {
          const delay = 3000 * Math.pow(2, attempt);
          console.log(`⏳ [OPENROUTER] Retrying in ${delay/1000}s... (${attempt + 1}/${retries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw error;
        }
      }
    }
  }

  async enforceRateLimit() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastImageRequest;
    
    if (timeSinceLastRequest < this.minImageInterval) {
      const waitTime = this.minImageInterval - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastImageRequest = Date.now();
  }

  async analyzeWasteImage(base64Image, mimeType = 'image/jpeg') {
    return this.retryWithBackoff(async () => {
      try {
        await this.enforceRateLimit();
        
        console.log('🧠 [OPENROUTER] Starting analysis...');
        console.log('📊 [OPENROUTER] Image size:', Math.round(base64Image.length / 1024), 'KB');

        const prompt = `Analyze this waste item. Return ONLY valid JSON:
{
  "item_name": "item (no brands)",
  "biodegradable": true/false,
  "recyclability_score": 0-10,
  "material_type": "plastic/metal/glass/paper/organic/electronic/textile",
  "confidence": 0-1,
  "environmental_impact": "brief impact",
  "disposal_method": "how to dispose",
  "reuse_suggestions": ["idea1","idea2","idea3"],
  "recycling_tips": "tips",
  "decomposition_time": "time"
}`;

        const requestBody = {
          model: "google/gemini-2.5-flash", // OpenRouter model identifier
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${mimeType};base64,${base64Image}`
                  }
                }
              ]
            }
          ],
          temperature: 0.2,
          max_tokens: 1024
        };

        const response = await fetch(OPENROUTER_API_ENDPOINT, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://binwise.app', // Optional: your app URL
            'X-Title': 'BinWise' // Optional: your app name
          },
          body: JSON.stringify(requestBody),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('❌ [OPENROUTER] Error response:', errorText);
          
          if (response.status === 503) {
            throw new Error('SERVICE_OVERLOADED');
          }
          throw new Error(`API_ERROR_${response.status}`);
        }

        const data = await response.json();
        const analysisText = data.choices?.[0]?.message?.content;

        if (!analysisText) {
          throw new Error('NO_RESPONSE_TEXT');
        }

        console.log('📝 [OPENROUTER] Response received');

        // Parse JSON
        let result = {};
        try {
          const jsonMatch = analysisText.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g);
          if (jsonMatch && jsonMatch.length > 0) {
            const largestJson = jsonMatch.reduce((a, b) => a.length > b.length ? a : b);
            result = JSON.parse(largestJson);
            console.log('✅ [OPENROUTER] Analysis complete');
          } else {
            throw new Error('NO_VALID_JSON');
          }
        } catch (parseError) {
          console.log('⚠️ [OPENROUTER] Using regex extraction...');
          result = this.extractWithRegex(analysisText);
        }

        result.full_analysis = analysisText;
        return result;

      } catch (error) {
        console.error('❌ [OPENROUTER] Analysis failed:', error);
        
        if (error.message === 'SERVICE_OVERLOADED') {
          throw new Error('AI service is temporarily busy. Please try again.');
        }
        
        throw new Error('Unable to analyze image. Please try again.');
      }
    }, this.maxRetries);
  }

  async analyzeWasteImageFast(base64Image, mimeType = 'image/jpeg') {
    return this.analyzeWasteImage(base64Image, mimeType);
  }

  async chat(message, conversationHistory = []) {
    try {
      console.log('💬 [OPENROUTER] Chat request...');

      const messages = conversationHistory.map(msg => ({
        role: msg.isUser ? 'user' : 'assistant',
        content: msg.text
      }));

      messages.push({ role: 'user', content: message });

      const requestBody = {
        model: "google/gemini-2.5-flash",
        messages: messages,
        temperature: 0.7,
        max_tokens: 512
      };

      const response = await fetch(OPENROUTER_API_ENDPOINT, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`Chat error: ${response.status}`);
      }

      const data = await response.json();
      const reply = data.choices?.[0]?.message?.content;

      if (!reply) {
        throw new Error('No response');
      }

      console.log('✅ [OPENROUTER] Chat complete');
      return reply;
    } catch (error) {
      console.error('❌ [OPENROUTER] Chat failed:', error);
      throw new Error('Sorry, I encountered an error.');
    }
  }

  async generatePersonalizedTips(prompt) {
    try {
      const requestBody = {
        model: "google/gemini-2.5-flash",
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 256
      };

      const response = await fetch(OPENROUTER_API_ENDPOINT, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error('Tips generation failed');
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;

      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      return text.split('\n').filter(line => line.trim()).slice(0, 3);
    } catch (error) {
      console.error('❌ [OPENROUTER] Tips failed:', error);
      return [];
    }
  }

  // Keep all your helper methods (extractWithRegex, etc.)
  extractWithRegex(text) {
    return {
      item_name: this.extractField(text, 'item_name', 'Unknown Item'),
      biodegradable: this.extractBoolean(text, 'biodegradable'),
      recyclability_score: this.extractNumber(text, 'recyclability_score', 5),
      material_type: this.extractField(text, 'material_type', 'other'),
      confidence: this.extractNumber(text, 'confidence', 0.8),
      environmental_impact: this.extractField(text, 'environmental_impact', 'Impact varies'),
      disposal_method: this.extractField(text, 'disposal_method', 'Check guidelines'),
      reuse_suggestions: this.extractArray(text, 'reuse_suggestions'),
      recycling_tips: this.extractField(text, 'recycling_tips', 'Check guidelines'),
      decomposition_time: this.extractField(text, 'decomposition_time', 'Unknown'),
    };
  }

  extractField(text, fieldName, defaultValue = '') {
    const regex = new RegExp(`"${fieldName}"\\s*:\\s*"([^"]*)"`, 'i');
    const match = text.match(regex);
    return match ? match[1] : defaultValue;
  }

  extractBoolean(text, fieldName, defaultValue = false) {
    const regex = new RegExp(`"${fieldName}"\\s*:\\s*(true|false)`, 'i');
    const match = text.match(regex);
    return match ? match[1] === 'true' : defaultValue;
  }

  extractNumber(text, fieldName, defaultValue = 0) {
    const regex = new RegExp(`"${fieldName}"\\s*:\\s*(\\d+\\.?\\d*)`, 'i');
    const match = text.match(regex);
    return match ? parseFloat(match[1]) : defaultValue;
  }

  extractArray(text, fieldName) {
    const regex = new RegExp(`"${fieldName}"\\s*:\\s*\\[(.*?)\\]`, 'is');
    const match = text.match(regex);
    if (!match) return ['No suggestions'];
    const items = match[1].split(',').map(item => item.replace(/["\s]/g, '')).filter(item => item.length > 0);
    return items.length > 0 ? items : ['No suggestions'];
  }
}

export default new GeminiService();
