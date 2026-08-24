// IndexedDB storage for offline GPS breadcrumbs and synchronization
export interface LocationPoint {
  id?: number;
  lat: number;
  lng: number;
  accuracy: number; // in meters (real browser value)
  altitude?: number | null;
  speed?: number | null; // in m/s
  heading?: number | null;
  timestamp: number;
  isOffline: boolean;
  syncStatus: 'pending' | 'synced';
  address?: string;
  emergencyActive?: boolean;
}

const DB_NAME = 'SafeAILocationDB';
const DB_VERSION = 1;
const STORE_NAME = 'gps_breadcrumbs';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('syncStatus', 'syncStatus', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class LocationDB {
  /**
   * Saves a location coordinate point locally.
   */
  public static async savePoint(point: Omit<LocationPoint, 'id'>): Promise<number> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.add(point);
        req.onsuccess = () => resolve(req.result as number);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB write failed, falling back to localStorage queue:', e);
      const fallbackQueue = JSON.parse(localStorage.getItem('safeai_offline_gps') || '[]');
      const id = Date.now();
      fallbackQueue.push({ ...point, id });
      localStorage.setItem('safeai_offline_gps', JSON.stringify(fallbackQueue.slice(-100)));
      return id;
    }
  }

  /**
   * Retrieves all location records awaiting remote sync.
   */
  public static async getPendingLocations(): Promise<LocationPoint[]> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('syncStatus');
        const req = index.getAll('pending');
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      const fallbackQueue: LocationPoint[] = JSON.parse(localStorage.getItem('safeai_offline_gps') || '[]');
      return fallbackQueue.filter((p) => p.syncStatus === 'pending');
    }
  }

  /**
   * Marks a list of record IDs as synchronized.
   */
  public static async markLocationsSynced(ids: number[]): Promise<void> {
    if (!ids || ids.length === 0) return;
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        let completed = 0;

        ids.forEach((id) => {
          const getReq = store.get(id);
          getReq.onsuccess = () => {
            if (getReq.result) {
              const updated = { ...getReq.result, syncStatus: 'synced' };
              store.put(updated);
            }
            completed++;
            if (completed === ids.length) {
              resolve();
            }
          };
          getReq.onerror = () => {
            completed++;
            if (completed === ids.length) resolve();
          };
        });

        tx.onerror = () => reject(tx.error);
      });
    } catch {
      const fallbackQueue: LocationPoint[] = JSON.parse(localStorage.getItem('safeai_offline_gps') || '[]');
      const updated = fallbackQueue.map((p) => (p.id && ids.includes(p.id) ? { ...p, syncStatus: 'synced' as const } : p));
      localStorage.setItem('safeai_offline_gps', JSON.stringify(updated));
    }
  }

  /**
   * Gets recent location trail history for visualization on the map.
   */
  public static async getAllHistory(limit = 60): Promise<LocationPoint[]> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const res = (req.result || []) as LocationPoint[];
          // Sort newest first, then take limit, then return chronologically
          res.sort((a, b) => b.timestamp - a.timestamp);
          const limited = res.slice(0, limit);
          limited.reverse();
          resolve(limited);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      const fallbackQueue: LocationPoint[] = JSON.parse(localStorage.getItem('safeai_offline_gps') || '[]');
      return fallbackQueue.slice(-limit);
    }
  }

  /**
   * Gets statistics of recorded and pending points.
   */
  public static async getStats(): Promise<{ total: number; pending: number; synced: number }> {
    try {
      const db = await openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = (req.result || []) as LocationPoint[];
          const pending = items.filter((i) => i.syncStatus === 'pending').length;
          resolve({
            total: items.length,
            pending,
            synced: items.length - pending,
          });
        };
        req.onerror = () => resolve({ total: 0, pending: 0, synced: 0 });
      });
    } catch {
      const fallbackQueue: LocationPoint[] = JSON.parse(localStorage.getItem('safeai_offline_gps') || '[]');
      const pending = fallbackQueue.filter((p) => p.syncStatus === 'pending').length;
      return { total: fallbackQueue.length, pending, synced: fallbackQueue.length - pending };
    }
  }

  /**
   * Clears all recorded trail history.
   */
  public static async clearHistory(): Promise<void> {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      localStorage.removeItem('safeai_offline_gps');
    }
  }
}
