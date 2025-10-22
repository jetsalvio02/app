import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
} from 'firebase/firestore';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../src/firebase/config';
import type { DrawerStackParamList } from '../navigation/types';

const isIOS = Platform.OS === 'ios';

interface DropdownItem {
  label: string;
  value: string;
}

interface CustomDropdownProps {
  label: string;
  value: string | null;
  items: DropdownItem[];
  placeholder: string;
  onSelect: (value: string) => void;
  disabled?: boolean;
}

const CustomDropdown: React.FC<CustomDropdownProps> = ({
  label,
  value,
  items,
  placeholder,
  onSelect,
  disabled = false,
}) => {
  const [modalVisible, setModalVisible] = useState(false);

  const selectedItem = items.find(item => item.value === value);

  const handleSelect = (selectedValue: string) => {
    onSelect(selectedValue);
    setModalVisible(false);
  };

  const renderItem = ({ item }: { item: DropdownItem }) => (
    <TouchableOpacity
      style={[
        styles.modalItem,
        item.value === value && styles.modalItemSelected
      ]}
      onPress={() => handleSelect(item.value)}
      activeOpacity={0.7}
    >
      <Text style={[
        styles.modalItemText,
        item.value === value && styles.modalItemTextSelected
      ]}>
        {item.label}
      </Text>
      {item.value === value && (
        <Ionicons name="checkmark" size={20} color="#3B82F6" />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={[
          styles.dropdownButton,
          !disabled && styles.dropdownButtonEditable,
          disabled && styles.dropdownButtonDisabled,
        ]}
        onPress={() => !disabled && setModalVisible(true)}
        disabled={disabled}
        activeOpacity={0.7}
      >
        <Text style={[
          styles.dropdownButtonText,
          !selectedItem && styles.dropdownPlaceholderText,
          disabled && styles.dropdownDisabledText,
        ]}>
          {selectedItem ? selectedItem.label : placeholder}
        </Text>
        <Ionicons 
          name="chevron-down" 
          size={20} 
          color={disabled ? '#9CA3AF' : '#6B7280'} 
        />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModalVisible(false)}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select {label}</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>
            
            <FlatList
              data={items}
              keyExtractor={(item) => item.value}
              renderItem={renderItem}
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const ProfileScreen = () => {
  const route = useRoute<RouteProp<DrawerStackParamList, 'Profile'>>();
  const navigation = useNavigation();
  const userId = route.params?.userId;
  const user = auth.currentUser;
  // Use userId if provided (admin editing another user), else current user uid
  const uid = userId ?? user?.uid;
  const isAdminEditing = !!userId;

  // State management
  const [isEditing, setIsEditing] = useState(isAdminEditing);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // Form data
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState<string | null>(null);
  const [course, setCourse] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [section, setSection] = useState<string | null>(null);
  
  // Dropdown data
  const [departmentItems, setDepartmentItems] = useState<DropdownItem[]>([]);
  const [courseItems, setCourseItems] = useState<DropdownItem[]>([]);

  const yearItems: DropdownItem[] = [
    { label: '1st Year', value: '1ST YEAR' },
    { label: '2nd Year', value: '2ND YEAR' },
    { label: '3rd Year', value: '3RD YEAR' },
    { label: '4th Year', value: '4TH YEAR' },
  ];

  const sectionItems: DropdownItem[] = [
    { label: 'Section A', value: 'A' },
    { label: 'Section B', value: 'B' },
    { label: 'Section C', value: 'C' },
    { label: 'Section D', value: 'D' },
  ];

  const fetchUserData = async () => {
    if (!uid) return;
    
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      
      if (userSnap.exists()) {
        const data = userSnap.data();
        setFullName(data.fullName || '');
        setStudentId(data.studentId || '');
        setDepartment(data.department || null);
        setCourse(data.course || null);
        setYear(data.year || null);
        setSection(data.section || null);
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      Alert.alert('Error', 'Failed to load profile data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const snapshot = await getDocs(collection(db, 'departments'));
      const depts: DropdownItem[] = [];
      
      snapshot.forEach((doc) => {
        depts.push({ label: doc.id, value: doc.id });
      });
      
      setDepartmentItems(depts);
    } catch (error) {
      console.error('Error fetching departments:', error);
    }
  };

  const fetchCourses = useCallback(async (selectedDept: string) => {
    if (!selectedDept) {
      setCourseItems([]);
      return;
    }

    try {
      const docSnap = await getDoc(doc(db, 'departments', selectedDept));
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        const coursesArray = data.courses || [];
        const formattedCourses = coursesArray.map((course: string) => ({
          label: course,
          value: course,
        }));
        setCourseItems(formattedCourses);
      } else {
        setCourseItems([]);
      }
    } catch (error) {
      console.error('Error fetching courses:', error);
    }
  }, []);

  useEffect(() => {
    fetchUserData();
    fetchDepartments();
  }, [uid]);

  useEffect(() => {
    if (department) {
      fetchCourses(department);
    } else {
      setCourseItems([]);
      setCourse(null);
    }
  }, [department, fetchCourses]);

  const handleSave = async () => {
    if (!uid) return;

    // Validation
    if (!fullName.trim()) {
      Alert.alert('Validation Error', 'Full name is required.');
      return;
    }
    if (!studentId.trim()) {
      Alert.alert('Validation Error', 'Student ID is required.');
      return;
    }
    if (!department) {
      Alert.alert('Validation Error', 'Please select a department.');
      return;
    }
    if (!course) {
      Alert.alert('Validation Error', 'Please select a course.');
      return;
    }
    if (!year) {
      Alert.alert('Validation Error', 'Please select a year level.');
      return;
    }
    if (!section) {
      Alert.alert('Validation Error', 'Please select a section.');
      return;
    }

    setSaving(true);
    
    try {
      const userRef = doc(db, 'users', uid);
      await updateDoc(userRef, {
        fullName: fullName.trim(),
        studentId: studentId.trim(),
        department,
        course,
        year,
        section,
      });

      Alert.alert(
        'Success',
        'User profile has been successfully updated.',
        [{ text: 'OK', onPress: () => {
          setIsEditing(false);
          if (isAdminEditing) {
            // Navigate back to the previous screen (AllStudentsScreen)
            navigation.goBack();
          }
        } }]
      );
    } catch (error) {
      console.error('Error saving profile:', error);
      Alert.alert('Error', 'Failed to update profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    Alert.alert(
      'Cancel Changes',
      'Are you sure you want to cancel? All unsaved changes will be lost.',
      [
        { text: 'Continue Editing', style: 'cancel' },
        { 
          text: 'Cancel Changes', 
          style: 'destructive',
          onPress: () => {
            setIsEditing(false);
            fetchUserData(); // Reset to original data
          }
        },
      ]
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.avatarContainer}>
        <Ionicons name="person-circle" size={80} color="#3B82F6" />
      </View>
      <Text style={styles.title}>
        {isAdminEditing ? `${fullName}'s Profile` : 'My Profile'}
      </Text>
      <Text style={styles.subtitle}>
        {isAdminEditing ? 'Edit user account information' : 'View your account information'}
      </Text>
    </View>
  );

  const renderFormField = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    placeholder: string,
    keyboardType: 'default' | 'email-address' | 'numeric' = 'default'
  ) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          !isEditing && styles.inputDisabled,
          isEditing && styles.inputEditable
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        editable={isEditing}
        keyboardType={keyboardType}
      />
    </View>
  );

  const renderActionButtons = () => {
    // Only show buttons if admin is editing
    if (!isAdminEditing) {
      return null;
    }

    return (
      <View style={styles.buttonContainer}>
        {isEditing ? (
          <View style={styles.editingButtons}>
            <TouchableOpacity
              style={[styles.button, styles.cancelButton]}
              onPress={handleCancel}
              disabled={saving}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={20} color="#EF4444" />
              <Text style={[styles.buttonText, styles.cancelButtonText]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.saveButton]}
              onPress={handleSave}
              disabled={saving}
              activeOpacity={0.7}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="checkmark" size={20} color="#FFFFFF" />
              )}
              <Text style={[styles.buttonText, styles.saveButtonText]}>
                {saving ? 'Saving...' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={() => setIsEditing(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="pencil" size={20} color="#FFFFFF" />
            <Text style={[styles.buttonText, styles.editButtonText]}>Update</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar 
          barStyle={isIOS ? "dark-content" : "dark-content"} 
          backgroundColor={isIOS ? undefined : "#FFFFFF"} 
          translucent={false}
        />
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar 
        barStyle={isIOS ? "dark-content" : "dark-content"} 
        backgroundColor={isIOS ? undefined : "#FFFFFF"} 
        translucent={false}
      />
      
      <KeyboardAvoidingView 
        style={styles.keyboardAvoid}
        behavior={isIOS ? 'padding' : 'height'}
        keyboardVerticalOffset={isIOS ? 90 : 0}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {renderHeader()}
          
          <View style={styles.formContainer}>
            {renderFormField('Full Name', fullName, setFullName, 'Enter your full name')}
            {renderFormField('Student ID', studentId, setStudentId, 'Enter your student ID')}
            
            <CustomDropdown
              label="Department"
              value={department}
              items={departmentItems}
              placeholder="Select your department"
              onSelect={setDepartment}
              disabled={!isEditing}
            />
            
            <CustomDropdown
              label="Course"
              value={course}
              items={courseItems}
              placeholder="Select your course"
              onSelect={setCourse}
              disabled={!isEditing}
            />
            
            <CustomDropdown
              label="Year Level"
              value={year}
              items={yearItems}
              placeholder="Select your year level"
              onSelect={setYear}
              disabled={!isEditing}
            />
            
            <CustomDropdown
              label="Section"
              value={section}
              items={sectionItems}
              placeholder="Select your section"
              onSelect={setSection}
              disabled={!isEditing}
            />
          </View>
          
          {renderActionButtons()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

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
    fontWeight: isIOS ? '500' : '400',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  avatarContainer: {
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: isIOS ? '700' : 'bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
  },
  formContainer: {
    backgroundColor: '#FFFFFF',
    marginTop: 16,
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  fieldContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: isIOS ? '600' : 'bold',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1F2937',
    backgroundColor: '#FFFFFF',
  },
  inputDisabled: {
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    color: '#6B7280',
  },
  inputEditable: {
    borderColor: '#3B82F6',
    backgroundColor: '#FFFFFF',
  },
  // Custom Dropdown Styles
  dropdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  dropdownButtonEditable: {
    borderColor: '#3B82F6',
  },
  dropdownButtonDisabled: {
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  dropdownButtonText: {
    fontSize: 16,
    color: '#1F2937',
    flex: 1,
  },
  dropdownPlaceholderText: {
    color: '#9CA3AF',
  },
  dropdownDisabledText: {
    color: '#6B7280',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxHeight: '70%',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: isIOS ? '600' : 'bold',
    color: '#1F2937',
  },
  modalCloseButton: {
    padding: 4,
  },
  modalList: {
    maxHeight: 300,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  modalItemSelected: {
    backgroundColor: '#EBF8FF',
  },
  modalItemText: {
    fontSize: 16,
    color: '#374151',
    flex: 1,
  },
  modalItemTextSelected: {
    color: '#3B82F6',
    fontWeight: isIOS ? '600' : 'bold',
  },
  buttonContainer: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  editingButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  editButton: {
    backgroundColor: '#3B82F6',
  },
  saveButton: {
    backgroundColor: '#10B981',
    flex: 1,
  },
  cancelButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#EF4444',
    flex: 1,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: isIOS ? '600' : 'bold',
  },
  editButtonText: {
    color: '#FFFFFF',
  },
  saveButtonText: {
    color: '#FFFFFF',
  },
  cancelButtonText: {
    color: '#EF4444',
  },
});

export default ProfileScreen;