import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// If you rename the GitHub repo, update `base` to match: '/<repo-name>/'
// For a custom domain or <user>.github.io root repo, set base: '/'
export default defineConfig({
  plugins: [react()],
  base: '/seismophone/',
});
