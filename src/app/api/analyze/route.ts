import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

// Mock AI analysis - In production, this would call Google Video Intelligence API
async function mockAnalyzeVideo(projectId: string) {
  // Simulate AI processing time
  await new Promise((resolve) => setTimeout(resolve, 3000))

  // Generate mock detected persons
  const mockPersons = [
    {
      person_label: '選手 #7',
      appearance_count: 24,
      total_duration_seconds: 180,
      tracking_data: generateMockTrackingData(24),
    },
    {
      person_label: '選手 #10',
      appearance_count: 31,
      total_duration_seconds: 220,
      tracking_data: generateMockTrackingData(31),
    },
    {
      person_label: '選手 #3',
      appearance_count: 18,
      total_duration_seconds: 150,
      tracking_data: generateMockTrackingData(18),
    },
    {
      person_label: '選手 #15',
      appearance_count: 15,
      total_duration_seconds: 120,
      tracking_data: generateMockTrackingData(15),
    },
  ]

  return mockPersons
}

function generateMockTrackingData(count: number) {
  const segments = []
  let currentTime = 0

  for (let i = 0; i < count; i++) {
    const start = currentTime + Math.random() * 30
    const duration = 3 + Math.random() * 10
    segments.push({
      start_time: start,
      end_time: start + duration,
      bounding_box: {
        x: Math.random() * 0.5 + 0.25,
        y: Math.random() * 0.3 + 0.35,
        width: 0.1 + Math.random() * 0.1,
        height: 0.2 + Math.random() * 0.15,
      },
    })
    currentTime = start + duration
  }

  return segments
}

export async function POST(request: NextRequest) {
  const supabase = createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { projectId } = body

  if (!projectId) {
    return NextResponse.json(
      { error: 'Project ID is required' },
      { status: 400 }
    )
  }

  // Verify project ownership
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  try {
    // Update project status to analyzing
    await (supabase
      .from('projects') as any)
      .update({ status: 'analyzing' })
      .eq('id', projectId)

    // Perform AI analysis (mock for now)
    const detectedPersons = await mockAnalyzeVideo(projectId)

    // Insert detected persons
    for (const person of detectedPersons) {
      await (supabase.from('detected_persons') as any).insert({
        project_id: projectId,
        person_label: person.person_label,
        appearance_count: person.appearance_count,
        total_duration_seconds: person.total_duration_seconds,
        tracking_data: person.tracking_data,
      })
    }

    // Update project status to ready
    await (supabase
      .from('projects') as any)
      .update({
        status: 'ready',
        duration_seconds: 1800, // Mock 30 min video
      })
      .eq('id', projectId)

    return NextResponse.json({
      success: true,
      detected_persons_count: detectedPersons.length,
    })
  } catch (error) {
    console.error('Analysis error:', error)

    // Update project status to error
    await (supabase
      .from('projects') as any)
      .update({ status: 'error' })
      .eq('id', projectId)

    return NextResponse.json(
      { error: 'Analysis failed' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  const supabase = createClient()
  const { searchParams } = new URL(request.url)
  const projectId = searchParams.get('projectId')

  if (!projectId) {
    return NextResponse.json(
      { error: 'Project ID is required' },
      { status: 400 }
    )
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Get project with detected persons
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const { data: persons } = await supabase
    .from('detected_persons')
    .select('*')
    .eq('project_id', projectId)
    .order('appearance_count', { ascending: false })

  return NextResponse.json({
    project,
    detected_persons: persons || [],
  })
}
