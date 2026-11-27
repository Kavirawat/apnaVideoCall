import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('@mui') || id.includes('@emotion') || id.includes('styled-components')) return 'mui';
          if (id.includes('react-router') || id.includes('react-dom') || /node_modules[\\/]react[\\/]/.test(id)) return 'react-vendor';
          if (id.includes('socket.io-client') || id.includes('engine.io-client') || id.includes('axios')) return 'network';
        },
      },
    },
  },
})
