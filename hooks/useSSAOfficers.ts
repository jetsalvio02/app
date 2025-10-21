"use client"

import { addDoc, collection, deleteDoc, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../src/firebase/config';
import { getCurrentAcademicYear } from '../utils/academicYear';

export interface SSAOOfficer {
  id: string;
  position: string;
  name: string;
  icon: string;
  academicYear: string;
  createdAt: Date;
  updatedAt: Date;
}

export const useSSAOfficers = (academicYear?: string) => {
  const [officers, setOfficers] = useState<SSAOOfficer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedAcademicYear = academicYear || getCurrentAcademicYear().label;

  useEffect(() => {
    setLoading(true);
    setError(null);

    const officersRef = collection(db, 'ssaoOfficers');
    const q = query(
      officersRef,
      where('academicYear', '==', selectedAcademicYear)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      try {
        const officersData: SSAOOfficer[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          officersData.push({
            id: doc.id,
            position: data.position,
            name: data.name,
            icon: data.icon,
            academicYear: data.academicYear,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate() || new Date(),
          });
        });
        setOfficers(officersData);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching SSAO officers:', err);
        setError('Failed to load officers');
        setLoading(false);
      }
    }, (err) => {
      console.error('Error listening to SSAO officers:', err);
      setError('Failed to load officers');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [selectedAcademicYear]);

  const addOfficer = async (officerData: Omit<SSAOOfficer, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const now = new Date();
      await addDoc(collection(db, 'ssaoOfficers'), {
        ...officerData,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      console.error('Error adding officer:', err);
      throw new Error('Failed to add officer');
    }
  };

  const updateOfficer = async (id: string, updates: Partial<Omit<SSAOOfficer, 'id' | 'createdAt'>>) => {
    try {
      const officerRef = doc(db, 'ssaoOfficers', id);
      await updateDoc(officerRef, {
        ...updates,
        updatedAt: new Date(),
      });
    } catch (err) {
      console.error('Error updating officer:', err);
      throw new Error('Failed to update officer');
    }
  };

  const deleteOfficer = async (id: string) => {
    try {
      const officerRef = doc(db, 'ssaoOfficers', id);
      await deleteDoc(officerRef);
    } catch (err) {
      console.error('Error deleting officer:', err);
      throw new Error('Failed to delete officer');
    }
  };

  return {
    officers,
    loading,
    error,
    addOfficer,
    updateOfficer,
    deleteOfficer,
    selectedAcademicYear,
  };
};
