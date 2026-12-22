import {createRoot} from 'react-dom/client';
import {installDemoShim} from './lib/demoShim';
import App from './App.tsx';
import './index.css';

installDemoShim();
createRoot(document.getElementById('root')!).render(<App />);
