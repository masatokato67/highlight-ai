'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { Upload, Clock, CheckCircle, AlertCircle, Play, Trash2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/client'
import { formatDate, formatDuration } from '@/lib/utils'
import type { Project } from '@/types/database'

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [deleting, setDeleting] = useState(false)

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

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    try {
      const res = await fetch(`/api/projects/${deleteTarget.id}`, {
        method: 'DELETE',
      })

      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      }
    } catch (err) {
      console.error('Delete error:', err)
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }, [deleteTarget])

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
            <ProjectCard
              key={project.id}
              project={project}
              onDelete={() => setDeleteTarget(project)}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !deleting && setDeleteTarget(null)}
          />
          <div className="relative bg-dark-800 border border-dark-600 rounded-xl p-6 max-w-sm w-full mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-500/10 rounded-full flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <h3 className="text-lg font-semibold">プロジェクトを削除</h3>
            </div>
            <p className="text-dark-300 mb-2">
              <span className="font-medium text-white">{deleteTarget.title}</span>
              {' '}を削除しますか？
            </p>
            <p className="text-sm text-dark-400 mb-6">
              動画データや解析結果も含め、すべてのデータが削除されます。この操作は取り消せません。
            </p>
            <div className="flex gap-3 justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                キャンセル
              </Button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    削除中...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    削除する
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ProjectCard({
  project,
  onDelete,
}: {
  project: Project
  onDelete: () => void
}) {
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
    <div className="relative group">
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
      {/* Delete Button */}
      <button
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onDelete()
        }}
        className="absolute top-2 right-2 p-2 bg-black/60 hover:bg-red-600 rounded-lg opacity-0 group-hover:opacity-100 transition-all z-10"
        title="削除"
      >
        <Trash2 className="w-4 h-4 text-white" />
      </button>
    </div>
  )
}
