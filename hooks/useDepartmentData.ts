

import { useState, useEffect, useCallback } from "react"

export interface Department {
  id: string
  name: string
  code: string
}

export interface Course {
  id: string
  name: string
  code: string
  departmentCode: string
}

export const useDepartmentData = () => {
  const [departments, setDepartments] = useState<Department[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Hardcoded departments and courses as per user specification
    const hardcodedDepartments: Department[] = [
      { id: "1", name: "CEAS", code: "CEAS" },
      { id: "2", name: "CMAT", code: "CMAT" },
      { id: "3", name: "COC", code: "COC" },
    ]

    const hardcodedCourses: Course[] = [
      // CEAS courses
      { id: "1", name: "BSED English", code: "BSED_ENG", departmentCode: "CEAS" },
      { id: "2", name: "BSED Filipino", code: "BSED_FIL", departmentCode: "CEAS" },
      { id: "3", name: "BSED Mathematics", code: "BSED_MATH", departmentCode: "CEAS" },
      { id: "4", name: "BSED Science", code: "BSED_SCI", departmentCode: "CEAS" },
      { id: "5", name: "BSED Values Education", code: "BSED_VAL", departmentCode: "CEAS" },
      { id: "6", name: "BEED", code: "BEED", departmentCode: "CEAS" },
      { id: "7", name: "BEPED", code: "BEPED", departmentCode: "CEAS" },
      { id: "8", name: "AB Philosophy", code: "AB_PHIL", departmentCode: "CEAS" },
      { id: "9", name: "BS Psychology", code: "BS_PSY", departmentCode: "CEAS" },

      // CMAT courses
      { id: "10", name: "BSA", code: "BSA", departmentCode: "CMAT" },
      { id: "11", name: "BSMA", code: "BSMA", departmentCode: "CMAT" },
      { id: "12", name: "BSIT", code: "BSIT", departmentCode: "CMAT" },
      { id: "13", name: "BSBA FM", code: "BSBA_FM", departmentCode: "CMAT" },
      { id: "14", name: "BSBA MM", code: "BSBA_MM", departmentCode: "CMAT" },
      { id: "15", name: "BSTM", code: "BSTM", departmentCode: "CMAT" },

      // COC courses
      { id: "16", name: "BSCrim", code: "BSCRIM", departmentCode: "COC" },
    ]

    setDepartments(hardcodedDepartments)
    setCourses(hardcodedCourses)
  }, [])

  const getCoursesByDepartment = useCallback((departmentCode: string) => {
    return courses.filter(course => course.departmentCode === departmentCode)
  }, [courses])

  // Dummy saveUserSelections function to keep interface consistent
  const saveUserSelections = useCallback(async (userId: string, selections: { department?: string; course?: string; section?: string }) => {
    // No-op for now
  }, [])

  return {
    departments,
    courses,
    loading,
    error,
    getCoursesByDepartment,
    saveUserSelections,
  }
}
