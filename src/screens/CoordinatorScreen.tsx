"use client"

import { Ionicons } from '@expo/vector-icons'
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore'
import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native'
import { db } from '../../src/firebase/config'
import type { UserType } from '../navigation/types'


interface CoordinatorScreenProps {
  navigation: any
}

const CoordinatorScreen: React.FC<CoordinatorScreenProps> = ({ navigation }) => {
  const [users, setUsers] = useState<UserType[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [filteredUsers, setFilteredUsers] = useState<UserType[]>([])

  useEffect(() => {
    fetchUsers()
  }, [])

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredUsers(users)
    } else {
      const filtered = users.filter(user =>
        user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.studentId.toLowerCase().includes(searchQuery.toLowerCase())
      )
      setFilteredUsers(filtered)
    }
  }, [searchQuery, users])

  const fetchUsers = async () => {
    try {
      setLoading(true)
      const usersRef = collection(db, 'users')
      const querySnapshot = await getDocs(usersRef)

      const usersData: UserType[] = []
      querySnapshot.forEach((doc) => {
        const userData = { id: doc.id, uid: doc.id, ...doc.data() } as UserType
        usersData.push(userData)
      })

      setUsers(usersData)
      setFilteredUsers(usersData)
    } catch (error) {
      console.error('Error fetching users:', error)
      Alert.alert('Error', 'Failed to fetch users')
    } finally {
      setLoading(false)
    }
  }

  const handleAssignAdmin = async (user: UserType) => {
    Alert.alert(
      'Assign Admin Rights',
      `Are you sure you want to assign admin rights to ${user.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Assign',
          style: 'default',
          onPress: async () => {
            try {
              const userRef = doc(db, 'users', user.uid)
              await updateDoc(userRef, {
                isAdmin: true,
                role: 'admin'
              })

              // Update local state
              setUsers(prevUsers =>
                prevUsers.map(u =>
                  u.uid === user.uid
                    ? { ...u, isAdmin: true, role: 'admin' as const }
                    : u
                )
              )

              Alert.alert('Success', `${user.fullName} has been assigned admin rights`)
            } catch (error) {
              console.error('Error assigning admin rights:', error)
              Alert.alert('Error', 'Failed to assign admin rights')
            }
          }
        }
      ]
    )
  }

  const handleRemoveAdmin = async (user: UserType) => {
    Alert.alert(
      'Remove Admin Rights',
      `Are you sure you want to remove admin rights from ${user.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const userRef = doc(db, 'users', user.uid)
              await updateDoc(userRef, {
                isAdmin: false,
                role: 'student'
              })

              // Update local state
              setUsers(prevUsers =>
                prevUsers.map(u =>
                  u.uid === user.uid
                    ? { ...u, isAdmin: false, role: 'student' as const }
                    : u
                )
              )

              Alert.alert('Success', `Admin rights removed from ${user.fullName}`)
            } catch (error) {
              console.error('Error removing admin rights:', error)
              Alert.alert('Error', 'Failed to remove admin rights')
            }
          }
        }
      ]
    )
  }

  const getRoleColor = (role?: string) => {
    switch (role) {
      case 'coordinator':
        return '#8B5CF6' // Purple
      case 'admin':
        return '#F59E0B' // Amber
      case 'student':
        return '#10B981' // Green
      default:
        return '#6B7280' // Gray
    }
  }

  const getRoleText = (role?: string) => {
    switch (role) {
      case 'coordinator':
        return 'Coordinator'
      case 'admin':
        return 'Admin'
      case 'student':
        return 'Student'
      default:
        return 'Unknown'
    }
  }

  const renderUserItem = ({ item }: { item: UserType }) => (
    <View style={styles.userCard}>
      <View style={styles.userInfo}>
        <View style={styles.avatar}>
          <Ionicons name="person-circle" size={40} color="#3B82F6" />
        </View>
        <View style={styles.userDetails}>
          <Text style={styles.userName}>{item.fullName}</Text>
          <Text style={styles.userEmail}>{item.email}</Text>
          <Text style={styles.userId}>{item.studentId}</Text>
          <View style={[styles.roleBadge, { backgroundColor: getRoleColor(item.role) }]}>
            <Text style={styles.roleText}>{getRoleText(item.role)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.actionButtons}>
        {item.role !== 'coordinator' && (
          <>
            {!item.isAdmin ? (
              <TouchableOpacity
                style={[styles.actionButton, styles.assignButton]}
                onPress={() => handleAssignAdmin(item)}
              >
                <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>Make Admin</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.actionButton, styles.removeButton]}
                onPress={() => handleRemoveAdmin(item)}
              >
                <Ionicons name="remove-circle" size={16} color="#FFFFFF" />
                <Text style={styles.actionButtonText}>Remove Admin</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  )

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading users...</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Coordinator Dashboard</Text>
        <Text style={styles.subtitle}>Manage users and assign admin rights</Text>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search users by name, email, or ID..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{users.length}</Text>
          <Text style={styles.statLabel}>Total Users</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>
            {users.filter(u => u.role === 'coordinator').length}
          </Text>
          <Text style={styles.statLabel}>Coordinators</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>
            {users.filter(u => u.isAdmin).length}
          </Text>
          <Text style={styles.statLabel}>Admins</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>
            {users.filter(u => u.role === 'student').length}
          </Text>
          <Text style={styles.statLabel}>Students</Text>
        </View>
      </View>

      <FlatList
        data={filteredUsers}
        renderItem={renderUserItem}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={styles.usersList}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="people" size={48} color="#D1D5DB" />
            <Text style={styles.emptyText}>No users found</Text>
          </View>
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6B7280',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    marginVertical: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#1F2937',
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: '#3B82F6',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
    textAlign: 'center',
  },
  usersList: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    marginRight: 16,
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 2,
  },
  userId: {
    fontSize: 12,
    color: '#9CA3AF',
    marginBottom: 8,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 8,
  },
  assignButton: {
    backgroundColor: '#10B981',
  },
  removeButton: {
    backgroundColor: '#EF4444',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 12,
  },
})

export default CoordinatorScreen
