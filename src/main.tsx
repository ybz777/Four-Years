import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/outfit/wght.css';
// Cyrillic and CJK coverage; browsers only fetch the subsets a page actually uses.
import '@fontsource-variable/noto-serif/wght.css';
import '@fontsource-variable/noto-sans/wght.css';
import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource-variable/noto-sans-jp/wght.css';
import { App } from './App';
import { bootDesktop } from './desktop';
import { I18nProvider } from './i18n/react';
import './styles/global.css';

bootDesktop();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
