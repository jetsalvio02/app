"use client"

import { useCallback } from "react"
import { useAuth } from "../hooks/useAuth"
import { cbaActivityLogger } from "../services/cbaActivityLogger"
import type { CBAActionType } from "../services/cbaActivityLogger"

export const useCBAActivityLogger = () => {
  const { user } = useAuth()

  // Helper to get user info
  const getUserInfo = useCallback(() => {
    if (!user) return null
    return {
      userId: user.uid,
      userEmail: user.email || "",
      userName: user.fullName || "",
      isAdmin: user.isAdmin || false,
    }
  }, [user])

  // Screen Access Logging
  const logStudentListAccess = useCallback(
    async (studentCount: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logStudentListAccess(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          studentCount,
        )
      } catch (error) {
        console.error("Error logging student list access:", error)
      }
    },
    [getUserInfo],
  )

  const logStudentDetailAccess = useCallback(
    async (targetStudentId: string, targetStudentName: string, course: string, year: string) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logStudentDetailAccess(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          targetStudentId,
          targetStudentName,
          course,
          year,
        )
      } catch (error) {
        console.error("Error logging student detail access:", error)
      }
    },
    [getUserInfo],
  )

  // Search and Filter Logging
  const logStudentSearch = useCallback(
    async (searchQuery: string, resultCount: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logStudentSearch(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          searchQuery,
          resultCount,
        )
      } catch (error) {
        console.error("Error logging student search:", error)
      }
    },
    [getUserInfo],
  )

  const logStudentFilter = useCallback(
    async (filterType: string, filterValue: string, resultCount: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logStudentFilter(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          filterType,
          filterValue,
          resultCount,
        )
      } catch (error) {
        console.error("Error logging student filter:", error)
      }
    },
    [getUserInfo],
  )

  // Student Interaction Logging
  const logStudentView = useCallback(
    async (targetStudentId: string, targetStudentName: string, attendanceRate: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logStudentView(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          targetStudentId,
          targetStudentName,
          attendanceRate,
        )
      } catch (error) {
        console.error("Error logging student view:", error)
      }
    },
    [getUserInfo],
  )

  const logAttendanceCheck = useCallback(
    async (targetStudentId: string, targetStudentName: string, eventName: string, status: string) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logAttendanceCheck(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          targetStudentId,
          targetStudentName,
          eventName,
          status,
        )
      } catch (error) {
        console.error("Error logging attendance check:", error)
      }
    },
    [getUserInfo],
  )

  // Sanctions Logging
  const logSanctionsView = useCallback(
    async (targetStudentId: string, targetStudentName: string, sanctionLevel: number, totalAbsences: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logSanctionsView(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          targetStudentId,
          targetStudentName,
          sanctionLevel,
          totalAbsences,
        )
      } catch (error) {
        console.error("Error logging sanctions view:", error)
      }
    },
    [getUserInfo],
  )

  // Data Management Logging
  const logDataRefresh = useCallback(
    async (dataType: string, recordCount: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logDataRefresh(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          dataType,
          recordCount,
        )
      } catch (error) {
        console.error("Error logging data refresh:", error)
      }
    },
    [getUserInfo],
  )

  const logDataExport = useCallback(
    async (exportType: string, recordCount: number, format: string) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logDataExport(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          exportType,
          recordCount,
          format,
        )
      } catch (error) {
        console.error("Error logging data export:", error)
      }
    },
    [getUserInfo],
  )

  // Bulk Actions Logging
  const logBulkAction = useCallback(
    async (actionType: string, targetCount: number, details: string) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logBulkAction(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          actionType,
          targetCount,
          details,
        )
      } catch (error) {
        console.error("Error logging bulk action:", error)
      }
    },
    [getUserInfo],
  )

  // Admin Actions Logging
  const logAdminAction = useCallback(
    async (action: string, targetStudentId?: string, targetStudentName?: string, details?: string) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logAdminAction(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          action,
          targetStudentId,
          targetStudentName,
          details,
        )
      } catch (error) {
        console.error("Error logging admin action:", error)
      }
    },
    [getUserInfo],
  )

  // Report Generation Logging
  const logReportGeneration = useCallback(
    async (reportType: string, parameters: Record<string, any>, recordCount: number) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logReportGeneration(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          reportType,
          parameters,
          recordCount,
        )
      } catch (error) {
        console.error("Error logging report generation:", error)
      }
    },
    [getUserInfo],
  )

  // System Events Logging
  const logSystemEvent = useCallback(
    async (eventType: string, description: string, metadata?: Record<string, any>) => {
      const userInfo = getUserInfo()
      if (!userInfo) return

      try {
        await cbaActivityLogger.logSystemEvent(
          userInfo.userId,
          userInfo.userEmail,
          userInfo.userName,
          userInfo.isAdmin,
          eventType,
          description,
          metadata,
        )
      } catch (error) {
        console.error("Error logging system event:", error)
      }
    },
    [getUserInfo],
  )

  // Query Methods
  const getCBAActivityLogs = useCallback(
    async (limitCount = 100, actionType?: CBAActionType) => {
      const userInfo = getUserInfo()
      if (!userInfo) return []

      try {
        return await cbaActivityLogger.getCBAActivityLogs(limitCount, userInfo.userId, actionType)
      } catch (error) {
        console.error("Error getting CBA activity logs:", error)
        return []
      }
    },
    [getUserInfo],
  )

  const getStudentActivityLogs = useCallback(async (studentId: string, limitCount = 50) => {
    try {
      return await cbaActivityLogger.getStudentActivityLogs(studentId, limitCount)
    } catch (error) {
      console.error("Error getting student activity logs:", error)
      return []
    }
  }, [])

  const getUserActivitySummary = useCallback(
    async (days = 7) => {
      const userInfo = getUserInfo()
      if (!userInfo) return null

      try {
        return await cbaActivityLogger.getUserActivitySummary(userInfo.userId, days)
      } catch (error) {
        console.error("Error getting user activity summary:", error)
        return null
      }
    },
    [getUserInfo],
  )

  return {
    // Screen Access
    logStudentListAccess,
    logStudentDetailAccess,
    // Search and Filter
    logStudentSearch,
    logStudentFilter,
    // Student Interactions
    logStudentView,
    logAttendanceCheck,
    // Sanctions
    logSanctionsView,
    // Data Management
    logDataRefresh,
    logDataExport,
    // Bulk Actions
    logBulkAction,
    // Admin Actions
    logAdminAction,
    // Reports
    logReportGeneration,
    // System Events
    logSystemEvent,
    // Query Methods
    getCBAActivityLogs,
    getStudentActivityLogs,
    getUserActivitySummary,
  }
}
