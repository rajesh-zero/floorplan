import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DesignerPage } from './pages/DesignerPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <DesignerPage />
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
