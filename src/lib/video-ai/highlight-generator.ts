'use client'

import type { Appearance } from './browser-analyzer'

export interface HighlightClip {
  id: string
  startTime: number
  endTime: number
  score: number // 重要度スコア (0-100)
  reason: string // ハイライトの理由
  bbox?: {
    x: number
    y: number
    width: number
    height: number
  }
}

export interface HighlightGeneratorOptions {
  // クリップの前後に追加するマージン（秒）
  marginBefore: number
  marginAfter: number
  // 最小クリップ長（秒）
  minClipDuration: number
  // 最大クリップ長（秒）
  maxClipDuration: number
  // 最大クリップ数
  maxClips: number
  // 重複を許容する閾値（秒）- この値以下の間隔のクリップは統合
  mergeThreshold: number
}

const DEFAULT_OPTIONS: HighlightGeneratorOptions = {
  marginBefore: 1.5,
  marginAfter: 2.0,
  minClipDuration: 2.0,
  maxClipDuration: 15.0,
  maxClips: 10,
  mergeThreshold: 3.0,
}

/**
 * 選手の出現データからハイライトクリップを自動生成する
 */
export function generateHighlightClips(
  appearances: Appearance[],
  videoDuration: number,
  options: Partial<HighlightGeneratorOptions> = {}
): HighlightClip[] {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  if (appearances.length === 0) {
    return []
  }

  // 各出現をスコアリング
  const scoredAppearances = appearances.map((appearance, index) => {
    const duration = appearance.endTime - appearance.startTime
    let score = 0
    const reasons: string[] = []

    // 1. 長時間映っている場合はスコアアップ
    if (duration >= 5) {
      score += 30
      reasons.push('長時間出現')
    } else if (duration >= 3) {
      score += 20
      reasons.push('中程度の出現')
    } else if (duration >= 1) {
      score += 10
    }

    // 2. 画面中央に近い場合はスコアアップ（アクションの中心にいる可能性）
    if (appearance.bbox) {
      const centerX = appearance.bbox.x + appearance.bbox.width / 2
      const centerY = appearance.bbox.y + appearance.bbox.height / 2
      const distFromCenter = Math.sqrt(
        Math.pow(centerX - 0.5, 2) + Math.pow(centerY - 0.5, 2)
      )
      if (distFromCenter < 0.2) {
        score += 25
        reasons.push('画面中央')
      } else if (distFromCenter < 0.35) {
        score += 15
        reasons.push('画面中心付近')
      }
    }

    // 3. バウンディングボックスが大きい場合（カメラが近い）
    if (appearance.bbox) {
      const area = appearance.bbox.width * appearance.bbox.height
      if (area > 0.1) {
        score += 25
        reasons.push('クローズアップ')
      } else if (area > 0.05) {
        score += 15
        reasons.push('中距離ショット')
      }
    }

    // 4. 前後の出現との間隔で判断（間隔が空いている＝カット変わりの可能性）
    if (index > 0) {
      const prevAppearance = appearances[index - 1]
      const gap = appearance.startTime - prevAppearance.endTime
      if (gap > 5) {
        score += 15
        reasons.push('シーン切替後')
      }
    }

    // 5. 動画の序盤・終盤は試合の重要な場面の可能性
    const relativeTime = appearance.startTime / videoDuration
    if (relativeTime < 0.1 || relativeTime > 0.85) {
      score += 10
      reasons.push(relativeTime < 0.1 ? '試合序盤' : '試合終盤')
    }

    return {
      appearance,
      score: Math.min(100, score),
      reason: reasons.length > 0 ? reasons.join('、') : '通常シーン',
    }
  })

  // スコアでソートして上位を選択
  const sortedAppearances = scoredAppearances
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.maxClips * 2) // マージ用に多めに取得

  // クリップを生成（マージン付き）
  let clips: HighlightClip[] = sortedAppearances.map((item, index) => {
    const { appearance, score, reason } = item
    let startTime = Math.max(0, appearance.startTime - opts.marginBefore)
    let endTime = Math.min(
      videoDuration,
      appearance.endTime + opts.marginAfter
    )

    // 最小・最大クリップ長を適用
    const duration = endTime - startTime
    if (duration < opts.minClipDuration) {
      const extension = (opts.minClipDuration - duration) / 2
      startTime = Math.max(0, startTime - extension)
      endTime = Math.min(videoDuration, endTime + extension)
    } else if (duration > opts.maxClipDuration) {
      // クリップが長すぎる場合は中心を維持して切る
      const center = (startTime + endTime) / 2
      startTime = center - opts.maxClipDuration / 2
      endTime = center + opts.maxClipDuration / 2
    }

    return {
      id: `highlight-${index}`,
      startTime,
      endTime,
      score,
      reason,
      bbox: appearance.bbox,
    }
  })

  // 時間順にソート
  clips.sort((a, b) => a.startTime - b.startTime)

  // 重複・近接クリップをマージ
  clips = mergeOverlappingClips(clips, opts.mergeThreshold, opts.maxClipDuration)

  // 最大クリップ数に制限（スコア順で選択）
  if (clips.length > opts.maxClips) {
    clips.sort((a, b) => b.score - a.score)
    clips = clips.slice(0, opts.maxClips)
    clips.sort((a, b) => a.startTime - b.startTime)
  }

  // IDを再割り当て
  clips.forEach((clip, index) => {
    clip.id = `highlight-${index + 1}`
  })

  return clips
}

/**
 * 重複・近接するクリップをマージする
 */
function mergeOverlappingClips(
  clips: HighlightClip[],
  mergeThreshold: number,
  maxDuration: number
): HighlightClip[] {
  if (clips.length <= 1) return clips

  const merged: HighlightClip[] = []
  let current = { ...clips[0] }

  for (let i = 1; i < clips.length; i++) {
    const next = clips[i]
    const gap = next.startTime - current.endTime

    if (gap <= mergeThreshold) {
      // マージ：終了時間を延長、スコアは高い方を採用
      const newEndTime = Math.min(
        Math.max(current.endTime, next.endTime),
        current.startTime + maxDuration
      )
      current = {
        ...current,
        endTime: newEndTime,
        score: Math.max(current.score, next.score),
        reason:
          current.score >= next.score
            ? current.reason
            : next.reason,
      }
    } else {
      merged.push(current)
      current = { ...next }
    }
  }
  merged.push(current)

  return merged
}

/**
 * 指定した合計時間に収まるようにクリップを選択する
 */
export function selectClipsForDuration(
  clips: HighlightClip[],
  targetDuration: number
): HighlightClip[] {
  // スコア順にソート
  const sortedClips = [...clips].sort((a, b) => b.score - a.score)

  const selected: HighlightClip[] = []
  let totalDuration = 0

  for (const clip of sortedClips) {
    const clipDuration = clip.endTime - clip.startTime
    if (totalDuration + clipDuration <= targetDuration) {
      selected.push(clip)
      totalDuration += clipDuration
    }
  }

  // 時間順にソートして返す
  return selected.sort((a, b) => a.startTime - b.startTime)
}
