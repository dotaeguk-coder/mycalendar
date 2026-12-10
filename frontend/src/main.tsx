import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { AuthProvider } from './features/auth/index.ts';
import { LANG } from './lib/lang.ts';
import './styles/tokens.css';
import './styles/global.css';

document.documentElement.lang = LANG;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
