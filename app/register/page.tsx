import type { Metadata } from 'next'
import Link from 'next/link'
import { Apple, ArrowLeft, Leaf } from 'lucide-react'
import { AuthForm } from '@/components/auth-form'
import { GAME_NAME } from '@/src/config/gameConfig'

export const metadata: Metadata = {
  title: 'Register',
  description: `Create a player account to save scores, skins, and acorns in ${GAME_NAME}.`,
}

export default function RegisterPage() {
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
        <p className="eyebrow">Join the adventure</p>
        <h1 id="auth-title">Save your forest trail.</h1>
        <p className="auth-intro">
          Create a free account to sync levels, earn achievements, and manage your acorn wallet.
        </p>
        <AuthForm mode="sign-up" gameName={GAME_NAME} redirectTo="/dashboard" />
        <p className="auth-switch">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </section>
      <p className="auth-game-name">{GAME_NAME}</p>
    </main>
  )
}
