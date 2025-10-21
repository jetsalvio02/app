// components/HeaderRightBell.tsx
import { DrawerNavigationProp } from '@react-navigation/drawer';
import { useNavigation } from '@react-navigation/native';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../firebase/config';
import { DrawerStackParamList } from '../navigation/types';
import NotificationBell from './NotificationBell';

const HeaderRightBell = () => {
  const [notifCount, setNotifCount] = useState(0);

  const navigation = useNavigation<DrawerNavigationProp<DrawerStackParamList>>();
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.uid) {
      setNotifCount(0);
      return;
    }

    const q = query(collection(db, 'notifications'), where('userId', '==', user.uid), where('isRead', '==', false));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setNotifCount(snapshot.size);
    });

    return unsubscribe;
  }, [user?.uid]);

  return (
    <View style={{ marginRight: 15 }}>
      <NotificationBell count={notifCount} onPress={() => navigation.navigate('Notifications')} />
    </View>
  );
};

export default HeaderRightBell;
