import Link from 'next/link'
import { Play, Upload, Users, Sparkles, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/ui/logo'

export default function LandingPage() {
  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-dark-950/80 backdrop-blur-sm border-b border-dark-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Logo />
            <Link href="/login">
              <Button variant="outline" size="sm">
                ログイン
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold mb-6">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-primary-600">
              あなたのベストプレーを
            </span>
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-primary-600">
              1分で抽出
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-dark-300 mb-8 max-w-2xl mx-auto">
            AIがフットサル・サッカーの試合動画を自動解析。
            <br />
            特定選手のハイライトを自動生成します。
          </p>
          <Link href="/signup">
            <Button size="lg" className="gap-2">
              無料で始める
              <Sparkles className="w-5 h-5" />
            </Button>
          </Link>
        </div>

        {/* Hero Image Placeholder */}
        <div className="max-w-4xl mx-auto mt-16">
          <div className="aspect-video bg-dark-800 rounded-2xl border border-dark-700 flex items-center justify-center overflow-hidden">
            <div className="text-center p-8">
              <Play className="w-20 h-20 text-primary-500 mx-auto mb-4" />
              <p className="text-dark-400">デモ動画プレビュー</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-4 bg-dark-900/50">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">主な機能</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <FeatureCard
              icon={<Upload className="w-8 h-8" />}
              title="簡単アップロード"
              description="試合動画をドラッグ&ドロップするだけ。数秒で解析開始。"
            />
            <FeatureCard
              icon={<Users className="w-8 h-8" />}
              title="AI人物追跡"
              description="動画から選手を自動検出。特定の人物だけをフォーカス。"
            />
            <FeatureCard
              icon={<Sparkles className="w-8 h-8" />}
              title="自動ハイライト"
              description="重要なシーンを自動抽出。BGMやエフェクトも追加可能。"
            />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">使い方</h2>
          <div className="space-y-6">
            <StepCard
              number={1}
              title="動画をアップロード"
              description="フットサルやサッカーの試合動画をアップロードします。"
            />
            <StepCard
              number={2}
              title="AIが自動解析"
              description="AIが動画を解析し、出場選手を自動検出します。"
            />
            <StepCard
              number={3}
              title="選手を選択"
              description="ハイライトを作成したい選手を選びます。"
            />
            <StepCard
              number={4}
              title="編集＆書き出し"
              description="自動生成されたハイライトを確認・編集して、SNSへシェア。"
            />
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="py-20 px-4 bg-dark-900/50">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">料金プラン</h2>
          <div className="grid md:grid-cols-2 gap-8">
            <PricingCard
              title="無料プラン"
              price="¥0"
              period="/月"
              features={[
                '月3本まで動画アップロード',
                '720p書き出し',
                '基本的な編集機能',
              ]}
            />
            <PricingCard
              title="プレミアムプラン"
              price="¥980"
              period="/月"
              features={[
                '無制限アップロード',
                '4K書き出し',
                '高度な編集機能',
                '優先サポート',
              ]}
              highlighted
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-4 border-t border-dark-800">
        <div className="max-w-6xl mx-auto text-center text-dark-400">
          <p>&copy; 2026 HighlightAI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode
  title: string
  description: string
}) {
  return (
    <div className="bg-dark-800/50 border border-dark-700 rounded-xl p-6 text-center">
      <div className="w-16 h-16 bg-dark-700 rounded-xl flex items-center justify-center mx-auto mb-4 text-primary-500">
        {icon}
      </div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-dark-400">{description}</p>
    </div>
  )
}

function StepCard({
  number,
  title,
  description,
}: {
  number: number
  title: string
  description: string
}) {
  return (
    <div className="flex gap-4 items-start bg-dark-800/30 border border-dark-700 rounded-xl p-6">
      <div className="w-10 h-10 bg-primary-500 rounded-full flex items-center justify-center flex-shrink-0 font-bold">
        {number}
      </div>
      <div>
        <h3 className="text-lg font-semibold mb-1">{title}</h3>
        <p className="text-dark-400">{description}</p>
      </div>
    </div>
  )
}

function PricingCard({
  title,
  price,
  period,
  features,
  highlighted = false,
}: {
  title: string
  price: string
  period: string
  features: string[]
  highlighted?: boolean
}) {
  return (
    <div
      className={`rounded-xl p-6 ${
        highlighted
          ? 'bg-primary-500/10 border-2 border-primary-500'
          : 'bg-dark-800/50 border border-dark-700'
      }`}
    >
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <div className="mb-6">
        <span className="text-4xl font-bold">{price}</span>
        <span className="text-dark-400">{period}</span>
      </div>
      <ul className="space-y-3">
        {features.map((feature, index) => (
          <li key={index} className="flex items-center gap-2">
            <Check className="w-5 h-5 text-primary-500 flex-shrink-0" />
            <span className="text-dark-300">{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
