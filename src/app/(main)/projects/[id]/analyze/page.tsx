'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Loader2, Zap, Search, Timer, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Logo } from '@/components/ui/logo'
import { createClient } from '@/lib/supabase/client'
import {
  analyzeVideo,
  type AnalysisProgress,
  type DetectedPerson as BrowserDetectedPerson,
} from '@/lib/video-ai/browser-analyzer'
import { captureFrame } from '@/lib/video/thumbnail'

export default function AnalyzePage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string
  const videoRef = useRef<HTMLVideoElement>(null)

  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [projectTitle, setProjectTitle] = useState('')
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress>({
    stage: 'loading',
    progress: 0,
    message: '準備中...',
  })
  const [error, setError] = useState<string | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  // プロジェクト情報と動画URLを取得
  useEffect(() => {
    const fetchProject = async () => {
      const supabase = createClient()

      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single()

      if (projectError || !project) {
        setError('プロジェクトが見つかりません')
        return
      }

      setProjectTitle((project as any).title)
      setVideoUrl((project as any).original_video_url)
    }

    fetchProject()
  }, [projectId])

  // 動画が読み込まれたら解析開始
  const handleVideoLoaded = async () => {
    if (!videoRef.current || isAnalyzing) return

    setIsAnalyzing(true)
    setError(null)

    try {
      const detectedPersons = await analyzeVideo(videoRef.current, setAnalysisProgress)

      // 結果をSupabaseに保存
      const supabase = createClient()

      // 既存の検出結果を削除
      await (supabase.from('detected_persons') as any).delete().eq('project_id', projectId)

      // 新しい検出結果を保存（サムネイル付き）
      const { data: { user } } = await supabase.auth.getUser()

      for (const person of detectedPersons) {
        let thumbnailUrl = null

        // 人物の最初の出現時刻でサムネイルを生成
        if (person.appearances.length > 0 && videoRef.current && user) {
          try {
            const firstAppearance = person.appearances[0]
            const seekTime = firstAppearance.startTime || (firstAppearance as any).start_time || 0
            videoRef.current.currentTime = seekTime

            // シーク完了を待つ
            await new Promise<void>((resolve) => {
              const onSeeked = () => {
                videoRef.current?.removeEventListener('seeked', onSeeked)
                resolve()
              }
              videoRef.current?.addEventListener('seeked', onSeeked)
            })

            const thumbBlob = await captureFrame(videoRef.current, { width: 320, height: 180 })
            console.log('Thumbnail blob created:', thumbBlob.size, 'bytes')

            // パスには英数字のみ使用（日本語は使えない）
            const personIndex = detectedPersons.indexOf(person)
            const thumbPath = `${user.id}/${projectId}/person_${personIndex}.jpg`
            console.log('Uploading thumbnail to:', thumbPath)

            const { data: uploadData, error: thumbError } = await supabase.storage
              .from('videos')
              .upload(thumbPath, thumbBlob, {
                contentType: 'image/jpeg',
                upsert: true,
              })

            console.log('Upload result:', { uploadData, thumbError })

            if (!thumbError) {
              const { data: thumbUrlData } = supabase.storage
                .from('videos')
                .getPublicUrl(thumbPath)
              thumbnailUrl = thumbUrlData.publicUrl
              console.log('Thumbnail URL:', thumbnailUrl)
            } else {
              console.error('Thumbnail upload error:', thumbError)
            }
          } catch (thumbErr) {
            console.error('Person thumbnail error:', thumbErr)
          }
        }

        await (supabase.from('detected_persons') as any).insert({
          project_id: projectId,
          person_label: person.label,
          thumbnail_url: thumbnailUrl,
          appearance_count: person.appearances.length,
          total_duration_seconds: Math.round(person.totalDuration),
          tracking_data: person.appearances,
        })
      }

      // プロジェクトステータスを更新
      await (supabase.from('projects') as any)
        .update({
          status: 'ready',
          duration_seconds: Math.round(videoRef.current.duration),
        })
        .eq('id', projectId)

      // 人物選択ページへリダイレクト
      setTimeout(() => {
        router.push(`/projects/${projectId}`)
      }, 1500)
    } catch (err) {
      console.error('Analysis error:', err)
      setError('解析中にエラーが発生しました。もう一度お試しください。')
      setIsAnalyzing(false)
    }
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold mb-2">エラーが発生しました</h2>
            <p className="text-dark-400 mb-6">{error}</p>
            <div className="space-y-3">
              <Button onClick={() => window.location.reload()} className="w-full">
                再試行
              </Button>
              <Link href="/dashboard">
                <Button variant="outline" className="w-full">
                  ダッシュボードに戻る
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="max-w-md w-full">
        <CardContent className="p-8 text-center">
          <div className="w-20 h-20 bg-primary-500/20 rounded-full flex items-center justify-center mx-auto mb-6 relative">
            <Logo showText={false} size="lg" />
            <div className="absolute inset-0 rounded-full border-2 border-primary-500 border-t-transparent animate-spin" />
          </div>

          <h2 className="text-xl font-bold mb-2">ブラウザ内AI解析</h2>
          <p className="text-dark-400 mb-6">{projectTitle}</p>

          {/* 非表示の動画要素 */}
          {videoUrl && (
            <video
              ref={videoRef}
              src={videoUrl}
              crossOrigin="anonymous"
              onLoadedMetadata={handleVideoLoaded}
              className="hidden"
              muted
              playsInline
            />
          )}

          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-dark-400">{analysisProgress.message}</span>
              <span className="text-primary-500">{analysisProgress.progress}%</span>
            </div>
            <div className="h-2 bg-dark-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 transition-all duration-300"
                style={{ width: `${analysisProgress.progress}%` }}
              />
            </div>
          </div>

          {/* Analysis Steps */}
          <div className="space-y-3 text-left">
            <AnalysisStep
              icon={<Zap className="w-5 h-5" />}
              title="AIモデル読み込み"
              description="COCO-SSDモデルをロード中..."
              active={analysisProgress.stage === 'loading'}
              completed={analysisProgress.stage !== 'loading'}
            />
            <AnalysisStep
              icon={<Search className="w-5 h-5" />}
              title="人物検出"
              description="フレームごとに人物を検出中..."
              active={analysisProgress.stage === 'analyzing'}
              completed={
                analysisProgress.stage === 'tracking' ||
                analysisProgress.stage === 'complete'
              }
            />
            <AnalysisStep
              icon={<Timer className="w-5 h-5" />}
              title="トラッキング"
              description="選手の動きを追跡中..."
              active={analysisProgress.stage === 'tracking'}
              completed={analysisProgress.stage === 'complete'}
            />
          </div>

          <p className="text-sm text-primary-400 mt-6">
            ブラウザ内で解析を行っています。タブを閉じないでください。
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function AnalysisStep({
  icon,
  title,
  description,
  active,
  completed,
}: {
  icon: React.ReactNode
  title: string
  description: string
  active: boolean
  completed: boolean
}) {
  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
        active
          ? 'bg-primary-500/10 border border-primary-500/30'
          : completed
          ? 'bg-dark-700/50'
          : 'bg-dark-800/30'
      }`}
    >
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center ${
          active
            ? 'bg-primary-500 text-white'
            : completed
            ? 'bg-primary-500/20 text-primary-500'
            : 'bg-dark-700 text-dark-400'
        }`}
      >
        {icon}
      </div>
      <div>
        <p className={`font-medium ${active ? 'text-white' : 'text-dark-300'}`}>
          {title}
        </p>
        <p className="text-sm text-dark-400">{description}</p>
      </div>
    </div>
  )
}
