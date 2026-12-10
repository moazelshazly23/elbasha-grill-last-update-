import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Branch } from '../types';
import { posDb } from '../services/db';
import { initialBranches } from '../services/seedData';
import { AppAuthUser } from '../services/firebase/authService';
import { hashSecret, verifySecret, isHashedSecret } from '../utils/security';
import { apiClient } from '../services/apiClient';
import { syncQueue } from '../services/syncQueue';

const AUTH_STORAGE_KEYS = {
  SESSION: 'basha_pos_auth_session',
  CURRENT_USER: 'basha_pos_current_user',
  LOGGED_OUT: 'basha_pos_logged_out',
  TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
};

export interface UpdateProfilePayload {
  name: string;
  username: string;
  phone?: string;
  email?: string;
  avatar?: string;
  pin?: string;
  currentPassword?: string;
  newPassword?: string;
}

interface AuthContextType {
  currentUser: User | null;
  isAuthenticated: boolean;
  currentBranch: Branch;
  allBranches: Branch[];
  setCurrentBranch: (branch: Branch) => void;
  switchUser: (user: User) => void;
  login: (credential: string, password?: string) => { success: boolean; message?: string };
  loginWithGoogle: (fbUser: AppAuthUser) => { success: boolean; message?: string };
  logout: () => void;
  lockTerminal: () => void;
  hasPermission: (permission: string) => boolean;
  updateUserPassword: (userId: string, newPass: string) => boolean;
  updateCurrentUserProfile: (payload: UpdateProfilePayload) => { success: boolean; message: string };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEFAULT_PIN_MAP: Record<string, string> = {
  owner: '9999',
  admin: '1234',
  cashier: '1111',
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>(() => posDb.getUsers());
  const [branches, setBranches] = useState<Branch[]>(() => {
    const list = posDb.getBranches();
    return list.length > 0 ? list : initialBranches;
  });

  const [currentBranch, setCurrentBranch] = useState<Branch>(() => {
    const bList = posDb.getBranches();
    const fallback = bList.length > 0 ? bList : initialBranches;
    return fallback.find((b) => b.isMain) || fallback[0];
  });

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const isLoggedOut = localStorage.getItem(AUTH_STORAGE_KEYS.LOGGED_OUT) === 'true';
      if (isLoggedOut) return null;

      const savedSession = localStorage.getItem(AUTH_STORAGE_KEYS.SESSION);
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed?.userId) {
          const list = posDb.getUsers();
          const match = list.find((u) => u.id === parsed.userId && u.active);
          if (match) return match;
        }
      }

      const list = posDb.getUsers();
      return list.find((u) => u.role === 'owner' || u.role === 'admin') || list[0] || null;
    } catch {
      const list = posDb.getUsers();
      return list.find((u) => u.role === 'admin') || list[0] || null;
    }
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const isLoggedOut = localStorage.getItem(AUTH_STORAGE_KEYS.LOGGED_OUT) === 'true';
      if (isLoggedOut) return false;
      return currentUser !== null;
    } catch {
      return false;
    }
  });

  // Authenticate central API v1 token quietly if active session has no JWT yet
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    apiClient.startHeartbeat(() => syncQueue.getPendingCount());

    if (!apiClient.getAccessToken() && typeof navigator !== 'undefined' && navigator.onLine) {
      const pinGuess = currentUser.pin || DEFAULT_PIN_MAP[currentUser.username];
      if (pinGuess && /^\d{4,6}$/.test(pinGuess)) {
        apiClient.login({ pin: pinGuess }).then((res) => {
          if (res.success && syncQueue.getPendingCount() > 0) {
            syncQueue.syncNow();
          }
        });
      }
    }

    return () => {
      apiClient.stopHeartbeat();
    };
  }, [isAuthenticated, currentUser?.id]);

  useEffect(() => {
    const unsubscribe = posDb.subscribe(() => {
      const updatedUsers = posDb.getUsers();
      setUsers(updatedUsers);

      const updatedBranches = posDb.getBranches();
      const validBranches = updatedBranches.length > 0 ? updatedBranches : initialBranches;
      setBranches(validBranches);

      setCurrentBranch((prev) => {
        if (!prev) return validBranches[0];
        const stillExists = validBranches.find((b) => b.id === prev.id);
        return stillExists || validBranches.find((b) => b.isMain) || validBranches[0];
      });

      if (currentUser?.id) {
        const freshUser = updatedUsers.find((u) => u.id === currentUser.id);
        if (freshUser) {
          if (!freshUser.active) {
            logout();
          } else {
            setCurrentUser(freshUser);
          }
        }
      }
    });
    return unsubscribe;
  }, [currentUser?.id]);

  const syncCentralJwtInBackground = (credential: string, password?: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const payload =
      password && password.trim() !== ''
        ? { username: credential.trim(), password: password.trim() }
        : { pin: credential.trim() };
    apiClient.login(payload).then((res) => {
      if (res.success && syncQueue.getPendingCount() > 0) {
        syncQueue.syncNow();
      }
    });
  };

  const switchUser = (user: User) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEYS.LOGGED_OUT);
      const sessionData = JSON.stringify({
        userId: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        switchedAt: new Date().toISOString(),
      });
      localStorage.setItem(AUTH_STORAGE_KEYS.SESSION, sessionData);
      localStorage.setItem(AUTH_STORAGE_KEYS.CURRENT_USER, sessionData);
    } catch {
      // ignore
    }

    if (user.pin) {
      syncCentralJwtInBackground(user.pin);
    }

    try {
      posDb.logAudit({
        userId: user.id,
        userName: user.name,
        action: 'تبديل المستخدم النشط',
        category: 'auth',
        details: `تم التبديل إلى المستخدم: ${user.name} (${user.role})`,
      });
    } catch {
      // ignore
    }
  };

  const login = (credential: string, password?: string) => {
    let found: User | undefined;

    if (password !== undefined && password.trim() !== '') {
      found = users.find(
        (u) =>
          u.active &&
          u.username.toLowerCase() === credential.trim().toLowerCase() &&
          (verifySecret(password, u.password) || verifySecret(password, u.pin))
      );
    } else {
      found = users.find(
        (u) =>
          u.active &&
          (verifySecret(credential, u.pin) ||
            u.username.toLowerCase() === credential.toLowerCase() ||
            verifySecret(credential, u.password))
      );
    }

    if (found) {
      if (found.password && !isHashedSecret(found.password)) {
        const upgraded: User = { ...found, password: hashSecret(found.password) };
        posDb.saveUser(upgraded, found.id, found.name);
        found = upgraded;
      }

      setCurrentUser(found);
      setIsAuthenticated(true);
      syncCentralJwtInBackground(credential, password);

      try {
        localStorage.removeItem(AUTH_STORAGE_KEYS.LOGGED_OUT);
        const sessionData = JSON.stringify({
          userId: found.id,
          username: found.username,
          name: found.name,
          role: found.role,
          loggedInAt: new Date().toISOString(),
        });
        localStorage.setItem(AUTH_STORAGE_KEYS.SESSION, sessionData);
        localStorage.setItem(AUTH_STORAGE_KEYS.CURRENT_USER, sessionData);
      } catch {
        // ignore
      }

      try {
        posDb.logAudit({
          userId: found.id,
          userName: found.name,
          action: 'تسجيل دخول ناجح',
          category: 'auth',
          details: `تسجيل الدخول للمستخدم ${found.name} (${found.role})`,
        });
      } catch {
        // ignore
      }

      return { success: true };
    }
    return { success: false, message: 'اسم المستخدم أو كلمة المرور أو رمز PIN غير صحيح' };
  };

  const loginWithGoogle = (fbUser: AppAuthUser) => {
    let matched: User | undefined = users.find((u) => u.email === fbUser.email || u.id === `google_${fbUser.uid}`);
    if (!matched) {
      const newUser: User = {
        id: `google_${fbUser.uid}`,
        username: fbUser.email ? fbUser.email.split('@')[0] : 'google_owner',
        name: fbUser.displayName || 'المالك (Google)',
        role: (fbUser.role as any) || 'owner',
        pin: '9999',
        active: true,
        branchId: currentBranch?.id || 'branch-1',
        permissions: ['all'],
        createdAt: new Date().toISOString(),
      };
      try {
        posDb.saveUser(newUser);
      } catch {
        // ignore
      }
      matched = newUser;
    }

    setCurrentUser(matched);
    setIsAuthenticated(true);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEYS.LOGGED_OUT);
      const sessionData = JSON.stringify({
        userId: matched.id,
        username: matched.username,
        name: matched.name,
        role: matched.role,
        authProvider: 'firebase_google',
        loggedInAt: new Date().toISOString(),
      });
      localStorage.setItem(AUTH_STORAGE_KEYS.SESSION, sessionData);
      localStorage.setItem(AUTH_STORAGE_KEYS.CURRENT_USER, sessionData);
      posDb.logAudit({
        userId: matched.id,
        userName: matched.name,
        action: 'تسجيل دخول Google',
        category: 'auth',
        details: `تسجيل الدخول عبر Google Firebase: ${matched.name} (${matched.role})`,
      });
    } catch {
      // ignore
    }

    return { success: true };
  };

  const logout = () => {
    if (currentUser) {
      try {
        posDb.logAudit({
          userId: currentUser.id,
          userName: currentUser.name,
          action: 'تسجيل خروج',
          category: 'auth',
          details: `تسجيل خروج المستخدم ${currentUser.name} (${currentUser.role})`,
        });
      } catch {
        // ignore
      }
    }

    apiClient.logout();

    try {
      localStorage.removeItem(AUTH_STORAGE_KEYS.SESSION);
      localStorage.removeItem(AUTH_STORAGE_KEYS.CURRENT_USER);
      localStorage.removeItem(AUTH_STORAGE_KEYS.TOKEN);
      localStorage.removeItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN);
      localStorage.setItem(AUTH_STORAGE_KEYS.LOGGED_OUT, 'true');
      sessionStorage.removeItem('basha_pos_auth_session');
      sessionStorage.removeItem('current_user');
      sessionStorage.removeItem('auth_token');
    } catch {
      // ignore
    }

    setCurrentUser(null);
    setIsAuthenticated(false);
  };

  const lockTerminal = () => {
    if (currentUser) {
      try {
        posDb.logAudit({
          userId: currentUser.id,
          userName: currentUser.name,
          action: 'قفل نقطة البيع',
          category: 'auth',
          details: `تم قفل الشاشة بواسطة ${currentUser.name}`,
        });
      } catch {
        // ignore
      }
    }
    setIsAuthenticated(false);
  };

  const hasPermission = (permission: string): boolean => {
    if (!currentUser) return false;
    if (['super_admin', 'owner', 'admin'].includes(currentUser.role)) return true;
    if (currentUser.permissions?.includes('all') || currentUser.permissions?.includes('*')) return true;
    if (currentUser.permissions?.includes(permission)) return true;
    return false;
  };

  const updateUserPassword = (userId: string, newPass: string): boolean => {
    const target = users.find((u) => u.id === userId);
    if (!target) return false;
    target.password = hashSecret(newPass);
    target.pin = newPass.length <= 4 && /^\d+$/.test(newPass) ? newPass : target.pin;
    posDb.saveUser(target, currentUser?.id || 'admin', currentUser?.name || 'المدير العام');
    return true;
  };

  const updateCurrentUserProfile = (payload: UpdateProfilePayload): { success: boolean; message: string } => {
    if (!currentUser) return { success: false, message: 'عفواً، لا يوجد مستخدم مسجل الدخول حالياً' };

    const trimmedName = payload.name.trim();
    const trimmedUsername = payload.username.trim();
    if (!trimmedName) return { success: false, message: 'يرجى إدخال اسم المستخدم الكامل' };
    if (!trimmedUsername) return { success: false, message: 'يرجى إدخال اسم المستخدم للدخول' };

    const existingUsers = posDb.getUsers();
    const isUsernameTaken = existingUsers.some(
      (u) => u.id !== currentUser.id && u.username.toLowerCase() === trimmedUsername.toLowerCase()
    );
    if (isUsernameTaken) {
      return { success: false, message: 'اسم المستخدم هذا مستخدم بالفعل من قبل موظف آخر' };
    }

    let cleanPin: string | undefined = currentUser.pin;
    if (payload.pin !== undefined && payload.pin !== '') {
      const pinStr = payload.pin.trim();
      if (!/^\d{4,6}$/.test(pinStr)) {
        return { success: false, message: 'رمز الدخول السريع (PIN) يجب أن يتكون من 4 إلى 6 أرقام فقط' };
      }
      cleanPin = pinStr;
    }

    let cleanPassword = currentUser.password;
    if (payload.newPassword && payload.newPassword.trim() !== '') {
      const newPass = payload.newPassword.trim();
      if (newPass.length < 4) {
        return { success: false, message: 'كلمة المرور الجديدة يجب ألا تقل عن 4 خانات' };
      }
      if (currentUser.password && (!payload.currentPassword || !verifySecret(payload.currentPassword, currentUser.password))) {
        return { success: false, message: 'كلمة المرور الحالية غير صحيحة' };
      }
      cleanPassword = hashSecret(newPass);
    }

    const updatedUser: User = {
      ...currentUser,
      name: trimmedName,
      username: trimmedUsername,
      phone: payload.phone ? payload.phone.trim() : undefined,
      email: payload.email ? payload.email.trim() : undefined,
      avatar: payload.avatar || currentUser.avatar,
      pin: cleanPin,
      password: cleanPassword,
    };

    posDb.saveUser(updatedUser, currentUser.id, currentUser.name);
    setCurrentUser(updatedUser);

    return { success: true, message: 'تم حفظ وتحديث بيانات حسابك بنجاح!' };
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        currentBranch,
        allBranches: branches,
        setCurrentBranch,
        switchUser,
        login,
        loginWithGoogle,
        logout,
        lockTerminal,
        hasPermission,
        updateUserPassword,
        updateCurrentUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
