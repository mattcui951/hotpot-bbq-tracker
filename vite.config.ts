import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: { rolldownOptions: { input: ['index.html', 'try.html'] } },
  preview: { host: '0.0.0.0', port: 4631, strictPort: true },
});
