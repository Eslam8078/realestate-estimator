import React from 'react';
import { createRoot } from 'react-dom/client';
import { Admin } from './pages/Admin';
import './styles.css';

// Separate admin console, built as its own bundle (admin.html) and served at
// /admin. It shares no navigation with the public app and every action needs
// the server ADMIN_TOKEN.
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="app">
      <header className="top admin-top">
        <div className="brand"><span className="logo" aria-hidden>▲</span><h1>Estimator<small>Admin console</small></h1></div>
        <span className="badge amber">Restricted area</span>
      </header>
      <main><Admin /></main>
      <footer>Admin console for the Real Estate Price Estimator. Not linked from the public app.</footer>
    </div>
  </React.StrictMode>,
);
