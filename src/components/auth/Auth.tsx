import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { CheckSquare } from 'lucide-react'

export function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLogin, setIsLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        alert('Registration successful! Please log in (Login permitted assuming email verification is disabled).')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An error occurred'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen w-screen items-center justify-center bg-[#141413] px-4 py-8 text-[#EDEDEA]">
      <div className="w-full max-w-[380px] bg-[#181816] p-7 rounded-md border border-[#2B2B27]">
        {/* Marka başlığı */}
        <div className="flex items-center gap-2.5 mb-7">
          <div className="w-7 h-7 rounded bg-[#D97706] text-[#141413] flex items-center justify-center shrink-0">
            <CheckSquare size={16} strokeWidth={2.4} />
          </div>
          <span className="font-heading text-[#EDEDEA] font-bold text-base tracking-tight">
            Finish and Click
          </span>
        </div>

        <h1 className="font-heading text-xl font-bold text-[#EDEDEA] mb-1.5 tracking-tight">
          {isLogin ? 'Log into your account' : 'Create a new account'}
        </h1>
        <p className="text-[13px] text-[#8A8A82] mb-6">
          {isLogin
            ? 'Enter your credentials to open your workspaces.'
            : 'Use your email to create a workspace account.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 px-3 py-2.5 bg-[#B8453B]/15 text-[#F2A6A0] text-[13px] rounded border border-[#B8453B]/40"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#A6A69E] mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full text-[13.5px] outline-none border border-[#2B2B27] bg-[#1C1C1A] text-[#EDEDEA] rounded px-3 py-2.5 focus:border-[#D97706] transition-colors placeholder:text-[#6E6E68]"
              placeholder="name@company.com"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#A6A69E] mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full text-[13.5px] outline-none border border-[#2B2B27] bg-[#1C1C1A] text-[#EDEDEA] rounded px-3 py-2.5 focus:border-[#D97706] transition-colors placeholder:text-[#6E6E68]"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D97706] hover:bg-[#C26A05] text-[#141413] font-semibold text-[13.5px] py-2.5 rounded transition-colors mt-1 cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Please wait...' : isLogin ? 'Log In' : 'Sign Up'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#242420] text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin)
              setError(null)
            }}
            className="text-[13px] text-[#A6A69E] hover:text-[#EDEDEA] transition-colors cursor-pointer"
          >
            {isLogin ? "Don't have an account? Sign up now." : 'Already have an account? Log in.'}
          </button>
        </div>
      </div>
    </div>
  )
}
