'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from '@/components/ui/Toast';
import {
  sendSignupOtp,
  verifySignupOtp,
  sendLoginOtp,
  verifyLoginOtpAndSignIn,
  serverLoginAction,
} from '@/lib/actions/auth-otp';

type FormErrors = {
  fullName?: string;
  email?: string;
  password?: string;
  terms?: string;
};

type SignInMethod = 'password' | 'otp';

interface LoginPageClientProps {
  initialMode?: 'signin' | 'signup';
}

function sanitizeRedirectTarget(raw: string | null): string {
  if (!raw) return '/account';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return '/account';
  }
  try {
    const parsed = new URL(trimmed, 'https://angelikafashions.com');
    if (parsed.origin !== 'https://angelikafashions.com') return '/account';
    if (parsed.pathname === '/login' || parsed.pathname === '/register') return '/account';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/account';
  }
}

export function LoginPageClient({ initialMode }: LoginPageClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { signIn, resetPassword } = useAuth();

  const redirectTo = sanitizeRedirectTarget(searchParams.get('redirect'));
  const isLogout = searchParams.get('logout') === 'true';
  const isResetSuccess = searchParams.get('reset_success') === 'true';
  const authErrorParam = searchParams.get('error');
  const paramMode = searchParams.get('mode');

  const [isLogin, setIsLogin] = useState(() => {
    if (initialMode === 'signup') return false;
    if (paramMode === 'signup' || paramMode === 'register') return false;
    return true;
  });
  const [signInMethod, setSignInMethod] = useState<SignInMethod>('password');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() => (searchParams.get('ref') || '').trim().toUpperCase());
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [agreedToTerms, setAgreedToTerms] = useState(true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // OTP state shared cleanly between Signup verification & Passwordless Sign-In
  const [otpStage, setOtpStage] = useState<'none' | 'signup' | 'login'>('none');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const otpInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const paramRef = (searchParams.get('ref') || '').trim().toUpperCase();
    if (paramRef) {
      setReferralCode(paramRef);
      try {
        sessionStorage.setItem('angelika_ref_code', paramRef);
      } catch {
        // Non-fatal
      }
      return;
    }
    try {
      const storedRef = (sessionStorage.getItem('angelika_ref_code') || '').trim().toUpperCase();
      if (storedRef && !referralCode) {
        setReferralCode(storedRef);
      }
    } catch {
      // Non-fatal
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  useEffect(() => {
    if (isLogout) {
      toast.success('You have been signed out safely.');
    }
    if (isResetSuccess) {
      toast.success('Password Updated', 'Please sign in with your new password.');
    }
    if (authErrorParam) {
      setFormBannerError('Authentication could not be completed. Please sign in with your email.');
    }
  }, [isLogout, isResetSuccess, authErrorParam]);

  useEffect(() => {
    if (otpStage !== 'none') {
      otpInputRef.current?.focus();
    }
  }, [otpStage]);

  const switchMode = (nextIsLogin: boolean) => {
    setIsLogin(nextIsLogin);
    setForgotPasswordMode(false);
    setResetSent(false);
    setOtpStage('none');
    setOtpCode('');
    setOtpError('');
    setDevCode(null);
    setErrors({});
    setFormBannerError(null);
  };

  const validateForm = () => {
    const newErrors: FormErrors = {};
    const cleanEmail = email.trim();

    if (!isLogin && !forgotPasswordMode && !fullName.trim()) {
      newErrors.fullName = 'Please enter your full name';
    }

    if (!cleanEmail) {
      newErrors.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      newErrors.email = 'Please enter a valid email address';
    }

    const needsPassword = !forgotPasswordMode && (!isLogin || signInMethod === 'password');
    if (needsPassword) {
      const minLen = isLogin ? 6 : 8;
      if (!password) {
        newErrors.password = 'Password is required';
      } else if (password.length < minLen) {
        newErrors.password = `Password must be at least ${minLen} characters`;
      }
    }

    if (!isLogin && !forgotPasswordMode && !agreedToTerms) {
      newErrors.terms = 'Please accept the Terms & Privacy Policy to create an account';
    }

    setErrors(newErrors);

    if (newErrors.fullName) fullNameRef.current?.focus();
    else if (newErrors.email) emailRef.current?.focus();
    else if (newErrors.password) passwordRef.current?.focus();

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormBannerError(null);
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();

      if (forgotPasswordMode) {
        const { error } = await resetPassword(cleanEmail);
        if (error) {
          setFormBannerError(error.message);
          toast.error('Password Reset Failed', error.message);
        } else {
          setResetSent(true);
          toast.success('Check Your Email', 'Password reset instructions have been sent.');
        }
        return;
      }

      if (isLogin) {
        // Passwordless 6-digit Email OTP Sign-In
        if (signInMethod === 'otp') {
          const otpRes = await sendLoginOtp(cleanEmail);
          if (!otpRes.success) {
            setFormBannerError(otpRes.message);
            toast.error('Sign-In Code Notice', otpRes.message);
            return;
          }
          setOtpStage('login');
          setOtpCode('');
          setOtpError('');
          setDevCode(otpRes.devCode || null);
          setCooldown(30);
          toast.success('Sign-In Code Sent', otpRes.message);
          return;
        }

        // Standard Email & Password Sign-In with edge server action fallback
        let signInSuccess = false;
        try {
          const signInPromise = signIn(cleanEmail, password);
          const timeoutPromise = new Promise<{ error: Error }>((_, reject) =>
            setTimeout(() => reject(new Error('Sign-in request timed out.')), 7000)
          );

          const { error } = await Promise.race([signInPromise, timeoutPromise]);
          if (!error) {
            signInSuccess = true;
          } else {
            const msg = error.message.toLowerCase();
            if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
              const friendly =
                'Incorrect email or password. If you first ordered via Checkout OTP, switch to "Email Code" above to sign in instantly.';
              setFormBannerError(friendly);
              toast.error('Invalid Credentials', friendly);
              return;
            }
            console.warn('Client signIn error, trying serverLoginAction fallback:', error.message);
          }
        } catch (fetchErr) {
          console.warn('Client signIn threw, trying serverLoginAction fallback:', fetchErr);
        }

        if (!signInSuccess) {
          const serverRes = await serverLoginAction(cleanEmail, password);
          if (!serverRes.success) {
            const msg = (serverRes.error || '').toLowerCase();
            const friendly =
              msg.includes('invalid login credentials') || msg.includes('invalid credentials')
                ? 'Incorrect email or password. Or switch to "Email Code" above for instant passwordless sign-in.'
                : serverRes.error || 'Authentication failed. Please try again.';
            setFormBannerError(friendly);
            toast.error('Sign In Failed', friendly);
            return;
          }
        }

        toast.success('Welcome Back!', 'Signing you into Angelika Fashions...');
        window.location.href = redirectTo;
        return;
      }

      // Create Account: Send 6-Digit Email Verification Code
      const otpRes = await sendSignupOtp(
        cleanEmail,
        fullName.trim(),
        referralCode.trim() || undefined
      );
      if (!otpRes.success) {
        setFormBannerError(otpRes.message);
        toast.error('Registration Notice', otpRes.message);
        return;
      }

      setOtpStage('signup');
      setOtpCode('');
      setOtpError('');
      setDevCode(otpRes.devCode || null);
      setCooldown(30);
      toast.success('Verification Code Sent', otpRes.message);
    } catch (err: any) {
      const msg = err?.message || 'Something went wrong. Please try again.';
      setFormBannerError(msg);
      toast.error('Unexpected Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otpCode.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 6) {
      setOtpError('Please enter the 6-digit verification code.');
      otpInputRef.current?.focus();
      return;
    }

    setOtpError('');
    setIsSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();

      if (otpStage === 'login') {
        const res = await verifyLoginOtpAndSignIn({ email: cleanEmail, otp: cleanOtp });
        if (!res.success) {
          setOtpError(res.message);
          toast.error('Verification Failed', res.message);
          return;
        }
        toast.success('Signed In!', res.message);
        window.location.href = redirectTo;
        return;
      }

      const res = await verifySignupOtp({
        email: cleanEmail,
        otp: cleanOtp,
        password,
        fullName: fullName.trim(),
        referralCode: referralCode.trim() || undefined,
      });

      if (!res.success) {
        setOtpError(res.message);
        toast.error('Verification Error', res.message);
        return;
      }

      try {
        sessionStorage.removeItem('angelika_ref_code');
      } catch {
        // Non-fatal
      }

      const welcomeMsg =
        res.signupPointsAwarded && res.signupPointsAwarded > 0
          ? `Welcome ${fullName.trim() || 'to Angelika Fashions'}! +${res.signupPointsAwarded} welcome points credited.`
          : `Welcome ${fullName.trim() || 'to Angelika Fashions'}!`;
      toast.success('Account Verified!', welcomeMsg);

      const { error: signInErr } = await signIn(cleanEmail, password);
      if (signInErr) {
        const fallback = await serverLoginAction(cleanEmail, password);
        if (fallback.success) {
          window.location.href = redirectTo;
          return;
        }
        toast.success('Registration Complete', 'Please sign in with your email and password.');
        switchMode(true);
      } else {
        router.refresh();
        window.location.href = redirectTo;
      }
    } catch (err: any) {
      setOtpError(err?.message || 'Verification failed. Please try again.');
      toast.error('Unexpected Error', err?.message || 'Verification failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || isSubmitting) return;
    setIsSubmitting(true);
    setOtpError('');
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res =
        otpStage === 'login'
          ? await sendLoginOtp(cleanEmail)
          : await sendSignupOtp(cleanEmail, fullName.trim(), referralCode.trim() || undefined);

      if (res.success) {
        setDevCode(res.devCode || null);
        setCooldown(30);
        toast.success('New Code Sent', res.message);
      } else {
        setOtpError(res.message);
        toast.error('Could Not Resend', res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass =
    'w-full min-h-[46px] rounded-[4px] bg-[#F7F5F2] px-3.5 py-2.5 text-sm text-[#1A1A1A] placeholder:text-[#9A9186] border transition-colors focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1A1A1A] focus-visible:ring-2 focus-visible:ring-[#C9A84C]/35 disabled:opacity-60';

  const headingTitle =
    otpStage === 'login'
      ? 'Enter Sign-In Code'
      : otpStage === 'signup'
        ? 'Verify Email'
        : forgotPasswordMode
          ? 'Reset Password'
          : isLogin
            ? 'Sign In'
            : 'Create Account';

  return (
    <div className="relative min-h-screen min-h-dvh w-full bg-[#4A2B15] text-[#1A1A1A] flex flex-col overflow-x-hidden">
      {/* Crisp Full-Bleed Editorial Studio Background — Zero Blur */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/auth-editorial-couture.jpg"
          alt=""
          fetchPriority="high"
          decoding="sync"
          className="h-full w-full object-cover object-[76%_top] lg:object-center"
        />
        {/* Subtle top-edge gradient solely for top link legibility, leaving model completely sharp */}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent" />
      </div>

      {/* Minimal Floating Editorial Top Bar */}
      <header className="relative z-20 w-full px-5 sm:px-8 pt-5 pb-2 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FAF8F5]/95 hover:text-[#FFFFFF] transition-colors drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to Store</span>
        </Link>

        <Link
          href="/contact"
          className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#FAF8F5]/90 hover:text-[#FFFFFF] transition-colors drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        >
          Need Help?
        </Link>
      </header>

      {/* Centered on Mobile, Cleanly Framed in Open Studio Space on Desktop Beside Model */}
      <main className="relative z-10 flex-1 flex items-center justify-center lg:justify-start lg:pl-[10%] xl:pl-[14%] 2xl:pl-[18%] px-4 py-6 sm:py-10">
        <div className="w-full max-w-[416px]">
          <div className="bg-[#FFFFFF] rounded-[4px] shadow-[0_24px_64px_rgba(0,0,0,0.32)] px-7 py-8 sm:px-10 sm:py-10">
            {/* Centered Original Angelika Fashions Logo */}
            <div className="flex flex-col items-center text-center mb-5">
              <Link
                href="/"
                aria-label="Angelika Fashions Home"
                className="group inline-flex flex-col items-center focus:outline-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/curtain-logo-light.webp"
                  alt="Angelika Fashions"
                  width={132}
                  height={102}
                  decoding="sync"
                  className="h-16 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                />
              </Link>

              <h1
                id="auth-form-heading"
                className="mt-3 font-display text-[26px] sm:text-[30px] font-normal tracking-[-0.01em] text-[#1A1A1A] leading-tight"
              >
                {headingTitle}
              </h1>

              {(otpStage !== 'none' || forgotPasswordMode) && (
                <p className="mt-1.5 text-xs text-[#6B6257] leading-relaxed">
                  {otpStage !== 'none'
                    ? `We sent a 6-digit code to ${email.trim().toLowerCase()}`
                    : 'Enter your email and we will send reset instructions'}
                </p>
              )}
            </div>

            <div className="h-px w-full bg-[#ECE7DF] mb-6" aria-hidden="true" />

            {/* Inline Banner Error */}
            {formBannerError && (
              <div
                role="alert"
                aria-live="assertive"
                className="mb-4 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#991B1B] flex items-start gap-2 leading-relaxed"
              >
                <span className="font-bold shrink-0" aria-hidden="true">!</span>
                <span>{formBannerError}</span>
              </div>
            )}

            {/* OTP Verification View (Signup or Passwordless Sign-In) */}
            {otpStage !== 'none' ? (
              <form
                onSubmit={handleVerifyOtp}
                aria-labelledby="auth-form-heading"
                className="space-y-4"
                noValidate
              >
                {devCode && (
                  <div className="rounded-[4px] bg-[#FFFBEB] border border-[#FDE68A] p-3 text-xs text-[#92400E]">
                    <span className="font-semibold block mb-0.5">Development Preview Code:</span>
                    <strong className="font-mono text-base tracking-[0.25em] text-[#78350F]">
                      {devCode}
                    </strong>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-otp-code"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] mb-2 text-center"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    ref={otpInputRef}
                    id="auth-otp-code"
                    name="one-time-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    enterKeyHint="done"
                    maxLength={6}
                    placeholder="000000"
                    required
                    value={otpCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOtpCode(val);
                      if (otpError) setOtpError('');
                    }}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(otpError)}
                    aria-describedby={otpError ? 'auth-otp-error' : undefined}
                    className={`w-full min-h-[52px] text-center tracking-[0.45em] text-2xl font-bold font-mono rounded-[4px] bg-[#F7F5F2] text-[#1A1A1A] placeholder:text-[#C4BBB0] border px-4 py-3 focus:outline-none focus:bg-[#FFFFFF] focus:border-[#1A1A1A] transition-colors ${
                      otpError ? 'border-[#DC2626]' : 'border-[#E6E0D6]'
                    }`}
                  />
                  {otpError && (
                    <p
                      id="auth-otp-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#B91C1C] text-center font-medium"
                    >
                      {otpError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] rounded-full bg-[#1A1A1A] hover:bg-[#2E2924] text-[#FFFFFF] text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {isSubmitting
                    ? 'Verifying...'
                    : otpStage === 'login'
                      ? 'Verify & Sign In'
                      : 'Verify & Create Account'}
                </button>

                <div className="flex items-center justify-between text-xs pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStage('none');
                      setOtpCode('');
                      setOtpError('');
                    }}
                    className="text-[#5C5349] hover:text-[#1A1A1A] underline underline-offset-4 cursor-pointer"
                  >
                    &larr; Change email
                  </button>

                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={cooldown > 0 || isSubmitting}
                    className="font-semibold text-[#74590E] hover:text-[#554008] disabled:opacity-45 cursor-pointer"
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Minimal Segmented Method Switcher for Sign In (Password vs Instant Email OTP) */}
                {isLogin && !forgotPasswordMode && (
                  <div
                    className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#F3EFEA] mb-5"
                    role="group"
                    aria-label="Sign in method"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSignInMethod('password');
                        setErrors({});
                        setFormBannerError(null);
                      }}
                      className={`min-h-[34px] rounded-full text-[11px] font-semibold uppercase tracking-[0.1em] transition-all cursor-pointer ${
                        signInMethod === 'password'
                          ? 'bg-[#FFFFFF] text-[#1A1A1A] shadow-xs'
                          : 'text-[#6B6257] hover:text-[#1A1A1A]'
                      }`}
                    >
                      Password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSignInMethod('otp');
                        setErrors({});
                        setFormBannerError(null);
                      }}
                      className={`min-h-[34px] rounded-full text-[11px] font-semibold uppercase tracking-[0.1em] transition-all cursor-pointer ${
                        signInMethod === 'otp'
                          ? 'bg-[#FFFFFF] text-[#1A1A1A] shadow-xs'
                          : 'text-[#6B6257] hover:text-[#1A1A1A]'
                      }`}
                    >
                      Email OTP
                    </button>
                  </div>
                )}

                {/* Primary Auth Form */}
                <form
                  method="POST"
                  onSubmit={handleSubmit}
                  aria-labelledby="auth-form-heading"
                  className="space-y-4"
                  noValidate
                >
                  {!isLogin && !forgotPasswordMode && (
                    <div>
                      <label
                        htmlFor="auth-full-name"
                        className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] mb-1.5"
                      >
                        Full Name <span aria-hidden="true">*</span>
                      </label>
                      <input
                        ref={fullNameRef}
                        id="auth-full-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        placeholder="Priya Sharma"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
                        }}
                        disabled={isSubmitting}
                        aria-invalid={Boolean(errors.fullName)}
                        aria-describedby={errors.fullName ? 'auth-full-name-error' : undefined}
                        className={`${inputBaseClass} ${
                          errors.fullName ? 'border-[#DC2626]' : 'border-[#E6E0D6]'
                        }`}
                      />
                      {errors.fullName && (
                        <p id="auth-full-name-error" role="alert" className="mt-1 text-xs text-[#B91C1C]">
                          {errors.fullName}
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] mb-1.5"
                    >
                      Email Address <span aria-hidden="true">*</span>
                    </label>
                    <input
                      ref={emailRef}
                      id="auth-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint={forgotPasswordMode || (isLogin && signInMethod === 'otp') ? 'done' : 'next'}
                      required
                      placeholder="client@angelikafashions.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                      }}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? 'auth-email-error' : undefined}
                      className={`${inputBaseClass} ${
                        errors.email ? 'border-[#DC2626]' : 'border-[#E6E0D6]'
                      }`}
                    />
                    {errors.email && (
                      <p id="auth-email-error" role="alert" className="mt-1 text-xs text-[#B91C1C]">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  {!forgotPasswordMode && (!isLogin || signInMethod === 'password') && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-password"
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4A433B]"
                        >
                          Password <span aria-hidden="true">*</span>
                        </label>
                        {isLogin && (
                          <Link
                            href={`/auth/reset-password${email ? `?email=${encodeURIComponent(email.trim())}` : ''}`}
                            className="text-[11px] font-medium text-[#74590E] hover:underline"
                          >
                            Forgot password?
                          </Link>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          ref={passwordRef}
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={isLogin ? 'current-password' : 'new-password'}
                          enterKeyHint="done"
                          minLength={isLogin ? 6 : 8}
                          required
                          placeholder={isLogin ? 'Enter your password' : 'Create a password (8+ chars)'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          disabled={isSubmitting}
                          aria-invalid={Boolean(errors.password)}
                          aria-describedby={
                            errors.password
                              ? 'auth-password-error'
                              : !isLogin
                                ? 'auth-password-hint'
                                : undefined
                          }
                          className={`${inputBaseClass} pr-11 ${
                            errors.password ? 'border-[#DC2626]' : 'border-[#E6E0D6]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-pressed={showPassword}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded text-[#6B6257] hover:text-[#1A1A1A] transition-colors cursor-pointer"
                        >
                          {showPassword ? (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          )}
                        </button>
                      </div>
                      {errors.password ? (
                        <p id="auth-password-error" role="alert" className="mt-1 text-xs text-[#B91C1C]">
                          {errors.password}
                        </p>
                      ) : !isLogin ? (
                        <p id="auth-password-hint" className="mt-1 text-[11px] text-[#7A7167]">
                          Minimum 8 characters.
                        </p>
                      ) : null}
                    </div>
                  )}

                  {/* Keep signed in checkbox for Sign In */}
                  {isLogin && !forgotPasswordMode && (
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <label
                        htmlFor="remember-me"
                        className="inline-flex items-center gap-2 text-[#5C5349] cursor-pointer select-none"
                      >
                        <input
                          id="remember-me"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-[#B8AEA0] accent-[#1A1A1A] cursor-pointer"
                        />
                        <span>Keep me signed in</span>
                      </label>
                    </div>
                  )}

                  {/* Reset Sent Confirmation */}
                  {forgotPasswordMode && resetSent && (
                    <div
                      role="status"
                      className="rounded-[4px] bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46]"
                    >
                      If an account exists for <strong>{email}</strong>, password reset instructions have been sent.
                    </div>
                  )}

                  {/* Optional Referral Code in Create Account */}
                  {!isLogin && !forgotPasswordMode && (
                    <div>
                      <label
                        htmlFor="auth-referral-code"
                        className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4A433B] mb-1.5"
                      >
                        Referral Code <span className="text-[#8A8073] font-normal">(Optional)</span>
                      </label>
                      <input
                        id="auth-referral-code"
                        name="referralCode"
                        type="text"
                        autoCapitalize="characters"
                        placeholder="e.g. REF-1A2B3C4D"
                        value={referralCode}
                        onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                        disabled={isSubmitting}
                        className={`${inputBaseClass} font-mono uppercase tracking-wider border-[#E6E0D6]`}
                      />
                    </div>
                  )}

                  {/* Terms Agreement in Create Account */}
                  {!isLogin && !forgotPasswordMode && (
                    <div>
                      <label
                        htmlFor="terms"
                        className="flex items-start gap-2.5 text-xs text-[#5C5349] cursor-pointer leading-relaxed"
                      >
                        <input
                          id="terms"
                          type="checkbox"
                          checked={agreedToTerms}
                          onChange={(e) => {
                            setAgreedToTerms(e.target.checked);
                            if (errors.terms) setErrors((prev) => ({ ...prev, terms: '' }));
                          }}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-[#B8AEA0] accent-[#1A1A1A] cursor-pointer shrink-0"
                        />
                        <span>
                          I agree to the{' '}
                          <Link href="/terms" target="_blank" className="text-[#1A1A1A] underline underline-offset-2 font-medium">
                            Terms &amp; Conditions
                          </Link>{' '}
                          and{' '}
                          <Link href="/privacy" target="_blank" className="text-[#1A1A1A] underline underline-offset-2 font-medium">
                            Privacy Policy
                          </Link>
                        </span>
                      </label>
                      {errors.terms && (
                        <p className="mt-1 text-xs text-[#B91C1C]" role="alert">
                          {errors.terms}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Primary Pill CTA — Matches Luxury Reference */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-h-[46px] mt-1 rounded-full bg-[#1A1A1A] hover:bg-[#2E2924] active:bg-[#0D0B09] text-[#FFFFFF] text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-wait flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-[#C9A84C] animate-spin" aria-hidden="true" />
                        <span>Please wait...</span>
                      </>
                    ) : forgotPasswordMode ? (
                      'Send Reset Link'
                    ) : isLogin ? (
                      signInMethod === 'otp' ? 'Login with OTP' : 'Sign In'
                    ) : (
                      'Create Account'
                    )}
                  </button>

                  {forgotPasswordMode && (
                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotPasswordMode(false);
                          setResetSent(false);
                          setErrors({});
                        }}
                        className="text-xs font-medium text-[#5C5349] hover:text-[#1A1A1A] underline underline-offset-4 cursor-pointer"
                      >
                        &larr; Back to Sign In
                      </button>
                    </div>
                  )}
                </form>

                {/* Clean Reference-Style Mode Switcher Footer */}
                {!forgotPasswordMode && (
                  <div className="mt-6 pt-5 border-t border-[#ECE7DF] text-center">
                    <p className="text-xs text-[#6B6257]">
                      {isLogin ? 'New to ANGELIKA FASHIONS?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode(!isLogin)}
                        className="font-semibold uppercase tracking-[0.08em] text-[#1A1A1A] underline underline-offset-4 hover:text-[#74590E] transition-colors cursor-pointer"
                      >
                        {isLogin ? 'Create Account' : 'Sign In'}
                      </button>
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
