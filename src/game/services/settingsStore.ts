export type ColorBlindMode = 'none' | 'protanopia' | 'deuteranopia' | 'invert' | 'sepia';

export interface IUserProfile
{
    userId: number;
    userName: string;
    transferCode: string;
    highScore: number;
}

export interface IUserSettings
{
    colorBlindMode: ColorBlindMode;
    soundEnabled: boolean;
    showMoveHints: boolean;
    tutorialSeen: boolean;
}

export interface INameValidationResult
{
    valid: boolean;
    reason?: 'EMPTY' | 'TOO_LONG' | 'INVALID_CHARS' | 'INAPPROPRIATE';
}

export type ProfanityChecker = (name: string) => boolean;

export interface IStorageLike
{
    getItem (key: string): string | null;
    setItem (key: string, value: string): void;
    removeItem (key: string): void;
}

const STORAGE_KEYS = {
    profile: 'ptrogue.userProfile.v1',
    settings: 'ptrogue.userSettings.v1'
} as const;

const DEFAULT_SETTINGS: IUserSettings = {
    colorBlindMode: 'none',
    soundEnabled: true,
    showMoveHints: true,
    tutorialSeen: false
};

export function createMemoryStorage (): IStorageLike
{
    const map = new Map<string, string>();
    return {
        getItem: (key) => map.get(key) ?? null,
        setItem: (key, value) => { map.set(key, value); },
        removeItem: (key) => { map.delete(key); }
    };
}

function resolveDefaultStorage (): IStorageLike
{
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage)
    {
        return globalThis.localStorage;
    }
    return createMemoryStorage();
}

/**
 * ユーザー名の入力バリデーション（1〜16文字、制御文字・HTMLタグ文字の禁止、任意の不適切ワード検査）。
 */
export function validateUserName (
    rawName: string,
    isInappropriate?: ProfanityChecker
): INameValidationResult
{
    const trimmed = rawName.trim();
    if (trimmed.length === 0)
    {
        return { valid: false, reason: 'EMPTY' };
    }
    if (trimmed.length > 16)
    {
        return { valid: false, reason: 'TOO_LONG' };
    }
    if (/[<>'"`\\]/.test(trimmed) || /[\u0000-\u001f\u007f]/.test(trimmed))
    {
        return { valid: false, reason: 'INVALID_CHARS' };
    }
    if (isInappropriate && isInappropriate(trimmed))
    {
        return { valid: false, reason: 'INAPPROPRIATE' };
    }
    return { valid: true };
}

/**
 * LocalStorage を使った設定・ユーザー情報の永続化ストア。
 */
export class SettingsStore
{
    private readonly storage: IStorageLike;

    constructor (storage?: IStorageLike)
    {
        this.storage = storage ?? resolveDefaultStorage();
    }

    public loadSettings (): IUserSettings
    {
        const raw = this.storage.getItem(STORAGE_KEYS.settings);
        if (!raw)
        {
            return { ...DEFAULT_SETTINGS };
        }

        try
        {
            const parsed = JSON.parse(raw) as Partial<IUserSettings>;
            return {
                ...DEFAULT_SETTINGS,
                ...parsed
            };
        }
        catch
        {
            return { ...DEFAULT_SETTINGS };
        }
    }

    public saveSettings (patch: Partial<IUserSettings>): IUserSettings
    {
        const next: IUserSettings = {
            ...this.loadSettings(),
            ...patch
        };
        this.storage.setItem(STORAGE_KEYS.settings, JSON.stringify(next));
        return next;
    }

    public loadProfile (): IUserProfile | null
    {
        const raw = this.storage.getItem(STORAGE_KEYS.profile);
        if (!raw)
        {
            return null;
        }

        try
        {
            return JSON.parse(raw) as IUserProfile;
        }
        catch
        {
            return null;
        }
    }

    public saveProfile (profile: IUserProfile): void
    {
        this.storage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    }

    public clearProfile (): void
    {
        this.storage.removeItem(STORAGE_KEYS.profile);
    }
}
