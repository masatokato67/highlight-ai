'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Users,
  Clock,
  Play,
  Loader2,
  Zap,
  Search,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Logo } from '@/components/ui/logo'
import { createClient } from '@/lib/supabase/client'
import { formatDuration } from '@/lib/utils'
import type { Project, DetectedPerson } from '@/types/database'

export default function ProjectPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string

  const [project, setProject] = useState<Project | null>(null)
  const [persons, setPersons] = useState<DetectedPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [analysisProgress, setAnalysisProgress] = useState(0)

  useEffect(() => {
    const isDemoMode = projectId.startsWith('demo-')

    const fetchProject = async () => {
      if (isDemoMode) {
        // デモモード: ローカルストレージからプロジェクトを取得
        const demoProjects = JSON.parse(localStorage.getItem('demoProjects') || '[]')
        const demoProject = demoProjects.find((p: any) => p.id === projectId)

        if (demoProject) {
          setProject({
            ...demoProject,
            status: 'analyzing',
          } as Project)

          // デモ用の解析シミュレーション
          setTimeout(() => {
            setProject({
              ...demoProject,
              status: 'ready',
            } as Project)

            // デモ用の検出された選手
            setPersons([
              {
                id: 'demo-person-1',
                project_id: projectId,
                person_label: '選手 #7',
                thumbnail_url: null,
                appearance_count: 24,
                total_duration_seconds: 180,
                tracking_data: [],
                created_at: new Date().toISOString(),
              },
              {
                id: 'demo-person-2',
                project_id: projectId,
                person_label: '選手 #10',
                thumbnail_url: null,
                appearance_count: 31,
                total_duration_seconds: 220,
                tracking_data: [],
                created_at: new Date().toISOString(),
              },
              {
                id: 'demo-person-3',
                project_id: projectId,
                person_label: '選手 #3',
                thumbnail_url: null,
                appearance_count: 18,
                total_duration_seconds: 150,
                tracking_data: [],
                created_at: new Date().toISOString(),
              },
            ] as DetectedPerson[])
          }, 5000)
        }
        setLoading(false)
        return
      }

      const response = await fetch(`/api/analyze?projectId=${projectId}`)
      const data = await response.json()

      if (data.project) {
        setProject(data.project)
        setPersons(data.detected_persons || [])
      }
      setLoading(false)
    }

    fetchProject()

    // Poll for updates if analyzing (non-demo mode only)
    if (!isDemoMode) {
      const interval = setInterval(async () => {
        const response = await fetch(`/api/analyze?projectId=${projectId}`)
        const data = await response.json()

        if (data.project) {
          setProject(data.project)
          setPersons(data.detected_persons || [])

          if (data.project.status === 'analyzing') {
            setAnalysisProgress((prev) => Math.min(prev + 5, 95))
          } else if (data.project.status === 'ready') {
            setAnalysisProgress(100)
            clearInterval(interval)
          }
        }
      }, 2000)

      return () => clearInterval(interval)
    } else {
      // デモモード用の進捗アニメーション
      const progressInterval = setInterval(() => {
        setAnalysisProgress((prev) => {
          if (prev >= 100) {
            clearInterval(progressInterval)
            return 100
          }
          return prev + 10
        })
      }, 500)

      return () => clearInterval(progressInterval)
    }
  }, [projectId])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">
          プロジェクトが見つかりません
        </h2>
        <Link href="/dashboard">
          <Button variant="outline">ダッシュボードに戻る</Button>
        </Link>
      </div>
    )
  }

  if (project.status === 'analyzing') {
    return <AnalyzingView project={project} progress={analysisProgress} />
  }

  return (
    <div>
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-dark-400 hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        戻る
      </Link>

      <div className="mb-8">
        <h1 className="text-2xl font-bold">人物を選択</h1>
        <p className="text-dark-400 mt-1">
          ハイライトを作成したい選手を選んでください
        </p>
      </div>

      {/* Detected Persons Count */}
      <div className="bg-primary-500/10 border border-primary-500/30 rounded-lg px-4 py-3 mb-6 flex items-center gap-2">
        <Users className="w-5 h-5 text-primary-500" />
        <span className="text-primary-400">
          {persons.length}名の選手を検出しました
        </span>
      </div>

      {/* Person Grid */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {persons.map((person) => (
          <PersonCard
            key={person.id}
            person={person}
            projectId={projectId}
          />
        ))}
      </div>

      {/* Tips */}
      <Card className="mt-8">
        <CardContent className="p-6">
          <h3 className="font-semibold mb-3">ヒント</h3>
          <ul className="space-y-2 text-sm text-dark-400">
            <li className="flex items-start gap-2">
              <span className="text-primary-500">•</span>
              選手をクリックすると、その選手が映っているシーンから自動でハイライトを生成します
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary-500">•</span>
              出現回数が多い選手ほど、より多くのハイライトシーンが生成されます
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary-500">•</span>
              次の画面で、生成されたハイライトの編集・調整ができます
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

function AnalyzingView({
  project,
  progress,
}: {
  project: Project
  progress: number
}) {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="max-w-md w-full">
        <CardContent className="p-8 text-center">
          <div className="w-20 h-20 bg-primary-500/20 rounded-full flex items-center justify-center mx-auto mb-6 relative">
            <Logo showText={false} size="lg" />
            <div className="absolute inset-0 rounded-full border-2 border-primary-500 border-t-transparent animate-spin" />
          </div>

          <h2 className="text-xl font-bold mb-2">AI解析中</h2>
          <p className="text-dark-400 mb-6">{project.title}</p>

          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-dark-400">解析進捗</span>
              <span className="text-primary-500">{progress}%</span>
            </div>
            <div className="h-2 bg-dark-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Analysis Steps */}
          <div className="space-y-3 text-left">
            <AnalysisStep
              icon={<Zap className="w-5 h-5" />}
              title="動画解析"
              description="フレームごとに解析中..."
              active={progress < 40}
              completed={progress >= 40}
            />
            <AnalysisStep
              icon={<Search className="w-5 h-5" />}
              title="人物検出"
              description="選手を識別中..."
              active={progress >= 40 && progress < 70}
              completed={progress >= 70}
            />
            <AnalysisStep
              icon={<Timer className="w-5 h-5" />}
              title="シーン分析"
              description="重要な瞬間を抽出中..."
              active={progress >= 70}
              completed={progress >= 100}
            />
          </div>

          <p className="text-sm text-primary-400 mt-6">
            解析には数分かかる場合があります。このまましばらくお待ちください。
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

function PersonCard({
  person,
  projectId,
}: {
  person: DetectedPerson
  projectId: string
}) {
  const router = useRouter()

  const handleCreateHighlight = () => {
    router.push(`/projects/${projectId}/edit?personId=${person.id}`)
  }

  return (
    <Card className="overflow-hidden hover:border-primary-500/50 transition-colors">
      {/* Thumbnail */}
      <div className="aspect-video bg-dark-700 relative">
        {person.thumbnail_url ? (
          <img
            src={person.thumbnail_url}
            alt={person.person_label}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Play className="w-12 h-12 text-dark-500" />
          </div>
        )}
        <div className="absolute top-2 left-2 bg-primary-500 px-2 py-1 rounded text-sm font-medium">
          {person.person_label}
        </div>
      </div>

      {/* Info */}
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 text-sm text-dark-400">
              <Users className="w-4 h-4" />
              出現回数
            </div>
            <span className="font-semibold">{person.appearance_count}</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 text-sm text-dark-400">
              <Clock className="w-4 h-4" />
              合計時間
            </div>
            <span className="font-semibold">
              {formatDuration(person.total_duration_seconds)}
            </span>
          </div>
        </div>

        <Button onClick={handleCreateHighlight} className="w-full">
          この選手のハイライトを作成
        </Button>
      </CardContent>
    </Card>
  )
}
