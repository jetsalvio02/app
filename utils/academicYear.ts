/**
 * Utility functions for academic year calculations
 */

/**
 * Get the current academic year date range
 * Academic years typically run from August 1st to May 31st
 * @returns Object with start and end dates for current academic year
 */
export const getCurrentAcademicYear = () => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-11

  // If current month is August (8) or later, academic year starts this year
  // Otherwise, academic year started last year
  const academicYearStart = currentMonth >= 7 ? currentYear : currentYear - 1;

  const startDate = new Date(academicYearStart, 7, 1); // August 1st
  const endDate = new Date(academicYearStart + 1, 4, 31); // May 31st of next year

  return {
    start: startDate,
    end: endDate,
    label: `${academicYearStart}-${academicYearStart + 1}`
  };
};

/**
 * Check if a given date falls within the current academic year
 * @param date - Date to check
 * @returns boolean indicating if date is in current academic year
 */
export const isInCurrentAcademicYear = (date: Date): boolean => {
  const academicYear = getCurrentAcademicYear();
  return date >= academicYear.start && date <= academicYear.end;
};

/**
 * Get academic year label for a given date
 * @param date - Date to get academic year for
 * @returns Academic year label (e.g., "2025-2026")
 */
export const getAcademicYearLabel = (date: Date): string => {
  const year = date.getFullYear();
  const month = date.getMonth();

  // If month is August or later, academic year is current year to next year
  // Otherwise, academic year is previous year to current year
  const academicYearStart = month >= 7 ? year : year - 1;

  return `${academicYearStart}-${academicYearStart + 1}`;
};

/**
 * Filter events by current academic year
 * @param events - Array of events with date information
 * @returns Filtered array of events from current academic year
 */
export const filterEventsByCurrentAcademicYear = <T extends { date: string; fullDate?: Date }>(events: T[]): T[] => {
  return events.filter(event => {
    const eventDate = event.fullDate || new Date(event.date);
    return isInCurrentAcademicYear(eventDate);
  });
};

/**
 * Filter events by specific academic year
 * @param events - Array of events with date information
 * @param academicYearLabel - Academic year label (e.g., "2024-2025")
 * @returns Filtered array of events from specified academic year
 */
export const filterEventsByAcademicYear = <T extends { date: string; fullDate?: Date }>(events: T[], academicYearLabel?: string): T[] => {
  if (!academicYearLabel) return events;

  const [startYear] = academicYearLabel.split('-').map(Number);
  const startDate = new Date(startYear, 7, 1); // August 1st
  const endDate = new Date(startYear + 1, 4, 31); // May 31st of next year

  return events.filter(event => {
    const eventDate = event.fullDate || new Date(event.date);
    return eventDate >= startDate && eventDate <= endDate;
  });
};
