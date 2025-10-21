
/**
 * Safely converts a Firestore timestamp to a Date object.
 * Handles both Timestamp instances and serialized {seconds, nanoseconds} objects.
 * @param timestamp - The timestamp to convert (can be Timestamp, {seconds, nanoseconds}, or null/undefined)
 * @returns Date object or null if conversion fails
 */
export const timestampToDate = (timestamp: any): Date | null => {
  if (!timestamp) return null

  // If it's a Firestore Timestamp instance
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    return timestamp.toDate()
  }

  // If it's a serialized timestamp object {seconds, nanoseconds}
  if (timestamp.seconds !== undefined && timestamp.nanoseconds !== undefined) {
    return new Date(timestamp.seconds * 1000 + timestamp.nanoseconds / 1000000)
  }

  // If it's already a Date object
  if (timestamp instanceof Date) {
    return timestamp
  }

  // If it's a string, try to parse it
  if (typeof timestamp === 'string') {
    const date = new Date(timestamp)
    return isNaN(date.getTime()) ? null : date
  }

  return null
}

/**
 * Safely formats a timestamp to a time string (HH:MM:SS format).
 * @param timestamp - The timestamp to format
 * @param fallback - Fallback string if conversion fails (default: "-")
 * @returns Formatted time string or fallback
 */
export const formatTimestampToTime = (timestamp: any, fallback: string = "-"): string => {
  const date = timestampToDate(timestamp)
  return date ? date.toLocaleTimeString() : fallback
}

/**
 * Safely formats a timestamp to a date string (MM/DD/YYYY format).
 * @param timestamp - The timestamp to format
 * @param fallback - Fallback string if conversion fails (default: "")
 * @returns Formatted date string or fallback
 */
export const formatTimestampToDate = (timestamp: any, fallback: string = ""): string => {
  const date = timestampToDate(timestamp)
  return date ? date.toLocaleDateString() : fallback
}

/**
 * Safely formats a timestamp to a full date-time string.
 * @param timestamp - The timestamp to format
 * @param fallback - Fallback string if conversion fails (default: "-")
 * @returns Formatted date-time string or fallback
 */
export const formatTimestampToDateTime = (timestamp: any, fallback: string = "-"): string => {
  const date = timestampToDate(timestamp)
  return date ? date.toLocaleString() : fallback
}
