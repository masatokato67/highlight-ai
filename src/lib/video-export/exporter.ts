'use client'

import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

let ffmpeg: FFmpeg | null = null

export interface ExportProgress {
  stage: 'loading' | 'downloading' | 'processing' | 'complete'
  progress: number
  message: string
}

export interface ClipInfo {
  startTime: number
  endTime: number
  effect?: 'none' | 'zoom' | 'spotlight'
  bbox?: {
    x: number
    y: number
    width: number
    height: number
  }
}

export interface ExportOptions {
  addBgm?: boolean
  bgmUrl?: string
  bgmVolume?: number // 0-1
  outputQuality?: 'low' | 'medium' | 'high'
  fadeTransition?: boolean
}

async function loadFFmpeg(onProgress: (progress: ExportProgress) => void): Promise<FFmpeg> {
  if (ffmpeg && ffmpeg.loaded) {
    return ffmpeg
  }

  ffmpeg = new FFmpeg()

  ffmpeg.on('progress', ({ progress }) => {
    onProgress({
      stage: 'processing',
      progress: Math.round(progress * 100),
      message: `動画を処理中... ${Math.round(progress * 100)}%`,
    })
  })

  onProgress({
    stage: 'loading',
    progress: 0,
    message: 'FFmpegを読み込み中...',
  })

  // Load FFmpeg core from CDN (umd version for better compatibility)
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd'
  try {
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    })
  } catch (loadError) {
    console.error('FFmpeg load error:', loadError)
    throw new Error('FFmpegの読み込みに失敗しました: ' + (loadError as Error).message)
  }

  onProgress({
    stage: 'loading',
    progress: 100,
    message: 'FFmpeg読み込み完了',
  })

  return ffmpeg
}

/**
 * ズームエフェクトのフィルターを生成
 * 中央に向かって徐々にズームイン
 */
function getZoomFilter(duration: number): string {
  // 最大1.3倍までズーム、途中でズームアウト
  const zoomSpeed = 0.001
  return `zoompan=z='min(zoom+${zoomSpeed},1.3)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(duration * 25)}:s=1280x720`
}

/**
 * スポットライトエフェクト（ビネット + 明るさ調整）
 */
function getSpotlightFilter(): string {
  // 周囲を暗くして中央を明るく
  return 'vignette=PI/4:max:max,eq=brightness=0.06:saturation=1.2'
}

/**
 * クリップ用のフィルターコマンドを生成
 */
function getFilterCommand(clip: ClipInfo, videoWidth: number, videoHeight: number): string[] {
  const filters: string[] = []

  if (clip.effect === 'zoom') {
    filters.push(getZoomFilter(clip.endTime - clip.startTime))
  } else if (clip.effect === 'spotlight') {
    filters.push(getSpotlightFilter())
  }

  if (filters.length > 0) {
    return ['-vf', filters.join(',')]
  }
  return []
}

export async function exportHighlightVideo(
  videoUrl: string,
  clips: ClipInfo[],
  title: string,
  onProgress: (progress: ExportProgress) => void,
  options: ExportOptions = {}
): Promise<Blob> {
  const ff = await loadFFmpeg(onProgress)

  onProgress({
    stage: 'downloading',
    progress: 0,
    message: '動画をダウンロード中...',
  })

  // Download the source video
  let videoData
  try {
    videoData = await fetchFile(videoUrl)
  } catch (fetchError) {
    console.error('Video fetch error:', fetchError)
    throw new Error('動画のダウンロードに失敗しました。CORSエラーの可能性があります。')
  }
  await ff.writeFile('input.mp4', videoData)

  // Download BGM if specified
  if (options.addBgm && options.bgmUrl) {
    try {
      const bgmData = await fetchFile(options.bgmUrl)
      await ff.writeFile('bgm.mp3', bgmData)
    } catch (bgmError) {
      console.warn('BGM download failed, continuing without BGM:', bgmError)
      options.addBgm = false
    }
  }

  onProgress({
    stage: 'downloading',
    progress: 100,
    message: '動画ダウンロード完了',
  })

  // 品質設定
  const qualitySettings = {
    low: { crf: '28', preset: 'ultrafast' },
    medium: { crf: '23', preset: 'medium' },
    high: { crf: '18', preset: 'slow' },
  }
  const quality = qualitySettings[options.outputQuality || 'medium']

  // Process each clip
  const clipFiles: string[] = []
  const hasEffects = clips.some(c => c.effect && c.effect !== 'none')

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i]
    const outputName = `clip_${i}.mp4`
    const duration = clip.endTime - clip.startTime

    onProgress({
      stage: 'processing',
      progress: Math.round((i / clips.length) * 50),
      message: `クリップ ${i + 1}/${clips.length} を処理中...`,
    })

    // ベースコマンド
    const command = [
      '-i', 'input.mp4',
      '-ss', clip.startTime.toString(),
      '-t', duration.toString(),
    ]

    // エフェクトがある場合はフィルターを適用（再エンコードが必要）
    if (clip.effect && clip.effect !== 'none') {
      const filterArgs = getFilterCommand(clip, 1280, 720)
      if (filterArgs.length > 0) {
        command.push(...filterArgs)
      }
      // 再エンコード設定
      command.push(
        '-c:v', 'libx264',
        '-crf', quality.crf,
        '-preset', quality.preset,
        '-c:a', 'aac',
        '-b:a', '128k'
      )
    } else {
      // エフェクトなしの場合はストリームコピー（高速）
      command.push('-c', 'copy')
    }

    command.push(outputName)

    await ff.exec(command)
    clipFiles.push(outputName)
  }

  onProgress({
    stage: 'processing',
    progress: 60,
    message: 'クリップを結合中...',
  })

  // Create concat file
  const concatContent = clipFiles.map(f => `file '${f}'`).join('\n')
  await ff.writeFile('concat.txt', concatContent)

  // 結合コマンド
  const concatCommand = [
    '-f', 'concat',
    '-safe', '0',
    '-i', 'concat.txt',
  ]

  // エフェクトがあった場合は再エンコードが必要
  if (hasEffects) {
    concatCommand.push(
      '-c:v', 'libx264',
      '-crf', quality.crf,
      '-preset', quality.preset,
      '-c:a', 'aac',
      '-b:a', '128k'
    )
  } else {
    concatCommand.push('-c', 'copy')
  }

  concatCommand.push('merged.mp4')
  await ff.exec(concatCommand)

  onProgress({
    stage: 'processing',
    progress: 80,
    message: options.addBgm ? 'BGMを追加中...' : 'ファイルを準備中...',
  })

  // BGMを追加
  let finalOutputFile = 'merged.mp4'
  if (options.addBgm) {
    const bgmVolume = options.bgmVolume ?? 0.3
    const originalVolume = 1.0 - bgmVolume * 0.5 // オリジナル音声を少し下げる

    await ff.exec([
      '-i', 'merged.mp4',
      '-i', 'bgm.mp3',
      '-filter_complex',
      `[0:a]volume=${originalVolume}[a0];[1:a]volume=${bgmVolume}[a1];[a0][a1]amix=inputs=2:duration=first[aout]`,
      '-map', '0:v',
      '-map', '[aout]',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      'output.mp4',
    ])
    finalOutputFile = 'output.mp4'
  } else {
    // BGMなしの場合はリネーム
    await ff.exec(['-i', 'merged.mp4', '-c', 'copy', 'output.mp4'])
    finalOutputFile = 'output.mp4'
  }

  onProgress({
    stage: 'processing',
    progress: 95,
    message: 'ファイルを準備中...',
  })

  // Read the output file
  const outputData = await ff.readFile(finalOutputFile)

  // Clean up
  await ff.deleteFile('input.mp4')
  await ff.deleteFile('concat.txt')
  await ff.deleteFile('merged.mp4')
  for (const file of clipFiles) {
    try {
      await ff.deleteFile(file)
    } catch {}
  }
  try {
    await ff.deleteFile('output.mp4')
  } catch {}
  if (options.addBgm) {
    try {
      await ff.deleteFile('bgm.mp3')
    } catch {}
  }

  onProgress({
    stage: 'complete',
    progress: 100,
    message: '書き出し完了!',
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Blob([outputData as any], { type: 'video/mp4' })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
