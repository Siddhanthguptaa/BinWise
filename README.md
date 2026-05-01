# BinWise - AI-Powered Circular Economy Platform

**BinWise** is a comprehensive AI-powered circular economy platform built on React Native for Android, implementing Material Design 3 (Material You) for adaptive UI theming and component design. The core detection engine employs YOLOv8 (achieving up to 96.8% mAP on waste classification datasets) as the primary object detection model, capable of identifying 200+ waste categories in real-time. This is augmented by Google Gemini API's multimodal capabilities for contextual analysis, disposal recommendations, and personalized sustainability insights based on waste composition and local disposal guidelines.

## Features

### Core Technologies
- **Object Detection**: YOLOv8 model for real-time waste classification (200+ categories)
- **AI Analysis**: Google Gemini API for contextual analysis and disposal recommendations
- **On-Device ML**: TensorFlow Lite for on-device inference and predictive analytics
- **UI Framework**: Material Design 3 (Material You) adaptive theming
- **Blockchain Credits**: JSON-based mock blockchain with SHA-256 hashing for carbon/water credit tokenization

### Predictive Analytics
- **LSTM Neural Networks**: Temporal pattern recognition in waste generation
- **Time-Series Forecasting**: sARIMAX/XGBoost hybrid for monthly waste volumes and carbon footprint projections
- **Clustering Algorithms**: Personalized behavioral insights and adaptive recommendations

### Reward System
- Blockchain-verified carbon and water credits using lifecycle assessment (LCA) formulas
- Agent-based recommendation system for optimal credit redemption
- Peer-to-peer credit trading with cryptographic transaction integrity

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Android Studio with SDK tools
- Expo CLI
- Android device or emulator (Android 12+ recommended for Material You support)

## Installation

### 1. Clone the Repository

git clone https://github.com/yourusername/binwise.git
cd binwise


### 2. Install Dependencies

### 3. Configure API Keys
Create a `.env` file in the root directory and add your API keys:

GEMINI_API_KEY=your_gemini_api_key_here
OPENROUTER_API_KEY=your_openrouter_api_key_here



**How to obtain API keys**:
- **Gemini API**: Visit [Google AI Studio](https://makersuite.google.com/app/apikey) to generate your key
- **OpenRouter API**: Sign up at [OpenRouter](https://openrouter.ai/) and create an API key from your dashboard

### 4. Build and Run on Android

npx expo run:android

This command will:
- Generate native Android project files
- Install the app on your connected Android device or running emulator
- Start the Metro bundler for hot reloading

## Project Structure


## Key Technologies

### Machine Learning Models
- **YOLOv8**: Exported to TensorFlow Lite format for mobile deployment
- **LSTM Networks**: Time-series analysis for waste pattern prediction
- **TensorFlow Lite**: On-device inference for privacy and performance

### Data Storage
- **AsyncStorage**: Local key-value storage for user preferences
- **expo-file-system**: File operations for model caching and image processing

### UI Components
- Material Design 3 components with dynamic color schemes
- Adaptive theming based on user wallpaper (Android 12+)

## Performance Optimization

- Compressed and cached images served via CDN
- Unique keys for list elements to optimize rendering
- Functional components with React Hooks for modern, reusable code
- TFLite model quantization for faster inference on mobile devices

## Credits & Rewards System

The blockchain-verified credit system calculates:
- **Carbon Credits**: Using LCA formulas based on waste type, weight, and diversion method
- **Water Credits**: Computed from virtual water content databases for product categories

Prices in the marketplace are displayed in **INR (Rs)** with credit points shown alongside.

## Troubleshooting

### Android Build Errors
- Ensure Android SDK is properly installed and environment variables are set
- Run `./gradlew clean` in the android directory
- Check that all native dependencies are properly linked

### Model Loading Issues
- Verify TFLite model files are in the correct assets directory
- Ensure sufficient device storage for model caching

### API Connection Errors
- Confirm `.env` file contains valid API keys
- Check network connectivity and API quota limits

## Contributing

This project was developed for *SatHack 2025*. Contributions are welcome following React Native best practices:
- Use functional components with Hooks
- Keep styles separate from logic
- Define TypeScript types for props and state
- Maintain consistent import ordering

## License

MIT License

## Acknowledgments

- YOLOv8 by Ultralytics for waste detection model
- Google Gemini API for contextual AI analysis
- Material Design 3 for adaptive UI framework
- React Native and Expo teams for cross-platform development tools

---

**Built for SATHACK 2025 at Thapar University**
**Built with ❤️ for a sustainable future**
