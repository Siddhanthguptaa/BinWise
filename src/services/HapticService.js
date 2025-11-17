import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

const options = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
};

class HapticService {
  // Light impact - for subtle interactions
  static light() {
    ReactNativeHapticFeedback.trigger('impactLight', options);
  }

  // Medium impact - for standard interactions
  static medium() {
    ReactNativeHapticFeedback.trigger('impactMedium', options);
  }

  // Heavy impact - for important actions
  static heavy() {
    ReactNativeHapticFeedback.trigger('impactHeavy', options);
  }

  // Selection - for picker/slider changes
  static selection() {
    ReactNativeHapticFeedback.trigger('selection', options);
  }

  // Success notification
  static success() {
    ReactNativeHapticFeedback.trigger('notificationSuccess', options);
  }

  // Warning notification
  static warning() {
    ReactNativeHapticFeedback.trigger('notificationWarning', options);
  }

  // Error notification
  static error() {
    ReactNativeHapticFeedback.trigger('notificationError', options);
  }

  // Soft impact for non-intrusive feedback
  static soft() {
    ReactNativeHapticFeedback.trigger('soft', options);
  }

  // Rigid impact for firm feedback
  static rigid() {
    ReactNativeHapticFeedback.trigger('rigid', options);
  }
}

export default HapticService;
