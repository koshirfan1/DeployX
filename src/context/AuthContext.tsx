import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { AuthUser, AuthContextType } from '../types/auth';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEMO_USER: AuthUser = {
  uid: 'demo-user-123',
  email: 'freelancer@deployx.dev',
  displayName: 'Alex Freelancer',
  photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150',
  isDemo: true,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('deployx_demo_user');
    return saved ? JSON.parse(saved) : (isFirebaseConfigured ? null : DEMO_USER);
  });
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser: User | null) => {
      if (firebaseUser) {
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          photoURL: firebaseUser.photoURL,
        });
      } else {
        const savedDemo = localStorage.getItem('deployx_demo_user');
        setUser(savedDemo ? JSON.parse(savedDemo) : null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    if (!isFirebaseConfigured) {
      const demoUser: AuthUser = {
        uid: 'user-' + Math.random().toString(36).substring(2, 9),
        email,
        displayName: email.split('@')[0],
        photoURL: null,
        isDemo: true,
      };
      setUser(demoUser);
      localStorage.setItem('deployx_demo_user', JSON.stringify(demoUser));
      return;
    }
    await signInWithEmailAndPassword(auth, email, pass);
  };

  const signupWithEmail = async (email: string, pass: string) => {
    if (!isFirebaseConfigured) {
      await loginWithEmail(email, pass);
      return;
    }
    await createUserWithEmailAndPassword(auth, email, pass);
  };

  const loginWithGoogle = async () => {
    if (!isFirebaseConfigured) {
      const demoUser: AuthUser = {
        uid: 'google-demo-' + Math.random().toString(36).substring(2, 9),
        email: 'google.user@example.com',
        displayName: 'Google User',
        photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150',
        isDemo: true,
      };
      setUser(demoUser);
      localStorage.setItem('deployx_demo_user', JSON.stringify(demoUser));
      return;
    }
    await signInWithPopup(auth, googleProvider);
  };

  const loginAsDemoUser = () => {
    setUser(DEMO_USER);
    localStorage.setItem('deployx_demo_user', JSON.stringify(DEMO_USER));
  };

  const logout = async () => {
    localStorage.removeItem('deployx_demo_user');
    if (isFirebaseConfigured) {
      await signOut(auth);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loginWithEmail,
        signupWithEmail,
        loginWithGoogle,
        loginAsDemoUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
