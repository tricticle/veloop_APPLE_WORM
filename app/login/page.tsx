import type { Metadata } from 'next'
import Link from 'next/link'
import { Apple, ArrowLeft, Leaf } from 'lucide-react'
import { AuthForm } from '@/components/auth-form'
import { GAME_NAME } from '@/src/config/gameConfig'

export const metadata: Metadata = {
  title: 'Login',
  description: `Sign in to save your progress and acorn wallet in ${GAME_NAME}.`,
}

export default function LoginPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-back-link">
        <ArrowLeft aria-hidden="true" /> Back to the grove
      </Link>
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand-mark">
          <Apple aria-hidden="true" />
          <Leaf aria-hidden="true" />
        </div>
        <p className="eyebrow">Welcome back</p>
        <h1 id="auth-title">Pick up your trail.</h1>
        <p className="auth-intro">
          Sign in to continue your levels, keep your acorns, and save your best runs.
        </p>
        <AuthForm mode="sign-in" gameName={GAME_NAME} redirectTo="/dashboard" />
        <p className="auth-switch">
          New to the grove? <Link href="/register">Create an account</Link>
        </p>
      </section>
      <p className="auth-game-name">{GAME_NAME}</p>
    </main>
  )
}
