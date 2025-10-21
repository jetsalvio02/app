import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase/config';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface BackupData {
  metadata: {
    timestamp: string;
    version: string;
    totalCollections: number;
  };
  collections: {
    [collectionName: string]: any[];
  };
}

export class BackupService {
  private static readonly COLLECTIONS_TO_BACKUP = [
    'users',
    'attendances',
    'events',
    'announcements',
    'sanctions',
    'cbaSanctions',
    'ccjSanctions',
    'ceasSanctions',
    'cbaStudents',
    'ccjStudents',
    'ceasStudents',
    'activityLogs',
    'cbaActivityLogs',
    'registrationLogs',
    'systemLogs',
    'notifications',
    'feedback',
    'userDevices',
    'deviceRegistrations',
    'deviceActivity',
    'deviceSecurityLogs',
    'excuseSubmissions',
    'excuse_submissions',
    'presence',
    'studentProfiles',
    'userSessions',
    'departments',
    'academicYears',
    'sections',
    'courses',
    'appMetadata',
    'appConfig',
    'departmentData'
  ];

  static async createBackup(): Promise<string> {
    try {
      console.log('[Backup] Starting data backup...');

      const backupData: BackupData = {
        metadata: {
          timestamp: new Date().toISOString(),
          version: '1.0.0',
          totalCollections: this.COLLECTIONS_TO_BACKUP.length
        },
        collections: {}
      };

      // Export each collection
      for (const collectionName of this.COLLECTIONS_TO_BACKUP) {
        try {
          console.log(`[Backup] Exporting collection: ${collectionName}`);
          const data = await this.exportCollection(collectionName);
          backupData.collections[collectionName] = data;
          console.log(`[Backup] Exported ${data.length} documents from ${collectionName}`);
        } catch (error) {
          console.error(`[Backup] Error exporting ${collectionName}:`, error);
          backupData.collections[collectionName] = [];
        }
      }

      // Convert to JSON string
      const jsonString = JSON.stringify(backupData, null, 2);

      // Create filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `ssao_backup_${timestamp}.json`;
      const fileUri = filename;

      // Write to file
      await FileSystem.writeAsStringAsync(fileUri, jsonString, {
        encoding: 'utf8'
      });

      console.log(`[Backup] Backup created successfully: ${fileUri}`);
      return fileUri;

    } catch (error) {
      console.error('[Backup] Error creating backup:', error);
      throw new Error('Failed to create backup');
    }
  }

  private static async exportCollection(collectionName: string): Promise<any[]> {
    try {
      const collectionRef = collection(db, collectionName);
      const q = query(collectionRef, orderBy('__name__'));
      const querySnapshot = await getDocs(q);

      const documents: any[] = [];
      querySnapshot.forEach((doc) => {
        documents.push({
          id: doc.id,
          ...doc.data()
        });
      });

      return documents;
    } catch (error) {
      // Some collections might not exist or have permission issues
      console.warn(`[Backup] Collection ${collectionName} not accessible:`, error);
      return [];
    }
  }

  static async shareBackup(fileUri: string): Promise<void> {
    try {
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error('Sharing is not available on this device');
      }

      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/json',
        dialogTitle: 'Share SSAO Data Backup'
      });

      console.log('[Backup] Backup shared successfully');
    } catch (error) {
      console.error('[Backup] Error sharing backup:', error);
      throw error;
    }
  }

  static async getBackupInfo(fileUri: string): Promise<{ size: number; collections: string[] }> {
    try {
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      const content = await FileSystem.readAsStringAsync(fileUri);
      const data: BackupData = JSON.parse(content);

      return {
        size: (fileInfo as any).size || 0,
        collections: Object.keys(data.collections).filter(key =>
          data.collections[key] && data.collections[key].length > 0
        )
      };
    } catch (error) {
      console.error('[Backup] Error getting backup info:', error);
      return { size: 0, collections: [] };
    }
  }

  static formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
