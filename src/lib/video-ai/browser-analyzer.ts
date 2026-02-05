'use client'

import * as cocoSsd from '@tensorflow-models/coco-ssd'
import '@tensorflow/tfjs'

export interface DetectedPerson {
  id: string
  label: string
  appearances: Appearance[]
  totalDuration: number
  thumbnailTime: number
}

export interface Appearance {
  startTime: number
  endTime: number
  bbox: {
    x: number
    y: number
    width: number
    height: number
  }
}

export interface AnalysisProgress {
  stage: 'loading' | 'analyzing' | 'tracking' | 'complete'
  progress: number
  message: string
}

let model: cocoSsd.ObjectDetection | null = null

async function loadModel(): Promise<cocoSsd.ObjectDetection> {
  if (!model) {
    model = await cocoSsd.load({
      base: 'lite_mobilenet_v2' // 軽量モデルを使用
    })
  }
  return model
}

export async function analyzeVideo(
  videoElement: HTMLVideoElement,
  onProgress: (progress: AnalysisProgress) => void
): Promise<DetectedPerson[]> {
  // モデルをロード
  onProgress({ stage: 'loading', progress: 0, message: 'AIモデルを読み込み中...' })
  const detector = await loadModel()
  onProgress({ stage: 'loading', progress: 100, message: 'AIモデル読み込み完了' })

  const duration = videoElement.duration
  const fps = 2 // 1秒あたり2フレームを解析（軽量化のため）
  const totalFrames = Math.floor(duration * fps)

  // 人物トラッキング用のマップ
  const personTracks: Map<string, {
    appearances: Appearance[]
    lastSeen: number
    lastBbox: { x: number; y: number; width: number; height: number }
  }> = new Map()

  let personIdCounter = 1
  const TRACKING_THRESHOLD = 0.3 // 同一人物と判定するIoU閾値
  const MAX_MISSING_FRAMES = 3 // この数以上フレームが空くと別人物扱い

  // フレームごとに解析
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    const currentTime = frameIdx / fps
    videoElement.currentTime = currentTime

    // シーク完了を待つ
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        videoElement.removeEventListener('seeked', onSeeked)
        resolve()
      }
      videoElement.addEventListener('seeked', onSeeked)
    })

    // 少し待機（レンダリング完了のため）
    await new Promise(resolve => setTimeout(resolve, 50))

    // 人物検出
    const predictions = await detector.detect(videoElement)
    const persons = predictions.filter(p => p.class === 'person' && p.score > 0.5)

    const frameTime = currentTime
    const usedTracks = new Set<string>()

    // 検出された各人物を既存のトラックとマッチング
    for (const person of persons) {
      const [x, y, width, height] = person.bbox
      const bbox = { x: x / videoElement.videoWidth, y: y / videoElement.videoHeight,
                     width: width / videoElement.videoWidth, height: height / videoElement.videoHeight }

      let bestMatchId: string | null = null
      let bestIoU = 0

      // 既存のトラックとIoUを計算
      for (const [trackId, track] of personTracks) {
        if (usedTracks.has(trackId)) continue
        if (frameIdx - track.lastSeen > MAX_MISSING_FRAMES * fps) continue

        const iou = calculateIoU(bbox, track.lastBbox)
        if (iou > TRACKING_THRESHOLD && iou > bestIoU) {
          bestIoU = iou
          bestMatchId = trackId
        }
      }

      if (bestMatchId) {
        // 既存トラックを更新
        const track = personTracks.get(bestMatchId)!
        const lastAppearance = track.appearances[track.appearances.length - 1]

        if (frameTime - lastAppearance.endTime < 1.0) {
          // 連続している場合は終了時間を延長
          lastAppearance.endTime = frameTime
          lastAppearance.bbox = bbox
        } else {
          // 新しい出現として追加
          track.appearances.push({
            startTime: frameTime,
            endTime: frameTime + 0.5,
            bbox
          })
        }
        track.lastSeen = frameIdx
        track.lastBbox = bbox
        usedTracks.add(bestMatchId)
      } else {
        // 新しいトラックを作成
        const newId = `person-${personIdCounter++}`
        personTracks.set(newId, {
          appearances: [{
            startTime: frameTime,
            endTime: frameTime + 0.5,
            bbox
          }],
          lastSeen: frameIdx,
          lastBbox: bbox
        })
        usedTracks.add(newId)
      }
    }

    // 進捗更新
    const progress = Math.round((frameIdx / totalFrames) * 100)
    onProgress({
      stage: 'analyzing',
      progress,
      message: `動画を解析中... ${Math.round(currentTime)}秒 / ${Math.round(duration)}秒`
    })
  }

  // トラッキング結果を整理
  onProgress({ stage: 'tracking', progress: 0, message: '選手データを整理中...' })

  const detectedPersons: DetectedPerson[] = []
  let labelCounter = 1

  // 出現回数でソートして上位を選択
  const sortedTracks = Array.from(personTracks.entries())
    .map(([id, track]) => ({
      id,
      appearances: track.appearances,
      totalDuration: track.appearances.reduce((sum, a) => sum + (a.endTime - a.startTime), 0)
    }))
    .filter(t => t.appearances.length >= 3 && t.totalDuration >= 2) // 最低3回出現、合計2秒以上
    .sort((a, b) => b.totalDuration - a.totalDuration)
    .slice(0, 10) // 上位10人まで

  for (const track of sortedTracks) {
    detectedPersons.push({
      id: track.id,
      label: `選手 #${labelCounter++}`,
      appearances: track.appearances,
      totalDuration: track.totalDuration,
      thumbnailTime: track.appearances[0].startTime
    })
  }

  onProgress({ stage: 'complete', progress: 100, message: '解析完了!' })

  return detectedPersons
}

// IoU (Intersection over Union) を計算
function calculateIoU(
  box1: { x: number; y: number; width: number; height: number },
  box2: { x: number; y: number; width: number; height: number }
): number {
  const x1 = Math.max(box1.x, box2.x)
  const y1 = Math.max(box1.y, box2.y)
  const x2 = Math.min(box1.x + box1.width, box2.x + box2.width)
  const y2 = Math.min(box1.y + box1.height, box2.y + box2.height)

  if (x2 < x1 || y2 < y1) return 0

  const intersection = (x2 - x1) * (y2 - y1)
  const area1 = box1.width * box1.height
  const area2 = box2.width * box2.height
  const union = area1 + area2 - intersection

  return intersection / union
}
