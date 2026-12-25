import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, gzip } from 'node:zlib'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Accanto a ogni file mette le sue copie compresse, e il server manda quelle: il telefono scarica un terzo.
 * Servono tutte e due: i browser accettano brotli solo in HTTPS (o su localhost), gzip sempre.
 */
const compressed = (): Plugin => ({
  name: 'compressed',
  apply: 'build',
  async writeBundle({ dir = 'dist' }, files) {
    const jobs = Object.values(files).flatMap((file) => {
      if (!/\.(js|css|html|glb)$/.test(file.fileName)) return []
      const data = Buffer.from(file.type === 'chunk' ? file.code : file.source)
      const path = join(dir, file.fileName)
      return [
        promisify(brotliCompress)(data).then((small) => writeFile(`${path}.br`, small)),
        promisify(gzip)(data, { level: 9 }).then((small) => writeFile(`${path}.gz`, small)),
      ]
    })
    await Promise.all(jobs)
  },
})

export default defineConfig({
  plugins: [react(), compressed()],
  server: {
    proxy: {
      // changeOrigin: false conserva l'indirizzo originale, che il server confronta con Origin.
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
    },
  },
})
