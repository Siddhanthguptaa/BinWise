import React, { useState, useEffect } from 'react';
import { Image, View, Text, Platform } from 'react-native';
import RNFS from 'react-native-fs';
import Icon from 'react-native-vector-icons/MaterialIcons';

const SafeImage = ({
  source,
  style,
  fallbackIcon = 'image',
  showFallback = true,
}) => {
  const [imageUri, setImageUri] = useState(null);
  const [imageExists, setImageExists] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAndLoadImage = async () => {
      if (!source || !source.uri) {
        setImageExists(false);
        setLoading(false);
        return;
      }

      try {
        let path = source.uri;

        // Skip cache paths entirely - they're unreliable
        if (path.includes('/cache/')) {
          setImageExists(false);
          setLoading(false);
          return;
        }

        // Handle local file paths
        if (path.startsWith('/')) {
          const exists = await RNFS.exists(path);

          if (exists) {
            // Format URI properly for Android
            if (Platform.OS === 'android' && !path.startsWith('file://')) {
              path = `file://${path}`;
            }
            setImageUri(path);
            setImageExists(true);
          } else {
            console.warn('Image file not found:', path);
            setImageExists(false);
          }
        } else {
          // Handle remote URLs
          setImageUri(path);
          setImageExists(true);
        }
      } catch (error) {
        console.error('Error checking image:', error);
        setImageExists(false);
      } finally {
        setLoading(false);
      }
    };

    checkAndLoadImage();
  }, [source]);

  const handleImageError = () => {
    setImageExists(false);
  };

  if (loading) {
    return (
      <View
        style={[
          style,
          {
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: '#f0f0f0',
          },
        ]}
      >
        <Icon name={fallbackIcon} size={24} color="#ccc" />
      </View>
    );
  }

  if (!imageExists || !imageUri) {
    return showFallback ? (
      <View
        style={[
          style,
          {
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: '#f0f0f0',
          },
        ]}
      >
        <Icon name={fallbackIcon} size={24} color="#ccc" />
        <Text style={{ fontSize: 10, color: '#999', marginTop: 4 }}>
          No Image
        </Text>
      </View>
    ) : null;
  }

  return (
    <Image
      source={{ uri: imageUri }}
      style={style}
      onError={handleImageError}
      resizeMode="cover"
    />
  );
};

export default SafeImage;
