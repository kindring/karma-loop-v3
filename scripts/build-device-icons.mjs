#!/usr/bin/env node
/**
 * Automated LVGL Device Icon Generator (KL-D01)
 *
 * Reuses existing public/art-packs/{c2-minimal-doodle,c2-soft-pencil} WebP assets
 * to generate 48x48, 64x64, and 96x96 transparent RGBA PNG icons + device-manifest.json.
 * Keeps original WebP files and Habit.iconId keys 100% unchanged.
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const artPacksDir = join(repoRoot, 'public', 'art-packs')
const PACK_IDS = ['c2-minimal-doodle', 'c2-soft-pencil']
const TARGET_SIZES = [48, 64, 96]

const pythonScript = `
import json, sys
from pathlib import Path
from PIL import Image

tasks = json.loads(sys.stdin.read())
for task in tasks:
    src = Path(task["src"])
    im = Image.open(src).convert("RGBA")
    for out in task["outputs"]:
        out_path = Path(out["path"])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        size = int(out["size"])
        resized = im.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(out_path, format="PNG", optimize=True)
print(f"OK:{len(tasks)}")
`

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function main() {
  const tasks = []
  const packPlans = []

  for (const packId of PACK_IDS) {
    const packDir = join(artPacksDir, packId)
    const manifestPath = join(packDir, 'manifest.json')
    if (!existsSync(manifestPath)) {
      throw new Error(`Missing manifest: ${manifestPath}`)
    }
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const assets = manifest.assets ?? {}
    const iconEntries = []

    for (const [iconId, meta] of Object.entries(assets)) {
      if (
        !meta?.src ||
        meta.kind !== 'static' ||
        !/\.(webp|png|jpe?g)$/i.test(meta.src)
      ) {
        continue
      }
      const srcPath = join(packDir, meta.src)
      if (!existsSync(srcPath)) continue
      const stem = basename(meta.src).replace(/\.[^.]+$/, '')
      const outputs = TARGET_SIZES.map((size) => {
        const relPath = `device-png/${size}/${stem}.png`
        return {
          size,
          relPath,
          path: join(packDir, relPath),
        }
      })
      tasks.push({ src: srcPath, outputs })
      iconEntries.push({ iconId, outputs })
    }

    packPlans.push({
      packId,
      packDir,
      packVersion: manifest.version ?? '1.0.0',
      packName: manifest.name ?? packId,
      iconEntries,
    })
  }

  for (const plan of packPlans) {
    for (const size of TARGET_SIZES) {
      mkdirSync(join(plan.packDir, 'device-png', String(size)), {
        recursive: true,
      })
    }
  }

  const pyRes = spawnSync('python', ['-c', pythonScript], {
    input: JSON.stringify(tasks),
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
  if (pyRes.status !== 0) {
    throw new Error(`Python Pillow resize failed: ${pyRes.stderr || pyRes.stdout}`)
  }

  const summary = []
  for (const plan of packPlans) {
    const icons = {}
    let totalFiles = 0
    let totalBytes = 0
    for (const entry of plan.iconEntries) {
      const sizeMap = {}
      for (const out of entry.outputs) {
        const bytes = statSync(out.path).size
        const sha256 = sha256File(out.path)
        sizeMap[String(out.size)] = {
          path: out.relPath,
          bytes,
          sha256,
        }
        totalFiles += 1
        totalBytes += bytes
      }
      icons[entry.iconId] = {
        variants: {
          default: sizeMap,
        },
      }
    }

    const deviceManifest = {
      schemaVersion: 1,
      packId: plan.packId,
      packName: plan.packName,
      version: plan.packVersion,
      format: 'png',
      alpha: true,
      sizes: TARGET_SIZES,
      iconCount: Object.keys(icons).length,
      generatedAt: new Date().toISOString(),
      icons,
    }
    const outManifest = join(plan.packDir, 'device-manifest.json')
    writeFileSync(outManifest, `${JSON.stringify(deviceManifest, null, 2)}\n`, 'utf8')
    summary.push({
      packId: plan.packId,
      iconCount: Object.keys(icons).length,
      totalFiles,
      totalKB: Math.round(totalBytes / 1024),
    })
  }

  console.log('[DeviceIcons] Generated LVGL PNG icon packs:', JSON.stringify(summary))
}

main()
