import { useEffect, useState, useCallback } from 'react';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '../src/firebase/config';
import { AttendanceRecord, UserType } from '../src/navigation/types';

type UseStudentAttendanceResult = {
  attendances: AttendanceRecord[];
  loading: boolean;
  refresh: () => Promise<void>;
};

export const useStudentAttendance = (user: UserType | null): UseStudentAttendanceResult => {
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAttendances = useCallback(async () => {
    if (!user?.studentId) return;

    setLoading(true);
    try {
      const snapshot = await getDocs(
        query(
          collection(db, 'attendances'),
          where('studentId', '==', user.studentId),
          orderBy('timestamp', 'desc')
        )
      );

      const data = snapshot.docs.map((doc) => {
        const item = doc.data();
        return {
          id: doc.id,
          fullName: item.fullName,
          type: item.type,
          status: item.status,
          eventName: item.eventName,
          venue: item.venue,
          timestamp: item.timestamp?.toDate?.() ?? new Date(item.timestamp),
        } as AttendanceRecord;
      });

      setAttendances(data);
    } catch (err) {
      console.error('Error loading attendance records:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.studentId]);

  useEffect(() => {
    fetchAttendances();
  }, [fetchAttendances]);

  return { attendances, loading, refresh: fetchAttendances };
};
