import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import Popup from './Popup';
import './index.css';
import { language } from '../../language';

document.documentElement.lang = language;

const container = document.getElementById('app-container') as HTMLElement;
const root = createRoot(container);
root.render(
  <StrictMode>
    <Popup />
  </StrictMode>
);
