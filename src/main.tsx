import { createRoot } from 'react-dom/client';
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/dela-gothic-one/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-800.css';
import '@fontsource/be-vietnam-pro/vietnamese-800.css';
import './styles.css';
import './sakuga';
import { App } from './App';
import { ErrorBoundary } from './lib/ErrorBoundary';
import { initStore } from './lib/store';

initStore();
createRoot(document.getElementById('root')!).render(<ErrorBoundary><App /></ErrorBoundary>);
