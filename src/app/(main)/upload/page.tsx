'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Upload,
  FileVideo,
  X,
  Loader2,
  ArrowLeft,
  CheckCircle,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { generateThumbnailFromUrl, blobToDataUrl } from '@/lib/video/thumbnail'

const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024 // 2GB
const ALLOWED_TYPES = ['video/mp4', 'video/quicktime', 'video/x-msvideo']

export default function UploadPage() {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [isDragging, setIsDragging] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const droppedFile = e.dataTransfer.files[0]
    handleFile(droppedFile)
  }, [])

  const handleFile = (selectedFile: File) => {
    setError('')

    if (!ALLOWED_TYPES.includes(selectedFile.type)) {
      setError('MP4、MOV、AVI形式の動画ファイルをアップロードしてください')
      return
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('ファイルサイズは2GB以下にしてください')
      return
    }

    setFile(selectedFile)
    if (!title) {
      // ファイル名から拡張子を除いてデフォルトタイトルに
      const defaultTitle = selectedFile.name.replace(/\.[^/.]+$/, '')
      setTitle(defaultTitle)
    }
  }

  const handleUpload = async () => {
    if (!file) return

    setUploading(true)
    setProgress(0)

    // デモモード: Supabase未設定時はモックで動作
    const isDemoMode = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    try {
      if (isDemoMode) {
        // デモモード: アップロードをシミュレート
        for (let i = 0; i <= 100; i += 10) {
          setProgress(i)
          await new Promise(resolve => setTimeout(resolve, 200))
        }

        // デモ用のプロジェクトIDを生成
        const demoProjectId = `demo-${Date.now()}`

        // ローカルストレージにデモプロジェクトを保存
        const demoProjects = JSON.parse(localStorage.getItem('demoProjects') || '[]')
        demoProjects.push({
          id: demoProjectId,
          title: title || file.name,
          status: 'analyzing',
          created_at: new Date().toISOString(),
          duration_seconds: 1800,
        })
        localStorage.setItem('demoProjects', JSON.stringify(demoProjects))

        // プロジェクトページへリダイレクト
        router.push(`/projects/${demoProjectId}`)
        return
      }

      const supabase = createClient()

      // Get current user
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      // Create project record
      const { data: project, error: projectError } = await (supabase
        .from('projects') as any)
        .insert({
          user_id: user.id,
          title: title || file.name,
          status: 'uploading',
        })
        .select()
        .single()

      if (projectError) throw projectError

      // Upload video to Supabase Storage
      const filePath = `${user.id}/${(project as any).id}/${file.name}`
      const { error: uploadError } = await supabase.storage
        .from('videos')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
        })

      if (uploadError) throw uploadError

      // Get public URL
      const {
        data: { publicUrl },
      } = supabase.storage.from('videos').getPublicUrl(filePath)

      setProgress(80)

      // Generate and upload thumbnail
      let thumbnailUrl = null
      try {
        const thumbnailBlob = await generateThumbnailFromUrl(publicUrl, { time: 1 })
        const thumbnailPath = `${user.id}/${(project as any).id}/thumbnail.jpg`

        const { error: thumbError } = await supabase.storage
          .from('videos')
          .upload(thumbnailPath, thumbnailBlob, {
            contentType: 'image/jpeg',
            upsert: true,
          })

        if (!thumbError) {
          const { data: thumbUrlData } = supabase.storage
            .from('videos')
            .getPublicUrl(thumbnailPath)
          thumbnailUrl = thumbUrlData.publicUrl
        }
      } catch (thumbErr) {
        console.error('Thumbnail generation error:', thumbErr)
        // サムネイル生成に失敗しても続行
      }

      // Update project with video URL and thumbnail
      await (supabase
        .from('projects') as any)
        .update({
          original_video_url: publicUrl,
          thumbnail_url: thumbnailUrl,
          status: 'analyzing',
        })
        .eq('id', (project as any).id)

      setProgress(100)

      // Redirect to browser AI analysis page
      router.push(`/projects/${(project as any).id}/analyze`)
    } catch (err) {
      console.error('Upload error:', err)
      setError('アップロードに失敗しました。もう一度お試しください')
      setUploading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-dark-400 hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        戻る
      </Link>

      <h1 className="text-2xl font-bold mb-2">動画をアップロード</h1>
      <p className="text-dark-400 mb-8">
        フットサルまたはサッカーの試合動画を選択してください
      </p>

      {error && (
        <div className="bg-red-500/10 border border-red-500 text-red-500 rounded-lg px-4 py-3 text-sm mb-6">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="p-6">
          {/* Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              'border-2 border-dashed rounded-xl p-8 text-center transition-colors',
              isDragging
                ? 'border-primary-500 bg-primary-500/10'
                : 'border-dark-600 hover:border-dark-500',
              file && 'border-primary-500'
            )}
          >
            {file ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileVideo className="w-10 h-10 text-primary-500" />
                  <div className="text-left">
                    <p className="font-medium">{file.name}</p>
                    <p className="text-sm text-dark-400">
                      {(file.size / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setFile(null)}
                  className="p-2 hover:bg-dark-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <>
                <FileVideo className="w-16 h-16 text-dark-500 mx-auto mb-4" />
                <p className="text-lg mb-2">ファイルをドラッグ&ドロップ</p>
                <p className="text-dark-400 mb-4">または</p>
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/x-msvideo"
                    onChange={(e) => {
                      const selectedFile = e.target.files?.[0]
                      if (selectedFile) handleFile(selectedFile)
                    }}
                    className="hidden"
                  />
                  <span className="inline-flex items-center justify-center font-medium transition-colors rounded-lg px-4 py-2 text-sm bg-primary-500 text-white hover:bg-primary-600">
                    ファイルを選択
                  </span>
                </label>
                <p className="text-sm text-dark-500 mt-4">
                  対応形式: MP4, MOV, AVI（最大2GB）
                </p>
              </>
            )}
          </div>

          {/* Title Input */}
          {file && (
            <div className="mt-6">
              <Input
                label="プロジェクト名"
                placeholder="試合名や日付を入力"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          )}

          {/* Upload Button */}
          {file && (
            <Button
              onClick={handleUpload}
              disabled={uploading}
              className="w-full mt-6"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  アップロード中... {progress}%
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  アップロード開始
                </>
              )}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Tips */}
      <div className="mt-6 space-y-3">
        <TipCard
          number={1}
          title="高画質推奨"
          description="720p以上の解像度で、選手の動きが明確な映像が最適です"
        />
        <TipCard
          number={2}
          title="AI解析時間"
          description="30分の動画で約2〜3分の解析時間がかかります"
        />
        <TipCard
          number={3}
          title="自動保存"
          description="アップロードした動画は自動的にプロジェクトに保存されます"
        />
      </div>
    </div>
  )
}

function TipCard({
  number,
  title,
  description,
}: {
  number: number
  title: string
  description: string
}) {
  return (
    <div className="flex gap-3 items-start bg-dark-800/30 border border-dark-700 rounded-lg p-4">
      <div className="w-6 h-6 bg-primary-500 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold">
        {number}
      </div>
      <div>
        <h4 className="font-medium">{title}</h4>
        <p className="text-sm text-dark-400">{description}</p>
      </div>
    </div>
  )
}
