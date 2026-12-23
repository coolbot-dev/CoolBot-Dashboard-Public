import adapter from "@sveltejs/adapter-vercel"
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte"
import fs from "node:fs"
import path from "node:path"

const vercel = adapter()
if (process.platform === "win32") {
  // Vercel aliases function directories. Junctions work without Windows Developer Mode.
  const adapt = vercel.adapt.bind(vercel)
  vercel.adapt = async (builder) => {
    const root = path.resolve(".vercel/output/functions") + path.sep
    const symlink = fs.symlinkSync
    fs.symlinkSync = (target, link, type) => {
      const dest = path.resolve(link)
      const source = path.resolve(path.dirname(dest), target)
      if (dest.startsWith(root) && source.startsWith(root) && fs.statSync(source).isDirectory()) {
        return symlink(source, dest, "junction")
      }
      return symlink(target, link, type)
    }
    try {
      return await adapt(builder)
    } finally {
      fs.symlinkSync = symlink
    }
  }
}

/** @type {import('@sveltejs/kit').Config} */
const config = {
  // Consult https://kit.svelte.dev/docs/integrations#preprocessors
  // for more information about preprocessors
  preprocess: vitePreprocess(),

  kit: {
    adapter: vercel,
  },
}

export default config
