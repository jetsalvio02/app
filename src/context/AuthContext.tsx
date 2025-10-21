// src/context/AuthContext.tsx

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../src/firebase/config';

// Define roles
export type UserRole = 'admin' | 'student' | 'coordinator';

export interface CustomUser {
  uid: string;
  email: string;
  fullName: string;
  studentId: string;
  role: UserRole;
}

interface AuthContextType {
  user: CustomUser | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<CustomUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);

          if (userSnap.exists()) {
            const userData = userSnap.data();

            const customUser: CustomUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email ?? '',
              fullName: userData.fullName ?? 'Unnamed',
              studentId: userData.studentId ?? 'Unknown',
              role: userData.role ?? 'student',
            };

            setUser(customUser);
          } else {
            console.warn('[AuthContext] No user document found in Firestore.');
            setUser(null);
          }
        } catch (err) {
          console.error('[AuthContext] Error fetching user document:', err);
          setUser(null);
        }
      } else {
        setUser(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

