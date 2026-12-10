import React, { useState } from 'react';
import {
  Lock,
  User as UserIcon,
  KeyRound,
  ShieldCheck,
  Building2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBrand } from '../../context/BrandContext';
import { useLanguage } from '../../context/LanguageContext';
import { posDb } from '../../services/db';
import { BrandLogo } from '../common/BrandLogo';
import { firebaseAuthService } from '../../services/firebase/authService';

interface LoginScreenProps {
  onLoginSuccess: () => void;
  onOpenWizard: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess, onOpenWizard }) => {
  const { login, loginWithGoogle, currentBranch } = useAuth();
  const { profile } = useBrand();
  const { lang, toggleLang, t } = useLanguage();

  const [inputVal, setInputVal] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pin' | 'userpass'>('pin');
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMessage(null);
    try {
      const res = await firebaseAuthService.signInWithGoogle();
      if (res.success && res.user) {
        loginWithGoogle(res.user);
        onLoginSuccess();
      } else {
        setErrorMessage(res.error || t('تعذر تسجيل الدخول بواسطة Google', 'Google sign-in failed'));
      }
    } catch (e: any) {
      setErrorMessage(e?.message || 'Firebase Auth error');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const allUsers = posDb.getUsers().filter((u) => u.active);

  const handlePinDigit = (digit: string) => {
    if (inputVal.length < 6) {
      const next = inputVal + digit;
      setInputVal(next);
      setErrorMessage(null);
      if (next.length === 4) {
        setTimeout(() => submitCredential(next), 80);
      }
    }
  };

  const submitCredential = (cred: string, pass?: string) => {
    const res = login(cred, pass);
    if (res.success) {
      onLoginSuccess();
    } else {
      setErrorMessage(res.message || t('رمز PIN أو بيانات الدخول غير صحيحة', 'Invalid PIN or credentials'));
      setInputVal('');
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'pin') submitCredential(inputVal);
    else submitCredential(username, password);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F8F5F0] flex items-center justify-center p-4 text-[#231610]"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="absolute inset-0 opacity-25 bg-[radial-gradient(#8B1E1E_1px,transparent_1px)] [background-size:26px_26px] pointer-events-none" />

      <div className="bg-white rounded-2xl shadow-xl border border-[#E8DFD5] max-w-4xl w-full flex flex-col md:flex-row overflow-hidden relative z-10">
        {/* Identity Column — Rich Burgundy */}
        <div className="w-full md:w-5/12 bg-gradient-to-b from-[#8B1E1E] via-[#6E1414] to-[#4A0E0E] p-8 text-white flex flex-col justify-between items-center text-center relative overflow-hidden">
          <div className="w-full flex justify-between items-center">
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/90 bg-black/25 px-2.5 py-1 rounded border border-white/20">
              Cloud + Offline POS
            </span>
            <button
              type="button"
              onClick={toggleLang}
              className="text-[11px] font-bold px-2.5 py-1 rounded bg-white/15 border border-white/25 text-white hover:bg-white/25 transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'AR'}
            </button>
          </div>

          <div className="space-y-3 py-4">
            <div className="p-4 bg-white rounded-2xl inline-flex flex-col items-center justify-center shadow-lg border border-[#E8DFD5]">
              <BrandLogo
                size="lg"
                variant="full"
                customName={profile?.name}
                customLogoUrl={profile?.useOfficialLogo ? undefined : profile?.logoUrl}
              />
            </div>
            <div>
              <h1 className="text-xl font-black text-white">{profile?.name || 'مشويات الباشا'}</h1>
              <p className="text-xs text-white/80 mt-0.5">
                {profile?.slogan || 'مشويات الباشا ... انت الباشا'}
              </p>
            </div>
          </div>

          <div className="w-full space-y-2.5 text-xs">
            <div className="bg-black/25 p-3 rounded-xl border border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-white/80">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#FCD34D]" />
                  <span>{t('الفرع النشط:', 'Active Branch:')}</span>
                </span>
                <span className="font-bold text-white">{currentBranch?.name || 'الفرع الرئيسي'}</span>
              </div>
              <div className="flex items-center justify-between text-white/80">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#FCD34D]" />
                  <span>{t('الوصول الافتراضي:', 'Quick Access PINs:')}</span>
                </span>
                <span className="font-num text-[11px] text-[#FDE68A]">Owner 9999 | Admin 1234</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenWizard}
              className="text-[11px] text-[#FDE68A] hover:text-white flex items-center justify-center gap-1.5 w-full py-1 underline underline-offset-4 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('معالج الإعداد الأولي (Setup Wizard)', 'Open Setup Wizard')}</span>
            </button>
          </div>
        </div>

        {/* Auth Form Column — Pure White */}
        <div className="w-full md:w-7/12 p-8 flex flex-col justify-between bg-white">
          <div>
            <div className="flex items-center justify-between border-b border-[#E8DFD5] pb-3 mb-5">
              <div>
                <h2 className="text-lg font-black text-[#231610]">
                  {t('تسجيل الدخول إلى المنظومة', 'Sign In to EL BASHA POS')}
                </h2>
                <p className="text-xs text-[#7A6455]">
                  {t('أدخل رمز PIN أو اسم المستخدم للعمل أونلاين أو أوفلاين', 'Enter PIN or credentials for Cloud + Offline POS')}
                </p>
              </div>

              <div className="flex bg-[#F8F5F0] p-1 rounded-xl border border-[#E8DFD5] text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('pin');
                    setErrorMessage(null);
                  }}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    activeTab === 'pin' ? 'bg-[#8B1E1E] text-white' : 'text-[#7A6455] hover:text-[#231610]'
                  }`}
                >
                  PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('userpass');
                    setErrorMessage(null);
                  }}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    activeTab === 'userpass' ? 'bg-[#8B1E1E] text-white' : 'text-[#7A6455] hover:text-[#231610]'
                  }`}
                >
                  {t('كلمة المرور', 'Password')}
                </button>
              </div>
            </div>

            {/* Active Users Strip */}
            <div className="mb-4">
              <div className="text-[11px] font-bold text-[#7A6455] mb-1.5 flex items-center justify-between">
                <span>{t('المستخدمون النشطون:', 'Active Accounts:')}</span>
                <span className="text-[#8B1E1E]">({allUsers.length})</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {allUsers.map((u) => {
                  const isSelected = activeTab === 'userpass' && username === u.username;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setUsername(u.username);
                        if (activeTab === 'pin') setInputVal('');
                        setErrorMessage(null);
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-all shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#8B1E1E] text-white border-[#8B1E1E]'
                          : 'bg-[#F8F5F0] hover:bg-[#FDF2F2] text-[#231610] border-[#E8DFD5]'
                      }`}
                    >
                      <span>{u.name}</span>
                      <span className={`text-[9px] uppercase ${isSelected ? 'text-white/85' : 'text-[#8B1E1E]'}`}>{u.role}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMessage && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-[#8B1E1E] font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#8B1E1E]" />
                <span>{errorMessage}</span>
              </div>
            )}

            {activeTab === 'pin' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-center gap-3 py-3 bg-[#F8F5F0] rounded-xl border border-[#E8DFD5]">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`w-4 h-4 rounded-full border-2 transition-all ${
                        inputVal.length > idx
                          ? 'bg-[#8B1E1E] border-[#8B1E1E] scale-110'
                          : 'border-[#D7C3A5] bg-white'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2.5 max-w-xs mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((btn) => (
                    <button
                      key={btn}
                      type="button"
                      onClick={() => {
                        if (btn === 'C') setInputVal('');
                        else if (btn === '⌫') setInputVal((p) => p.slice(0, -1));
                        else handlePinDigit(btn);
                      }}
                      className={`h-12 rounded-xl text-base font-bold transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                        btn === 'C'
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs'
                          : btn === '⌫'
                          ? 'bg-[#FDF2F2] hover:bg-red-100 text-[#8B1E1E] border border-red-200 text-xs'
                          : 'bg-[#F8F5F0] hover:bg-[#8B1E1E] hover:text-white text-[#231610] border border-[#E8DFD5]'
                      }`}
                    >
                      {btn}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="space-y-4 max-w-sm mx-auto py-2">
                <div>
                  <label className="block text-xs font-bold text-[#7A6455] mb-1">
                    {t('اسم المستخدم', 'Username')}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#E5DACB] bg-white text-[#231610] text-left pl-8"
                      dir="ltr"
                    />
                    <UserIcon className="w-4 h-4 text-[#8B1E1E] absolute left-2.5 top-3" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#7A6455] mb-1">
                    {t('كلمة المرور', 'Password')}
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#E5DACB] bg-white text-[#231610] text-left pl-8"
                      dir="ltr"
                    />
                    <KeyRound className="w-4 h-4 text-[#8B1E1E] absolute left-2.5 top-3" />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#8B1E1E] hover:bg-[#721616] text-white text-xs font-bold transition-colors border border-[#5E1111] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{t('دخول إلى النظام', 'Sign In')}</span>
                </button>
              </form>
            )}

            <div className="mt-4 pt-3 border-t border-[#E8DFD5]">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
                className="w-full py-2.5 px-4 bg-[#F8F5F0] border border-[#E8DFD5] hover:bg-[#FDF2F2] hover:border-[#8B1E1E]/30 text-[#231610] rounded-xl font-bold text-xs flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
                <span>{isGoogleLoading ? t('جاري التحقق...', 'Verifying...') : t('ربط حساب Google السحابي (Firebase Auth)', 'Google Cloud Sign-In')}</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E8DFD5] text-[11px] text-[#7A6455] flex items-center justify-between">
            <span>{t('محرك أوفلاين + سيرفر مركزي /api/v1', 'Offline Engine + Central API v1')}</span>
            <span className="text-[#8B1E1E] font-bold">Ready</span>
          </div>
        </div>
      </div>
    </div>
  );
};
