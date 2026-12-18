import { encodePerks } from '../logic/perks.ts';
import type { IRankingData } from './apiClient.ts';
import { ApiClient, ApiClientError } from './apiClient.ts';
import type { IUserProfile, ProfanityChecker } from './settingsStore.ts';
import {
    SettingsStore,
    validateUserName
} from './settingsStore.ts';

export interface ISessionSubmitResult
{
    isNewHighScore: boolean;
    ranking: IRankingData | null;
}

/**
 * ユーザーセッション・名前更新・引継ぎ・スコア送信を調停するサービス。
 * サーバー未接続（apiClient 未指定）時はローカルのみで動作する。
 */
export class SessionService
{
    private readonly store: SettingsStore;
    private readonly api: ApiClient | null;
    private readonly isInappropriate?: ProfanityChecker;

    constructor (
        store: SettingsStore = new SettingsStore(),
        api: ApiClient | null = null,
        isInappropriate?: ProfanityChecker
    )
    {
        this.store = store;
        this.api = api;
        this.isInappropriate = isInappropriate;
    }

    public async initSession (): Promise<IUserProfile>
    {
        const existing = this.store.loadProfile();
        if (existing)
        {
            return existing;
        }

        if (this.api)
        {
            const created = await this.api.createUser();
            this.store.saveProfile(created);
            return created;
        }

        const suffix = String(Math.floor(1000 + Math.random() * 9000));
        const localProfile: IUserProfile = {
            userId: 0,
            userName: `User${suffix}`,
            transferCode: `LOCAL${suffix}`,
            highScore: 0
        };
        this.store.saveProfile(localProfile);
        return localProfile;
    }

    public async updateUserName (rawName: string): Promise<IUserProfile>
    {
        const check = validateUserName(rawName, this.isInappropriate);
        if (!check.valid)
        {
            const code = check.reason === 'INAPPROPRIATE' ? 'INAPPROPRIATE_NAME' : 'INVALID_INPUT';
            throw new ApiClientError(code, `Invalid user name: ${check.reason ?? 'UNKNOWN'}`);
        }

        const profile = await this.initSession();
        const trimmed = rawName.trim();

        if (this.api && profile.userId > 0)
        {
            await this.api.updateUserName(profile.userId, trimmed);
        }

        const updated: IUserProfile = {
            ...profile,
            userName: trimmed
        };
        this.store.saveProfile(updated);
        return updated;
    }

    public async transferAccount (transferCode: string): Promise<IUserProfile>
    {
        const normalized = transferCode.trim();
        if (!/^[A-Za-z0-9]{8}$/.test(normalized))
        {
            throw new ApiClientError('INVALID_INPUT', 'Transfer code must be 8 alphanumeric characters');
        }

        if (!this.api)
        {
            throw new ApiClientError('SERVER_ERROR', 'API client is not configured');
        }

        const profile = await this.api.transferUser(normalized);
        this.store.saveProfile(profile);
        return profile;
    }

    public async submitRunScore (score: number, ownedPerkIds: readonly string[]): Promise<ISessionSubmitResult>
    {
        const profile = await this.initSession();
        const localNewHigh = score > profile.highScore;

        if (localNewHigh)
        {
            this.store.saveProfile({ ...profile, highScore: score });
        }

        if (this.api && profile.userId > 0)
        {
            const res = await this.api.saveScore({
                userId: profile.userId,
                score,
                acquiredPerks: encodePerks(ownedPerkIds)
            });

            if (res.isNewHighScore && score > profile.highScore)
            {
                this.store.saveProfile({ ...profile, highScore: score });
            }

            return {
                isNewHighScore: res.isNewHighScore,
                ranking: res.ranking
            };
        }

        return {
            isNewHighScore: localNewHigh,
            ranking: null
        };
    }
}
