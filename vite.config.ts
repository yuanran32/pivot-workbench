import { defineConfig, type PluginOption } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue() as PluginOption],
  server: {
    proxy: {
      '/api/agent': 'http://127.0.0.1:8787',
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')

          if (normalizedId.indexOf('/node_modules/vue/') !== -1) {
            return 'vue'
          }
          if (normalizedId.indexOf('/node_modules/xlsx/') !== -1) {
            return 'xlsx'
          }
          if (normalizedId.indexOf('/node_modules/dexie/') !== -1) {
            return 'dexie'
          }
          if (
            normalizedId.indexOf('/node_modules/element-plus/') !== -1 ||
            normalizedId.indexOf('/node_modules/@element-plus/icons-vue/') !== -1
          ) {
            return 'element-plus'
          }
          if (
            normalizedId.indexOf('/node_modules/echarts/') !== -1 ||
            normalizedId.indexOf('/node_modules/zrender/') !== -1
          ) {
            return 'echarts'
          }
        },
      },
    },
  },
})
