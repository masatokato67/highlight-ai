import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const projectId = params.id

  // Verify the project belongs to the current user
  const { data: project, error: fetchError } = await (supabase
    .from('projects') as any)
    .select('id, user_id, original_video_url')
    .eq('id', projectId)
    .single()

  if (fetchError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  if (project.user_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Delete related records (highlights, detected_persons)
  await (supabase.from('highlights') as any).delete().eq('project_id', projectId)
  await (supabase.from('detected_persons') as any).delete().eq('project_id', projectId)

  // Delete video files from storage if they exist
  if (project.original_video_url) {
    try {
      const url = new URL(project.original_video_url)
      const pathMatch = url.pathname.match(/\/storage\/v1\/object\/public\/videos\/(.+)/)
      if (pathMatch) {
        await supabase.storage.from('videos').remove([pathMatch[1]])
      }
    } catch {
      // Storage cleanup is best-effort
    }
  }

  // Delete the project itself
  const { error: deleteError } = await (supabase
    .from('projects') as any)
    .delete()
    .eq('id', projectId)

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
