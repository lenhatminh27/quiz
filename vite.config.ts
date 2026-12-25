import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' để bản build chạy được ở bất kỳ thư mục con nào.
export default defineConfig({ base: './', plugins: [react()] });
