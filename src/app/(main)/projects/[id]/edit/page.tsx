'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Trash2,
  Music,
  Sparkles,
  Download,
  Share2,
  Loader2,
  GripVertical,
  Volume2,
  VolumeX,
  Maximize,
  ZoomIn,
  Sun,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { createClient } from '@/lib/supabase/client'
import { formatDuration, cn } from '@/lib/utils'
import {
  exportHighlightVideo,
  downloadBlob,
  type ExportProgress,
} from '@/lib/video-export/exporter'
import type { Project, DetectedPerson, Clip } from '@/types/database'
import { captureFrame, blobToDataUrl } from '@/lib/video/thumbnail'
import {
  generateHighlightClips,
  type HighlightClip,
} from '@/lib/video-ai/highlight-generator'

interface ClipItem extends Clip {
  id: string
  thumbnail?: string
  score?: number
  reason?: string
}

export default function EditPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()

  const projectId = params.id as string
  const personId = searchParams.get('personId')

  const [project, setProject] = useState<Project | null>(null)
  const [person, setPerson] = useState<DetectedPerson | null>(null)
  const [clips, setClips] = useState<ClipItem[]>([])
  const [selectedClip, setSelectedClip] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [title, setTitle] = useState('')
  const [bgmEnabled, setBgmEnabled] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [videoLoaded, setVideoLoaded] = useState(false)

  useEffect(() => {
    const fetchData = async () => {
      const supabase = createClient()

      // Fetch project
      const { data: projectData } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single()

      if (projectData) {
        setProject(projectData as any)
      }

      // Fetch person if specified
      if (personId) {
        const { data: personData } = await supabase
          .from('detected_persons')
          .select('*')
          .eq('id', personId)
          .single()

        if (personData) {
          setPerson(personData as any)
          setTitle(`${(personData as any).person_label} ハイライト`)

          // Generate highlight clips from tracking data using AI scoring
          const trackingData = (personData as any).tracking_data as any[]
          if (trackingData && trackingData.length > 0) {
            // 出現データをAppearance形式に変換
            const appearances = trackingData.map((segment: any) => ({
              startTime: segment.startTime ?? segment.start_time ?? 0,
              endTime: segment.endTime ?? segment.end_time ?? 0,
              bbox: segment.bbox || segment.bounding_box,
            }))

            // プロジェクトの動画長を取得（暫定値、後で更新）
            const videoDuration = (projectData as any)?.duration_seconds || 1800

            // ハイライトクリップを自動生成
            const highlightClips = generateHighlightClips(appearances, videoDuration, {
              maxClips: 10,
              marginBefore: 1.5,
              marginAfter: 2.0,
              minClipDuration: 3.0,
              maxClipDuration: 12.0,
            })

            const generatedClips: ClipItem[] = highlightClips.map((highlight, index) => ({
              id: highlight.id,
              start_time: highlight.startTime,
              end_time: highlight.endTime,
              effect: 'none' as const,
              thumbnail: undefined,
              score: highlight.score,
              reason: highlight.reason,
            }))
            setClips(generatedClips)
          }
        }
      }

      setLoading(false)
    }

    fetchData()
  }, [projectId, personId])

  // クリップのサムネイルを生成
  const generateClipThumbnails = useCallback(async () => {
    if (!videoRef.current || !videoLoaded || clips.length === 0) return

    const video = videoRef.current
    const updatedClips = [...clips]

    for (let i = 0; i < updatedClips.length; i++) {
      const clip = updatedClips[i]
      if (clip.thumbnail) continue // 既にサムネイルがある場合はスキップ

      try {
        // クリップの開始時間にシーク
        video.currentTime = clip.start_time

        // シーク完了を待つ
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked)
            resolve()
          }
          video.addEventListener('seeked', onSeeked)
        })

        // フレームをキャプチャ
        const blob = await captureFrame(video, { width: 160, height: 90 })
        const dataUrl = await blobToDataUrl(blob)
        updatedClips[i] = { ...clip, thumbnail: dataUrl }
      } catch (err) {
        console.error(`Failed to generate thumbnail for clip ${i}:`, err)
      }
    }

    setClips(updatedClips)
  }, [clips, videoLoaded])

  // 動画が読み込まれたらサムネイル生成
  useEffect(() => {
    if (videoLoaded && clips.length > 0 && !clips[0].thumbnail) {
      generateClipThumbnails()
    }
  }, [videoLoaded, clips, generateClipThumbnails])

  const totalDuration = clips.reduce(
    (sum, clip) => sum + (clip.end_time - clip.start_time),
    0
  )

  const handleDeleteClip = (clipId: string) => {
    setClips(clips.filter((c) => c.id !== clipId))
    if (selectedClip === clipId) {
      setSelectedClip(null)
    }
  }

  const handleEffectChange = (clipId: string, effect: 'none' | 'zoom' | 'spotlight') => {
    setClips(
      clips.map((c) => (c.id === clipId ? { ...c, effect } : c))
    )
  }

  const handleMoveClip = (clipId: string, direction: 'left' | 'right') => {
    const index = clips.findIndex(c => c.id === clipId)
    if (index === -1) return

    const newClips = [...clips]
    if (direction === 'left' && index > 0) {
      [newClips[index - 1], newClips[index]] = [newClips[index], newClips[index - 1]]
    } else if (direction === 'right' && index < clips.length - 1) {
      [newClips[index], newClips[index + 1]] = [newClips[index + 1], newClips[index]]
    }
    setClips(newClips)
  }

  const handleAddClipFromCurrentTime = () => {
    if (!videoRef.current) return
    const currentTime = videoRef.current.currentTime
    const duration = videoRef.current.duration || 1800

    // 現在位置から5秒のクリップを作成
    const newClip: ClipItem = {
      id: `clip-manual-${Date.now()}`,
      start_time: Math.max(0, currentTime - 1),
      end_time: Math.min(duration, currentTime + 4),
      effect: 'none',
      thumbnail: undefined,
    }

    // 時間順に挿入
    const newClips = [...clips, newClip].sort((a, b) => a.start_time - b.start_time)
    setClips(newClips)
    setSelectedClip(newClip.id)
  }

  const handleExport = async () => {
    if (!project || clips.length === 0) {
      alert('書き出すクリップがありません')
      return
    }

    setExporting(true)
    setExportProgress(null)

    try {
      const videoUrl = (project as any).original_video_url
      if (!videoUrl) {
        throw new Error('動画URLが見つかりません')
      }

      const clipInfos = clips.map((clip) => ({
        startTime: clip.start_time,
        endTime: clip.end_time,
        effect: clip.effect,
      }))

      const blob = await exportHighlightVideo(
        videoUrl,
        clipInfos,
        title,
        setExportProgress,
        {
          addBgm: bgmEnabled,
          // BGMのURLは将来的にはユーザー選択に基づく
          bgmUrl: bgmEnabled ? undefined : undefined,
          bgmVolume: 0.3,
          outputQuality: 'medium',
        }
      )

      const filename = `${title || 'highlight'}.mp4`
      downloadBlob(blob, filename)

      alert('ハイライト動画の書き出しが完了しました！')
    } catch (error) {
      console.error('Export error:', error)
      alert('書き出しに失敗しました: ' + (error as Error).message)
    } finally {
      setExporting(false)
      setExportProgress(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto">
      <Link
        href={`/projects/${projectId}`}
        className="inline-flex items-center gap-2 text-dark-400 hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        戻る
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Preview Section */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="p-0">
              {/* Video Preview */}
              <div className="aspect-video bg-dark-900 relative overflow-hidden">
                {project && (project as any).original_video_url && (
                  <video
                    ref={videoRef}
                    src={(project as any).original_video_url}
                    crossOrigin="anonymous"
                    className="w-full h-full object-contain"
                    onLoadedMetadata={() => setVideoLoaded(true)}
                    onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    muted
                  />
                )}
                {!videoLoaded && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Play className="w-16 h-16 text-dark-500" />
                  </div>
                )}

                {/* Video Controls Overlay */}
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                  {/* Progress Bar */}
                  <div className="mb-3">
                    <div className="h-1 bg-dark-600 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-500"
                        style={{ width: `${(currentTime / totalDuration) * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <SkipBack className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => {
                          if (videoRef.current) {
                            if (isPlaying) {
                              videoRef.current.pause()
                            } else {
                              videoRef.current.play()
                            }
                          }
                        }}
                        className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5" />
                        ) : (
                          <Play className="w-5 h-5" />
                        )}
                      </button>
                      <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <SkipForward className="w-5 h-5" />
                      </button>
                      <span className="text-sm ml-2">
                        {formatDuration(currentTime)} / {formatDuration(totalDuration)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <Volume2 className="w-5 h-5" />
                      </button>
                      <button className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <Maximize className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">タイムライン</h3>
                <div className="flex items-center gap-2">
                  {selectedClip && (
                    <>
                      <button
                        onClick={() => handleMoveClip(selectedClip, 'left')}
                        disabled={clips.findIndex(c => c.id === selectedClip) === 0}
                        className="p-1.5 hover:bg-dark-700 rounded transition-colors disabled:opacity-30"
                        title="左へ移動"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleMoveClip(selectedClip, 'right')}
                        disabled={clips.findIndex(c => c.id === selectedClip) === clips.length - 1}
                        className="p-1.5 hover:bg-dark-700 rounded transition-colors disabled:opacity-30"
                        title="右へ移動"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={handleAddClipFromCurrentTime}
                    className="p-1.5 hover:bg-dark-700 rounded transition-colors text-primary-400"
                    title="現在位置にクリップを追加"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {clips.map((clip, index) => (
                  <div
                    key={clip.id}
                    onClick={() => {
                      setSelectedClip(clip.id)
                      // クリップの開始時点にジャンプ
                      if (videoRef.current) {
                        videoRef.current.currentTime = clip.start_time
                      }
                    }}
                    className={cn(
                      'flex-shrink-0 w-36 cursor-pointer rounded-lg overflow-hidden border-2 transition-colors',
                      selectedClip === clip.id
                        ? 'border-primary-500'
                        : 'border-transparent hover:border-dark-500'
                    )}
                  >
                    <div className="aspect-video bg-dark-700 relative">
                      {clip.thumbnail ? (
                        <img
                          src={clip.thumbnail}
                          alt={`クリップ ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Play className="w-6 h-6 text-dark-400" />
                        </div>
                      )}
                      <div className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded text-xs">
                        {formatDuration(clip.end_time - clip.start_time)}
                      </div>
                      {clip.effect !== 'none' && (
                        <div className="absolute top-1 left-1 bg-primary-500 px-1.5 py-0.5 rounded text-xs">
                          {clip.effect === 'zoom' ? 'ズーム' : 'スポット'}
                        </div>
                      )}
                      {/* スコアバッジ */}
                      {clip.score !== undefined && clip.score >= 50 && (
                        <div className="absolute top-1 right-1 bg-yellow-500/90 px-1.5 py-0.5 rounded text-xs font-medium text-black">
                          ★{clip.score}
                        </div>
                      )}
                    </div>
                    <div className="p-2 bg-dark-800">
                      <p className="text-xs font-medium text-white">
                        クリップ {index + 1}
                      </p>
                      {clip.reason && (
                        <p className="text-[10px] text-primary-400 truncate mt-0.5">
                          {clip.reason}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Settings Panel */}
        <div className="space-y-4">
          {/* Title */}
          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold mb-3">タイトル</h3>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ハイライトのタイトル"
              />
            </CardContent>
          </Card>

          {/* Selected Clip Settings */}
          {selectedClip && (() => {
            const clip = clips.find((c) => c.id === selectedClip)
            if (!clip) return null
            return (
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">クリップ設定</h3>
                    <button
                      onClick={() => handleDeleteClip(selectedClip)}
                      className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    {/* カットポイント調整 */}
                    <div>
                      <label className="text-sm text-dark-400 mb-2 block">
                        開始位置: {formatDuration(clip.start_time)}
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={project?.duration_seconds || 1800}
                        step={0.1}
                        value={clip.start_time}
                        onChange={(e) => {
                          const newStart = parseFloat(e.target.value)
                          if (newStart < clip.end_time - 1) {
                            setClips(clips.map(c =>
                              c.id === selectedClip
                                ? { ...c, start_time: newStart }
                                : c
                            ))
                            if (videoRef.current) {
                              videoRef.current.currentTime = newStart
                            }
                          }
                        }}
                        className="w-full h-2 bg-dark-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                      />
                    </div>

                    <div>
                      <label className="text-sm text-dark-400 mb-2 block">
                        終了位置: {formatDuration(clip.end_time)}
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={project?.duration_seconds || 1800}
                        step={0.1}
                        value={clip.end_time}
                        onChange={(e) => {
                          const newEnd = parseFloat(e.target.value)
                          if (newEnd > clip.start_time + 1) {
                            setClips(clips.map(c =>
                              c.id === selectedClip
                                ? { ...c, end_time: newEnd }
                                : c
                            ))
                          }
                        }}
                        className="w-full h-2 bg-dark-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                      />
                    </div>

                    <div className="text-sm text-dark-400 bg-dark-800 rounded-lg p-2">
                      クリップ長: {formatDuration(clip.end_time - clip.start_time)}
                    </div>

                    {/* エフェクト選択 */}
                    <div>
                      <label className="text-sm text-dark-400 mb-2 block">
                        エフェクト
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { value: 'none', label: 'なし', icon: null },
                          { value: 'zoom', label: 'ズーム', icon: ZoomIn },
                          { value: 'spotlight', label: 'スポット', icon: Sun },
                        ].map((effect) => {
                          const isActive = clip?.effect === effect.value
                          return (
                            <button
                              key={effect.value}
                              onClick={() =>
                                handleEffectChange(
                                  selectedClip,
                                  effect.value as 'none' | 'zoom' | 'spotlight'
                                )
                              }
                              className={cn(
                                'p-2 rounded-lg border transition-colors text-sm',
                                isActive
                                  ? 'bg-primary-500/20 border-primary-500 text-primary-400'
                                  : 'border-dark-600 hover:border-dark-500'
                              )}
                            >
                              {effect.icon && (
                                <effect.icon className="w-4 h-4 mx-auto mb-1" />
                              )}
                              {effect.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* スコア・理由表示 */}
                    {clip.score !== undefined && (
                      <div className="bg-dark-800 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-dark-400">AIスコア</span>
                          <span className={cn(
                            'font-medium',
                            clip.score >= 70 ? 'text-yellow-400' :
                            clip.score >= 40 ? 'text-primary-400' : 'text-dark-300'
                          )}>
                            {clip.score}点
                          </span>
                        </div>
                        {clip.reason && (
                          <p className="text-xs text-dark-400">{clip.reason}</p>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })()}

          {/* BGM */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Music className="w-5 h-5 text-primary-500" />
                  <h3 className="font-semibold">BGM</h3>
                </div>
                <button
                  onClick={() => setBgmEnabled(!bgmEnabled)}
                  className={cn(
                    'w-12 h-6 rounded-full transition-colors relative',
                    bgmEnabled ? 'bg-primary-500' : 'bg-dark-600'
                  )}
                >
                  <div
                    className={cn(
                      'w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform',
                      bgmEnabled ? 'translate-x-6' : 'translate-x-0.5'
                    )}
                  />
                </button>
              </div>
              {bgmEnabled && (
                <div className="mt-3">
                  <select className="w-full bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-sm">
                    <option>アップビート - エネルギッシュ</option>
                    <option>エピック - ドラマチック</option>
                    <option>チル - リラックス</option>
                  </select>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Summary */}
          <Card>
            <CardContent className="p-4">
              <h3 className="font-semibold mb-3">サマリー</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-dark-400">クリップ数</span>
                  <span>{clips.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-dark-400">合計時間</span>
                  <span>{formatDuration(totalDuration)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-dark-400">BGM</span>
                  <span>{bgmEnabled ? 'あり' : 'なし'}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="space-y-2">
            <Button
              onClick={handleExport}
              disabled={exporting || clips.length === 0}
              className="w-full gap-2"
            >
              {exporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  書き出し中...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  MP4で書き出し
                </>
              )}
            </Button>
            <Button variant="outline" className="w-full gap-2">
              <Share2 className="w-4 h-4" />
              SNSにシェア
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
