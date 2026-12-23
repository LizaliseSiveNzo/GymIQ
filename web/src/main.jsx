/*
 * Copyright © 2026 Lizalise Nzo. All rights reserved.
 * GymIQ — proprietary and confidential. See LICENSE.
 */

import './lib/phoneReturn.js';
import './lib/offerReturn.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import DeferredAnalytics from './components/DeferredAnalytics.jsx';
import RouteLoadBoundary from './components/RouteLoadBoundary.jsx';
import {registerOfflineApp} from './lib/offlineApp.js';
import App from './App.jsx';
import AppUpdateNotice from './components/ui/AppUpdateNotice.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { LogSyncProvider } from './context/LogSyncContext.jsx';
import './styles/design-system.css';
import './styles/global.css';
import './styles/shell.css';
import './styles/tactile-field.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RouteLoadBoundary><BrowserRouter>
      <AuthProvider>
        <LogSyncProvider><App /></LogSyncProvider>
      </AuthProvider>
    </BrowserRouter></RouteLoadBoundary>
    <DeferredAnalytics /><AppUpdateNotice />
  </React.StrictMode>
);
registerOfflineApp();
