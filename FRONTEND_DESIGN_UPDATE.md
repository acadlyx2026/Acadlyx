# Acadlyx frontend design update

- Consolidated all 30 frontend CSS files into `frontend/src/styles/acadlyx.css`.
- Added a final shared light-theme layer to normalize the application frame, navigation, headings, cards, forms, tables, dialogs, focus states, and responsive table behavior.
- Removed page-level CSS imports; `frontend/src/main.jsx` is the only CSS import entry point.
- Removed the now-merged standalone CSS files from `frontend/src`.
- Preserved the existing React page components, routes, API calls, authentication logic, and backend source files.

## Build verification

A production build could not be completed in this environment because the uploaded `node_modules` is missing the platform-specific Rolldown native binding (`@rolldown/binding-linux-x64-gnu`). Run `npm install` in `frontend` on your development machine, then `npm run build`.
