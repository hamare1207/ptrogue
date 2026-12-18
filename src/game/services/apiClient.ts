import type { IUserProfile } from './settingsStore.ts';

export type ApiErrorCode =
    | 'INVALID_INPUT'
    | 'INAPPROPRIATE_NAME'
    | 'SERVER_ERROR'
    | 'DB_ERROR'
    | 'INVALID_TRANSFER_CODE';

export class ApiClientError extends Error
{
    public readonly code: ApiErrorCode;

    constructor (code: ApiErrorCode, message: string)
    {
        super(message);
        this.name = 'ApiClientError';
        this.code = code;
    }
}

export interface IRankingEntry
{
    rank: number;
    userName: string;
    score: number;
    perks: string[];
    createdAt: string;
}

export interface IRankingData
{
    topThree: IRankingEntry[];
    myBest: IRankingEntry | null;
}

export interface IScoreSubmitRequest
{
    userId: number;
    score: number;
    acquiredPerks: string;
}

export interface IScoreSubmitResponse
{
    isNewHighScore: boolean;
    ranking: IRankingData;
}

export type FetchLike = typeof fetch;

/**
 * Cloudflare Workers API との通信クライアント。
 */
export class ApiClient
{
    private readonly baseUrl: string;
    private readonly fetchImpl: FetchLike;

    constructor (baseUrl: string = '', fetchImpl: FetchLike = fetch)
    {
        this.baseUrl = baseUrl.replace(/\/+$/, '');
        this.fetchImpl = fetchImpl;
    }

    public createUser (userName?: string): Promise<IUserProfile>
    {
        return this.request<IUserProfile>('/api/users', {
            method: 'POST',
            body: JSON.stringify({ userName })
        });
    }

    public updateUserName (userId: number, userName: string): Promise<{ ok: true }>
    {
        return this.request<{ ok: true }>(`/api/users/${userId}/name`, {
            method: 'PATCH',
            body: JSON.stringify({ userName })
        });
    }

    public transferUser (transferCode: string): Promise<IUserProfile>
    {
        return this.request<IUserProfile>('/api/users/transfer', {
            method: 'POST',
            body: JSON.stringify({ transferCode })
        });
    }

    public saveScore (payload: IScoreSubmitRequest): Promise<IScoreSubmitResponse>
    {
        return this.request<IScoreSubmitResponse>('/api/scores', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    }

    public getRanking (userId: number): Promise<IRankingData>
    {
        return this.request<IRankingData>(`/api/rankings?userId=${encodeURIComponent(userId)}`);
    }

    private async request<T> (path: string, options: RequestInit = {}): Promise<T>
    {
        let response: Response;
        try
        {
            response = await this.fetchImpl(`${this.baseUrl}${path}`, {
                ...options,
                headers: {
                    'Content-Type': 'application/json',
                    ...(options.headers ?? {})
                }
            });
        }
        catch (err)
        {
            throw new ApiClientError(
                'SERVER_ERROR',
                err instanceof Error ? err.message : 'Network request failed'
            );
        }

        if (response.ok)
        {
            return (await response.json()) as T;
        }

        let serverMessage = `HTTP ${response.status}`;
        let serverCode: ApiErrorCode | undefined;
        try
        {
            const body = (await response.json()) as { code?: ApiErrorCode; message?: string };
            if (body.code)
            {
                serverCode = body.code;
            }
            if (body.message)
            {
                serverMessage = body.message;
            }
        }
        catch
        {
            // ignore non-JSON error body
        }

        if (serverCode)
        {
            throw new ApiClientError(serverCode, serverMessage);
        }
        if (response.status === 404)
        {
            throw new ApiClientError('INVALID_TRANSFER_CODE', serverMessage);
        }
        if (response.status === 400)
        {
            throw new ApiClientError('INVALID_INPUT', serverMessage);
        }
        if (response.status === 503)
        {
            throw new ApiClientError('DB_ERROR', serverMessage);
        }
        throw new ApiClientError('SERVER_ERROR', serverMessage);
    }
}
