import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AttachmentSessionProvider } from './lib/attachments';
import './styles.css';
import './pages/home-chat.css';
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AttachmentSessionProvider>
      <App />
    </AttachmentSessionProvider>
  </StrictMode>,
);
