'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Upload, Clock, CheckCircle, AlertCircle, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/client'
import { formatDate, formatDuration } from '@/lib/utils'
import type { Project } from '@/types/database'

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchProjects = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false })

      if (data) {
        setProjects(data)
      }
      setLoading(false)
    }

    fetchProjects()
  }, [])

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">プロジェクト</h1>
          <p className="text-dark-400 mt-1">動画のアップロードと管理</p>
        </div>
        <Link href="/upload">
          <Button className="gap-2">
            <Upload className="w-4 h-4" />
            新規プロジェクト
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <div className="aspect-video bg-dark-700" />
              <div className="p-4 space-y-3">
                <div className="h-5 bg-dark-700 rounded w-3/4" />
                <div className="h-4 bg-dark-700 rounded w-1/2" />
              </div>
            </Card>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card className="p-12 text-center">
          <Upload className="w-16 h-16 text-dark-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">プロジェクトがありません</h2>
          <p className="text-dark-400 mb-6">
            動画をアップロードして、ハイライトを作成しましょう
          </p>
          <Link href="/upload">
            <Button>動画をアップロード</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  )
}

function ProjectCard({ project }: { project: Project }) {
  const statusConfig = {
    uploading: {
      icon: <Clock className="w-4 h-4" />,
      label: 'アップロード中',
      color: 'text-yellow-500',
    },
    analyzing: {
      icon: <Clock className="w-4 h-4 animate-spin" />,
      label: '解析中',
      color: 'text-blue-500',
    },
    ready: {
      icon: <CheckCircle className="w-4 h-4" />,
      label: '準備完了',
      color: 'text-primary-500',
    },
    error: {
      icon: <AlertCircle className="w-4 h-4" />,
      label: 'エラー',
      color: 'text-red-500',
    },
  }

  const status = statusConfig[project.status]

  return (
    <Link href={`/projects/${project.id}`}>
      <Card className="hover:border-primary-500/50 transition-colors cursor-pointer">
        <div className="aspect-video bg-dark-700 relative">
          {project.thumbnail_url ? (
            <img
              src={project.thumbnail_url}
              alt={project.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Play className="w-12 h-12 text-dark-500" />
            </div>
          )}
          {project.duration_seconds && (
            <div className="absolute bottom-2 right-2 bg-black/70 px-2 py-1 rounded text-sm">
              {formatDuration(project.duration_seconds)}
            </div>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between">
            <h3 className="font-semibold truncate flex-1">{project.title}</h3>
            <span className={`flex items-center gap-1 text-sm ${status.color}`}>
              {status.icon}
              {status.label}
            </span>
          </div>
          <p className="text-sm text-dark-400 mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formatDate(project.created_at)}
          </p>
        </div>
      </Card>
    </Link>
  )
}
