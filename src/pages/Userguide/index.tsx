import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import Userguide from './Userguide';
import './index.css';
import contentScript from '../Content/script';
import { language } from '../../language';

document.documentElement.lang = language;

const container = document.getElementById('app-container') as HTMLElement;
const root = createRoot(container);
root.render(
  <StrictMode>
    <Userguide />
  </StrictMode>
);
requestIdleCallback(contentScript);
