// Test-only shim: the default vitest config transforms JSX with the classic
// runtime (no @vitejs/plugin-react), so app modules that don't import React
// (e.g. Study.jsx) reference a bare `React` global. Importing this module before
// such a module installs that global. Production builds use Vite's automatic
// JSX runtime, so this is never bundled into the app.
import React from 'react';
globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
export default React;
