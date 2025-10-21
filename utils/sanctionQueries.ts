import { collection, query, where, orderBy, limit, getDocs } from "firebase/firestore"
import { db } from "../src/firebase/config"

// Define the SanctionType interface locally or import from the correct path
interface SanctionType {
  id: string
  userId: string
  fullName: string
  studentId: string
  department: string
  course: string
  year: string
  section: string
  sanctionLevel?: number
  sanctionName?: string
  sanctionType?: string
  totalAbsences?: number
  reason: string
  status: "active" | "resolved" | "appealed"
  dateIssued: string | Date
  dateResolved?: Date
  issuedBy: string
  resolvedBy?: string
  remarks?: string
  appealReason?: string
  appealDate?: Date
  createdAt?: any // Firebase Timestamp
  updatedAt?: any // Firebase Timestamp
}

// Option A: Query without orderBy, then sort in JavaScript
export const getSanctionsByStudentId = async (studentId: string) => {
  try {
    // Query without orderBy to avoid index requirement
    const q = query(collection(db, "sanctions"), where("studentId", "==", studentId), limit(50))

    const snapshot = await getDocs(q)
    const sanctions = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SanctionType[]

    // Sort in JavaScript instead of Firestore
    sanctions.sort((a, b) => {
      const dateA = new Date(a.dateIssued || (a.createdAt?.toDate?.() as Date) || new Date())
      const dateB = new Date(b.dateIssued || (b.createdAt?.toDate?.() as Date) || new Date())
      return dateB.getTime() - dateA.getTime() // Descending order
    })

    return sanctions
  } catch (error) {
    console.error("Error fetching sanctions:", error)
    throw error
  }
}

// Option B: Separate queries for different use cases
export const getAllSanctions = async () => {
  try {
    const q = query(collection(db, "sanctions"), orderBy("dateIssued", "desc"), limit(100))

    const snapshot = await getDocs(q)
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SanctionType[]
  } catch (error) {
    console.error("Error fetching all sanctions:", error)
    throw error
  }
}

export const getSanctionsByStudent = async (studentId: string) => {
  try {
    const q = query(collection(db, "sanctions"), where("studentId", "==", studentId), limit(20))

    const snapshot = await getDocs(q)
    const sanctions = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SanctionType[]

    // Sort after fetching
    return sanctions.sort((a, b) => {
      const dateA = new Date(a.dateIssued || (a.createdAt?.toDate?.() as Date) || new Date())
      const dateB = new Date(b.dateIssued || (b.createdAt?.toDate?.() as Date) || new Date())
      return dateB.getTime() - dateA.getTime()
    })
  } catch (error) {
    console.error("Error fetching student sanctions:", error)
    throw error
  }
}
