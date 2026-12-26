import { openDB, DBSchema } from 'idb';
import type {
    Album,
    StoredFile,
    ProviderSettings,
    GeneratorDefaults,
    GeneratorSettings,
    ApiKeysLocalState,
    ModelMemory,
    StorageStats,
    ExifCacheEntry
} from '@/lib/types';
import * as opfs from './opfs';

interface TagGenDB extends DBSchema {
    albums: {
        key: string;
        value: Album;
    };
    files: {
        key: string;
        value: StoredFile;
        indexes: { 'by-album': string };
    };
    settings: {
        key: string;
        value: ProviderSettings | GeneratorDefaults | ApiKeysLocalState | ModelMemory;
    };
    exifCache: {
        key: string;
        value: ExifCacheEntry;
    };
}

const DB_NAME = 'taggen-db';
const DB_VERSION = 3;

const initDB = async () => {
    const db = await openDB<TagGenDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
            if (!db.objectStoreNames.contains('albums')) {
                db.createObjectStore('albums', { keyPath: 'name' });
            }
            if (!db.objectStoreNames.contains('files')) {
                const fileStore = db.createObjectStore('files', { keyPath: 'id' });
                fileStore.createIndex('by-album', 'albumName');
            }
            if (!db.objectStoreNames.contains('settings')) {
                db.createObjectStore('settings', { keyPath: 'name' });
            }
            if (!db.objectStoreNames.contains('exifCache')) {
                db.createObjectStore('exifCache', { keyPath: 'key' });
            }
        },
    });
    // Remove legacy File System Access permission records left from older versions.
    try {
        const stale = await db.get('settings', 'filesystem_permission');
        if (stale) await db.delete('settings', 'filesystem_permission');
    } catch {
        // Ignore cleanup failures
    }
    return db;
};

function formatBytes(bytes: number, decimals = 2): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Request persistent storage
if (typeof window !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().then(granted => {
        console.log(granted ? "Storage will not be cleared except by explicit user action" : "Storage may be cleared by the UA under storage pressure.");
    });
}

// Album Repository
export const albumRepository = {
    async get(name: string): Promise<Album | undefined> {
        const db = await initDB();
        return db.get('albums', name);
    },

    async getAll(): Promise<Album[]> {
        const db = await initDB();
        return db.getAll('albums');
    },

    async save(album: Album): Promise<void> {
        const db = await initDB();
        await db.put('albums', album);
    },

    async delete(name: string): Promise<void> {
        const db = await initDB();
        await fileRepository.clearByAlbum(name);
        await db.delete('albums', name);
        await opfs.clearAlbum(name);
    },

    async update(name: string, updates: Partial<Album>): Promise<void> {
        const db = await initDB();
        const album = await db.get('albums', name);
        if (album) {
            await db.put('albums', { ...album, ...updates });
        }
    },

    async updateCSVData(name: string, csvData: string): Promise<void> {
        const db = await initDB();
        const album = await db.get('albums', name);
        if (album) {
            album.csvData = csvData;
            await db.put('albums', album);
        }
    },

    async updateFolderPath(name: string, folderPath: string): Promise<void> {
        const db = await initDB();
        const album = await db.get('albums', name);
        if (album) {
            album.folderPath = folderPath;
            await db.put('albums', album);
        }
    },

    async rename(oldName: string, newName: string): Promise<boolean> {
        const trimmedOld = oldName.trim();
        const trimmedNew = newName.trim();
        if (!trimmedNew || trimmedOld === trimmedNew) return false;

        const db = await initDB();
        const existingNew = await db.get('albums', trimmedNew);
        if (existingNew) {
            throw new Error(`A folder with name "${trimmedNew}" already exists.`);
        }

        const oldAlbum = await db.get('albums', trimmedOld);
        if (!oldAlbum) return false;

        // Create new album object
        const newAlbum: Album = {
            ...oldAlbum,
            name: trimmedNew,
            updated: Date.now(),
        };

        // Update stored files albumName from oldName to newName
        const files = await fileRepository.getByAlbum(trimmedOld);
        if (files.length > 0) {
            const updatedFiles = files.map(f => ({ ...f, albumName: trimmedNew }));
            await fileRepository.saveBatch(updatedFiles);
        }

        // Save new album and delete old album
        await db.put('albums', newAlbum);
        await db.delete('albums', trimmedOld);
        await opfs.renameAlbum(trimmedOld, trimmedNew);

        return true;
    },
};

// File Repository
export const fileRepository = {
    async get(id: string): Promise<StoredFile | undefined> {
        const db = await initDB();
        return db.get('files', id);
    },

    async getAll(): Promise<StoredFile[]> {
        const db = await initDB();
        return db.getAll('files');
    },

    async count(): Promise<number> {
        const db = await initDB();
        return db.count('files');
    },

    async getByAlbum(albumName: string): Promise<StoredFile[]> {
        const db = await initDB();
        return db.getAllFromIndex('files', 'by-album', albumName);
    },

    async save(file: StoredFile): Promise<void> {
        const db = await initDB();
        // Originals live in OPFS; IndexedDB keeps metadata, thumbnail, and preview only.
        // Merge with the existing record so fields not provided on every save are preserved.
        const existing = await db.get('files', file.id);
        const lightweightRecord: StoredFile = {
            ...existing,
            ...file,
            file: undefined,
            thumbnail: file.thumbnail ?? existing?.thumbnail,
        };
        await db.put('files', lightweightRecord);
    },

    async saveBatch(files: StoredFile[]): Promise<void> {
        const db = await initDB();
        const tx = db.transaction('files', 'readwrite');
        await Promise.all(files.map(file => tx.store.put({ ...file, file: undefined, thumbnail: file.thumbnail })));
        await tx.done;
    },

    async delete(id: string): Promise<void> {
        const db = await initDB();
        const record = await db.get('files', id);
        await db.delete('files', id);
        if (record) {
            await opfs.deleteOriginal(record.albumName, record.id);
        }
    },

    async clearByAlbum(albumName: string): Promise<void> {
        const db = await initDB();
        const keys = await db.getAllKeysFromIndex('files', 'by-album', albumName);
        const tx = db.transaction('files', 'readwrite');
        await Promise.all(keys.map(key => tx.store.delete(key)));
        await tx.done;
    },

    async update(id: string, updates: Partial<StoredFile>): Promise<void> {
        const db = await initDB();
        const file = await db.get('files', id);
        if (file) {
            await db.put('files', { ...file, ...updates });
        }
    },

    async cleanupBlobs(albumName: string): Promise<number> {
        const db = await initDB();
        const files = await db.getAllFromIndex('files', 'by-album', albumName);

        const tx = db.transaction('files', 'readwrite');
        for (const file of files) {
            if (file.preview?.startsWith("blob:")) {
                URL.revokeObjectURL(file.preview);
            }
            const cleanedFile: StoredFile = {
                ...file,
                file: undefined,
                preview: file.preview && !file.preview.startsWith("blob:") ? file.preview : undefined,
            };
            await tx.store.put(cleanedFile);
        }
        await tx.done;

        return files.length;
    },

    async getStorageStats(albumName: string): Promise<StorageStats> {
        const db = await initDB();
        const files = await db.getAllFromIndex('files', 'by-album', albumName);

        let thumbnailSize = 0;
        let filesWithBlobs = 0;

        for (const file of files) {
            if (file.thumbnail) {
                thumbnailSize += file.thumbnail.size;
                filesWithBlobs++;
            }
        }

        const originalSize = await opfs.getAlbumSize(albumName);
        const totalSize = thumbnailSize + originalSize;

        return {
            totalFiles: files.length,
            filesWithBlobs,
            totalSize,
            formattedSize: formatBytes(totalSize),
        };
    },
};

// Settings Repository
export const settingsRepository = {
    async getProvider(name: string): Promise<ProviderSettings | undefined> {
        const db = await initDB();
        return db.get('settings', name) as Promise<ProviderSettings | undefined>;
    },

    async getAllProviders(): Promise<ProviderSettings[]> {
        const db = await initDB();
        const all = await db.getAll('settings');
        return all.filter(s => s.name !== 'generator_defaults' && s.name !== 'api_keys_state' && s.name !== 'model_memory' && s.name !== 'ChatGPT') as ProviderSettings[];
    },

    async saveProvider(settings: ProviderSettings): Promise<void> {
        const db = await initDB();
        await db.put('settings', settings);
    },

    async saveGeneratorDefaults(settings: GeneratorSettings): Promise<void> {
        const db = await initDB();
        await db.put('settings', { name: 'generator_defaults', settings });
    },

    async getGeneratorDefaults(): Promise<GeneratorSettings | undefined> {
        const db = await initDB();
        const result = await db.get('settings', 'generator_defaults') as GeneratorDefaults | undefined;
        return result?.settings;
    },

    /** Local bookkeeping record for API keys (un-saved draft + last-sync marker). */
    async getApiKeysState(): Promise<ApiKeysLocalState | undefined> {
        const db = await initDB();
        return db.get('settings', 'api_keys_state') as Promise<ApiKeysLocalState | undefined>;
    },

    /**
     * Hold pending edits in the browser so a reload before Save does not lose them.
     * Pass undefined to clear the draft once the edits have been saved.
     */
    async setApiKeysDraft(draft: ProviderSettings[] | undefined): Promise<void> {
        const db = await initDB();
        const existing = await db.get('settings', 'api_keys_state') as ApiKeysLocalState | undefined;
        await db.put('settings', { ...existing, name: 'api_keys_state', draft });
    },

    /** Record that this browser has confirmed the account's stored keys. */
    async markApiKeysSynced(): Promise<void> {
        const db = await initDB();
        const existing = await db.get('settings', 'api_keys_state') as ApiKeysLocalState | undefined;
        await db.put('settings', { ...existing, name: 'api_keys_state', syncedAt: Date.now() });
    },

    /** Per-provider map of the model that last generated metadata successfully. */
    async getModelMemory(): Promise<Record<string, string> | undefined> {
        const db = await initDB();
        const result = await db.get('settings', 'model_memory') as ModelMemory | undefined;
        return result?.models;
    },

    async saveLastWorkingModel(provider: string, model: string): Promise<void> {
        const db = await initDB();
        const existing = await db.get('settings', 'model_memory') as ModelMemory | undefined;
        const models = { ...(existing?.models ?? {}), [provider]: model };
        await db.put('settings', { name: 'model_memory', models });
    },
};

// EXIF cache repository
// Remembers metadata read from an uploaded file so the same file is never
// parsed twice in this browser. Keyed by name + size + lastModified.
export const exifCacheRepository = {
    async get(key: string): Promise<ExifCacheEntry | undefined> {
        const db = await initDB();
        return db.get('exifCache', key);
    },

    async save(entry: ExifCacheEntry): Promise<void> {
        const db = await initDB();
        await db.put('exifCache', entry);
    },

    async delete(key: string): Promise<void> {
        const db = await initDB();
        await db.delete('exifCache', key);
    },
};

// Database operations
export const clearAllData = async (): Promise<void> => {
    const db = await initDB();
    const tx = db.transaction(['albums', 'files', 'settings', 'exifCache'], 'readwrite');
    await Promise.all([
        tx.objectStore('albums').clear(),
        tx.objectStore('files').clear(),
        tx.objectStore('settings').clear(),
        tx.objectStore('exifCache').clear(),
    ]);
    await tx.done;
    await opfs.clearAll();
};

// Backwards compatibility exports
export const saveAlbum = albumRepository.save;
export const getAlbum = albumRepository.get;
export const getAllAlbums = albumRepository.getAll;
export const deleteAlbum = albumRepository.delete;
export const updateAlbum = albumRepository.update;
export const storeCSVData = albumRepository.updateCSVData;
export const storeFolderPath = albumRepository.updateFolderPath;

export const saveFile = fileRepository.save;
export const saveFiles = fileRepository.saveBatch;
export const getAllFiles = fileRepository.getAll;
export const countFiles = fileRepository.count;
export const getAlbumFiles = fileRepository.getByAlbum;
export const cleanupFileBlobs = fileRepository.cleanupBlobs;
export const getStorageStats = fileRepository.getStorageStats;
export const updateFile = fileRepository.update;

export const saveProviderSettings = settingsRepository.saveProvider;
export const getAllProviderSettings = settingsRepository.getAllProviders;
export const getProviderSettings = settingsRepository.getProvider;
export const saveGeneratorDefaults = settingsRepository.saveGeneratorDefaults;
export const getGeneratorDefaults = settingsRepository.getGeneratorDefaults;

export const getCachedExif = exifCacheRepository.get;
export const saveCachedExif = exifCacheRepository.save;

export { initDB };
export * as opfs from './opfs';
