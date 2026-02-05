'use client'

/**
 * 動画からサムネイルを生成するユーティリティ
 */

export interface ThumbnailOptions {
  width?: number
  height?: number
  time?: number // 秒数
  quality?: number // 0-1
}

/**
 * Video要素から指定時間のフレームをキャプチャしてBlobを返す
 */
export function captureFrame(
  video: HTMLVideoElement,
  options: ThumbnailOptions = {}
): Promise<Blob> {
  const { width = 640, height = 360, quality = 0.8 } = options

  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      reject(new Error('Canvas context not available'))
      return
    }

    // アスペクト比を維持してフィット
    const videoRatio = video.videoWidth / video.videoHeight
    const canvasRatio = width / height

    let drawWidth = width
    let drawHeight = height
    let offsetX = 0
    let offsetY = 0

    if (videoRatio > canvasRatio) {
      drawHeight = width / videoRatio
      offsetY = (height - drawHeight) / 2
    } else {
      drawWidth = height * videoRatio
      offsetX = (width - drawWidth) / 2
    }

    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight)

    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
        } else {
          reject(new Error('Failed to create blob'))
        }
      },
      'image/jpeg',
      quality
    )
  })
}

/**
 * 動画URLから指定時間のサムネイルを生成
 */
export function generateThumbnailFromUrl(
  videoUrl: string,
  options: ThumbnailOptions = {}
): Promise<Blob> {
  const { time = 1 } = options

  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.preload = 'metadata'

    video.onloadedmetadata = () => {
      // 指定時間にシーク（動画の長さを超えない）
      const seekTime = Math.min(time, video.duration - 0.1)
      video.currentTime = seekTime
    }

    video.onseeked = async () => {
      try {
        const blob = await captureFrame(video, options)
        resolve(blob)
      } catch (error) {
        reject(error)
      } finally {
        video.src = ''
        video.remove()
      }
    }

    video.onerror = () => {
      reject(new Error('Failed to load video'))
      video.remove()
    }

    video.src = videoUrl
    video.load()
  })
}

/**
 * 動画から複数時点のサムネイルを生成
 */
export async function generateMultipleThumbnails(
  videoUrl: string,
  times: number[],
  options: ThumbnailOptions = {}
): Promise<Blob[]> {
  const blobs: Blob[] = []

  for (const time of times) {
    try {
      const blob = await generateThumbnailFromUrl(videoUrl, { ...options, time })
      blobs.push(blob)
    } catch (error) {
      console.error(`Failed to generate thumbnail at ${time}s:`, error)
    }
  }

  return blobs
}

/**
 * BlobをBase64データURLに変換
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      resolve(reader.result as string)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/**
 * サムネイルをSupabase Storageにアップロード
 */
export async function uploadThumbnail(
  supabase: any,
  blob: Blob,
  path: string
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('thumbnails')
    .upload(path, blob, {
      contentType: 'image/jpeg',
      upsert: true,
    })

  if (error) {
    console.error('Thumbnail upload error:', error)
    return null
  }

  const { data: urlData } = supabase.storage
    .from('thumbnails')
    .getPublicUrl(data.path)

  return urlData.publicUrl
}
