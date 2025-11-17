import React, { createContext, useContext, useState } from 'react';

// Create the context
export const DetectionContext = createContext();

// Create the provider component
export const DetectionProvider = ({ children }) => {
  const [detection, setDetection] = useState(null);

  return (
    <DetectionContext.Provider value={{ detection, setDetection }}>
      {children}
    </DetectionContext.Provider>
  );
};

// Create a custom hook for convenience
export const useDetection = () => {
  const context = useContext(DetectionContext);
  if (!context) {
    throw new Error('useDetection must be used within a DetectionProvider');
  }
  return context;
};
