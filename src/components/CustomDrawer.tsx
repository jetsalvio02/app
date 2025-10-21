// src/components/CustomDrawer.tsx

import React from 'react';
import {
  View,
  Text,
  Alert,
  StyleSheet,
} from 'react-native';
import {
  DrawerContentScrollView,
  DrawerItemList,
  DrawerContentComponentProps,
  DrawerItem,
} from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';

interface CustomDrawerProps extends DrawerContentComponentProps {
  user: {
    fullName: string;
    studentId: string;
    isAdmin?: boolean;
  } | null;
}

const CustomDrawer: React.FC<CustomDrawerProps> = (props) => {
  const { user } = props;

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
      Alert.alert('Error', 'Failed to log out.');
    }
  };

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={styles.scroll}>
      {/* ✅ Drawer Header */}
      <View style={styles.header}>
        <Ionicons name="person-circle-outline" size={72} color="#2563EB" />
        <Text style={styles.name}>{user?.fullName || 'Student Name'}</Text>
        <Text style={styles.id}>ID: {user?.studentId || '2024-00001'}</Text>
        <Text style={styles.role}>
          {user?.isAdmin ? 'Administrator' : 'Student'}
        </Text>
      </View>

      {/* ✅ Drawer Items */}
      <View style={styles.drawerContent}>
        <DrawerItemList {...props} />
      </View>

      {/* ✅ Logout */}
      <View style={styles.footer}>
        <DrawerItem
          label="Logout"
          onPress={handleLogout}
          icon={({ color = '#EF4444', size = 24 }) => (
            <Ionicons name="log-out-outline" size={size} color={color} />
          )}
          labelStyle={styles.logoutLabel}
        />
      </View>
    </DrawerContentScrollView>
  );
};

export default CustomDrawer;

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#F3F4F6',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  name: {
    fontSize: 18,
    fontWeight: '600', // ✅ valid fontWeight
    color: '#1F2937',
    marginTop: 8,
  },
  id: {
    fontSize: 14,
    color: '#6B7280',
  },
  role: {
    fontSize: 13,
    color: '#3B82F6',
    marginTop: 4,
    fontWeight: '500', // ✅ valid fontWeight
  },
  drawerContent: {
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingBottom: 10,
    marginTop: 10,
  },
  logoutLabel: {
    fontWeight: '500', // ✅ valid fontWeight
    color: '#EF4444',
  },
});
