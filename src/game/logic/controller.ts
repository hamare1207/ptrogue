import type { IPerkDefinition } from '../data/perks.ts';
import { getPerkDefinition } from '../data/perks.ts';
import type {
    Color,
    GameEvent,
    IGameState,
    IMove,
    IPosition,
    PieceType,
    PromotionType
} from '../data/types.ts';
import { findBestMove } from './ai.ts';
import { applyMove, getLegalMovesFrom } from './moves.ts';
import { activateSquarePerk, drawThreePerks } from './perks.ts';
import { createInitialState, getPieceAt, opponentOf, positionsEqual } from './state.ts';

export type GamePhase =
    | 'IDLE'
    | 'PLAYER_TURN'
    | 'PROMOTION_SELECT'
    | 'PERK_SELECT'
    | 'ACTIVE_PERK_TARGET'
    | 'AI_THINKING'
    | 'ROUND_CLEAR'
    | 'GAME_OVER';

export type MatchWinner = Color | 'draw' | null;

export interface IGameSnapshot
{
    state: IGameState;
    phase: GamePhase;
    playerColor: Color;
    round: number;
    score: number;
    rerollsLeft: number;
    ownedPerkIds: string[];
    perkChoices: IPerkDefinition[];
    pendingActivePerkId: string | null;
    activePerkIds: string[];
    selectedSquare: IPosition | null;
    legalMoves: IMove[];
    promotionChoices: PromotionType[];
    lastMove: IMove | null;
    events: GameEvent[];
    winner: MatchWinner;
}

export type SnapshotListener = (snapshot: IGameSnapshot) => void;

export interface IControllerOptions
{
    aiDepth?: number;
    aiDelayMs?: number;
    enablePerks?: boolean;
}

const CAPTURE_SCORE: Record<PieceType, number> = {
    pawn: 1,
    knight: 3,
    bishop: 3,
    rook: 5,
    queen: 7,
    king: 10
};

function buildMoveEvents (
    move: IMove,
    actuallyCaptured: boolean,
    scoreAdded: number,
    nextState: IGameState
): GameEvent[]
{
    const events: GameEvent[] = [
        { type: 'move', from: move.from, to: move.to, piece: move.piece }
    ];

    if (move.flags.includes('castle-kingside'))
    {
        events.push({ type: 'castle', side: 'kingside', color: move.piece.color });
    }
    else if (move.flags.includes('castle-queenside'))
    {
        events.push({ type: 'castle', side: 'queenside', color: move.piece.color });
    }

    if (move.captured)
    {
        if (actuallyCaptured)
        {
            events.push({
                type: 'capture',
                at: move.to,
                captured: move.captured,
                scoreAdded
            });
        }
        else
        {
            events.push({ type: 'perk-effect', perkId: 'iron-shield', at: move.to });
        }
    }

    if (move.promotion)
    {
        events.push({ type: 'promotion', at: move.to, toType: move.promotion });
    }

    if (nextState.status === 'check')
    {
        events.push({ type: 'status', kind: 'check' });
    }

    return events;
}

/**
 * ゲーム進行の司令塔（UI 非依存）。
 * 入力の受け付け可否・手番進行・パーク抽選・ラウンド進行・AI 呼び出し・イベント通知を一元管理する。
 */
export class GameController
{
    private state: IGameState;
    private phase: GamePhase = 'IDLE';
    private playerColor: Color = 'white';
    private fixedAiDepth?: number;
    private aiDelayMs: number;
    private enablePerks: boolean;

    private round = 1;
    private score = 0;
    private rerollsLeft = 3;
    private ownedPerkIds: string[] = [];
    private activeCharges: string[] = [];
    private perkChoices: IPerkDefinition[] = [];
    private lastCapturedType: PieceType = 'pawn';
    private pendingActivePerkId: string | null = null;

    private selectedSquare: IPosition | null = null;
    private legalMoves: IMove[] = [];
    private pendingPromotionMoves: IMove[] = [];
    private lastMove: IMove | null = null;
    private lastEvents: GameEvent[] = [];
    private winner: MatchWinner = null;
    private aiTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly listeners = new Set<SnapshotListener>();

    constructor (options: IControllerOptions = {})
    {
        this.state = createInitialState();
        this.fixedAiDepth = options.aiDepth;
        this.aiDelayMs = options.aiDelayMs ?? 0;
        this.enablePerks = options.enablePerks ?? true;
    }

    public subscribe (listener: SnapshotListener): () => void
    {
        this.listeners.add(listener);
        listener(this.getSnapshot());

        return () =>
        {
            this.listeners.delete(listener);
        };
    }

    public getSnapshot (): IGameSnapshot
    {
        return {
            state: this.state,
            phase: this.phase,
            playerColor: this.playerColor,
            round: this.round,
            score: this.score,
            rerollsLeft: this.rerollsLeft,
            ownedPerkIds: [...this.ownedPerkIds],
            perkChoices: [...this.perkChoices],
            pendingActivePerkId: this.pendingActivePerkId,
            activePerkIds: [...this.activeCharges],
            selectedSquare: this.selectedSquare,
            legalMoves: this.legalMoves,
            promotionChoices: this.pendingPromotionMoves
                .map((move) => move.promotion)
                .filter((promotion): promotion is PromotionType => promotion !== null),
            lastMove: this.lastMove,
            events: [...this.lastEvents],
            winner: this.winner
        };
    }

    public startRun (playerColor: Color = 'white', options?: IControllerOptions): void
    {
        this.clearAiTimer();

        if (options?.aiDepth !== undefined)
        {
            this.fixedAiDepth = options.aiDepth;
        }
        if (options?.aiDelayMs !== undefined)
        {
            this.aiDelayMs = options.aiDelayMs;
        }
        if (options?.enablePerks !== undefined)
        {
            this.enablePerks = options.enablePerks;
        }

        this.round = 1;
        this.score = 0;
        this.rerollsLeft = 3;
        this.ownedPerkIds = [];
        this.activeCharges = [];
        this.perkChoices = [];
        this.pendingActivePerkId = null;
        this.playerColor = playerColor;

        this.initBoardForCurrentRound();
    }

    public startMatch (playerColor: Color = 'white', options?: IControllerOptions): void
    {
        this.startRun(playerColor, options);
    }

    public nextRound (): void
    {
        if (this.phase !== 'ROUND_CLEAR')
        {
            return;
        }

        this.round += 1;
        this.rerollsLeft = 3;
        this.initBoardForCurrentRound();
    }

    public clickSquare (pos: IPosition): void
    {
        if (this.phase === 'ACTIVE_PERK_TARGET')
        {
            this.handleActivePerkTarget(pos);
            return;
        }

        if (this.phase !== 'PLAYER_TURN')
        {
            return;
        }

        const clickedPiece = getPieceAt(this.state.board, pos);

        if (this.selectedSquare && positionsEqual(this.selectedSquare, pos))
        {
            this.clearSelection();
            this.notify([]);
            return;
        }

        if (clickedPiece && clickedPiece.color === this.playerColor)
        {
            this.selectedSquare = pos;
            this.legalMoves = getLegalMovesFrom(this.state, pos);
            this.notify([]);
            return;
        }

        if (!this.selectedSquare)
        {
            return;
        }

        const matchingMoves = this.legalMoves.filter((m) => positionsEqual(m.to, pos));
        if (matchingMoves.length === 0)
        {
            this.clearSelection();
            this.notify([]);
            return;
        }

        if (matchingMoves.length > 1 && matchingMoves.some((m) => m.promotion !== null))
        {
            this.pendingPromotionMoves = matchingMoves;
            this.phase = 'PROMOTION_SELECT';
            this.notify([]);
            return;
        }

        this.commitPlayerMove(matchingMoves[0]);
    }

    public choosePromotion (type: PromotionType): void
    {
        if (this.phase !== 'PROMOTION_SELECT')
        {
            return;
        }

        const move = this.pendingPromotionMoves.find((m) => m.promotion === type);
        if (!move)
        {
            return;
        }

        this.pendingPromotionMoves = [];
        this.commitPlayerMove(move);
    }

    public cancelPromotion (): void
    {
        if (this.phase !== 'PROMOTION_SELECT')
        {
            return;
        }

        this.pendingPromotionMoves = [];
        this.clearSelection();
        this.phase = 'PLAYER_TURN';
        this.notify([]);
    }

    public choosePerk (perkId: string): void
    {
        if (this.phase !== 'PERK_SELECT')
        {
            return;
        }

        const def = this.perkChoices.find((p) => p.id === perkId) ?? getPerkDefinition(perkId);
        if (!def)
        {
            return;
        }

        this.ownedPerkIds.push(def.id);
        if (def.isActive)
        {
            this.activeCharges.push(def.id);
        }
        else
        {
            this.state.activePerks.push({
                perkId: def.id,
                target: { kind: 'side', color: this.playerColor },
                data: {}
            });
        }

        this.perkChoices = [];
        this.proceedAfterPlayerMove();
    }

    public rerollPerks (): void
    {
        if (this.phase !== 'PERK_SELECT' || this.rerollsLeft <= 0)
        {
            return;
        }

        this.rerollsLeft -= 1;
        this.perkChoices = drawThreePerks(this.lastCapturedType, this.ownedPerkIds);
        this.notify([]);
    }

    public skipPerk (): void
    {
        if (this.phase !== 'PERK_SELECT')
        {
            return;
        }

        this.perkChoices = [];
        this.proceedAfterPlayerMove();
    }

    public startActivePerk (perkId: string): void
    {
        if (this.phase !== 'PLAYER_TURN')
        {
            return;
        }

        const idx = this.activeCharges.indexOf(perkId);
        if (idx === -1)
        {
            return;
        }

        const def = getPerkDefinition(perkId);
        if (!def || !def.isActive)
        {
            return;
        }

        this.clearSelection();
        this.pendingActivePerkId = perkId;
        this.phase = 'ACTIVE_PERK_TARGET';
        this.notify([]);
    }

    public cancelActivePerk (): void
    {
        if (this.phase !== 'ACTIVE_PERK_TARGET')
        {
            return;
        }

        this.pendingActivePerkId = null;
        this.phase = 'PLAYER_TURN';
        this.notify([]);
    }

    public resign (): void
    {
        if (this.phase === 'IDLE' || this.phase === 'GAME_OVER')
        {
            return;
        }

        this.clearAiTimer();
        this.clearSelection();
        this.pendingPromotionMoves = [];
        this.perkChoices = [];
        this.pendingActivePerkId = null;
        this.winner = opponentOf(this.playerColor);
        this.phase = 'GAME_OVER';
        this.notify([{ type: 'status', kind: 'resign' }]);
    }

    public dispose (): void
    {
        this.clearAiTimer();
        this.listeners.clear();
    }

    private resolveAiDepth (): number
    {
        if (this.fixedAiDepth !== undefined)
        {
            return this.fixedAiDepth;
        }
        return this.round === 1 ? 2 : 3;
    }

    private initBoardForCurrentRound (): void
    {
        const nextState = createInitialState();

        for (const perkId of this.ownedPerkIds)
        {
            const def = getPerkDefinition(perkId);
            if (def && !def.isActive)
            {
                nextState.activePerks.push({
                    perkId,
                    target: { kind: 'side', color: this.playerColor },
                    data: {}
                });
            }
        }

        this.state = nextState;
        this.selectedSquare = null;
        this.legalMoves = [];
        this.pendingPromotionMoves = [];
        this.perkChoices = [];
        this.pendingActivePerkId = null;
        this.lastMove = null;
        this.winner = null;

        if (this.playerColor === 'black')
        {
            this.triggerAiTurn([]);
            return;
        }

        this.phase = 'PLAYER_TURN';
        this.notify([]);
    }

    private handleActivePerkTarget (pos: IPosition): void
    {
        if (!this.pendingActivePerkId)
        {
            this.phase = 'PLAYER_TURN';
            this.notify([]);
            return;
        }

        const updated = activateSquarePerk(this.state, this.pendingActivePerkId, this.playerColor, pos);
        if (!updated)
        {
            return;
        }

        const perkId = this.pendingActivePerkId;
        const idx = this.activeCharges.indexOf(perkId);
        if (idx !== -1)
        {
            this.activeCharges.splice(idx, 1);
        }

        this.state = updated;
        this.pendingActivePerkId = null;
        this.phase = 'PLAYER_TURN';
        this.notify([{ type: 'perk-effect', perkId, at: pos }]);
    }

    private commitPlayerMove (move: IMove): void
    {
        this.clearSelection();
        const prevCapturedCount = this.state.captured.length;
        this.state = applyMove(this.state, move);
        this.lastMove = move;

        const actuallyCaptured = this.state.captured.length > prevCapturedCount;
        const scoreAdded = actuallyCaptured && move.captured ? CAPTURE_SCORE[move.captured.type] : 0;
        if (actuallyCaptured && move.captured)
        {
            this.score += scoreAdded;
            this.lastCapturedType = move.captured.type;
        }

        const moveEvents = buildMoveEvents(move, actuallyCaptured, scoreAdded, this.state);

        if (this.checkAndHandleMatchEnd(moveEvents))
        {
            return;
        }

        if (this.enablePerks && actuallyCaptured)
        {
            const choices = drawThreePerks(this.lastCapturedType, this.ownedPerkIds);
            if (choices.length > 0)
            {
                this.perkChoices = choices;
                this.phase = 'PERK_SELECT';
                this.notify(moveEvents);
                return;
            }
        }

        this.proceedAfterPlayerMove(moveEvents);
    }

    private proceedAfterPlayerMove (pendingEvents: GameEvent[] = []): void
    {
        if (this.state.turn === this.playerColor)
        {
            this.phase = 'PLAYER_TURN';
            this.notify(pendingEvents);
            return;
        }

        this.triggerAiTurn(pendingEvents);
    }

    private triggerAiTurn (pendingEvents: GameEvent[]): void
    {
        this.phase = 'AI_THINKING';
        this.notify(pendingEvents);

        if (this.aiDelayMs > 0)
        {
            this.aiTimer = setTimeout(() =>
            {
                this.aiTimer = null;
                this.executeAiMove();
            }, this.aiDelayMs);
            return;
        }

        this.executeAiMove();
    }

    private executeAiMove (): void
    {
        if (this.phase !== 'AI_THINKING')
        {
            return;
        }

        const aiMove = findBestMove(this.state, this.resolveAiDepth());
        if (!aiMove)
        {
            this.checkAndHandleMatchEnd([]);
            return;
        }

        const prevCapturedCount = this.state.captured.length;
        this.state = applyMove(this.state, aiMove);
        this.lastMove = aiMove;

        const actuallyCaptured = this.state.captured.length > prevCapturedCount;
        const moveEvents = buildMoveEvents(aiMove, actuallyCaptured, 0, this.state);

        if (this.checkAndHandleMatchEnd(moveEvents))
        {
            return;
        }

        if (this.state.turn !== this.playerColor)
        {
            this.executeAiMove();
            return;
        }

        this.phase = 'PLAYER_TURN';
        this.notify(moveEvents);
    }

    private checkAndHandleMatchEnd (events: GameEvent[]): boolean
    {
        const status = this.state.status;

        if (status === 'checkmate')
        {
            const victor = opponentOf(this.state.turn);
            this.winner = victor;

            if (victor === this.playerColor)
            {
                this.score += 20;
                this.phase = 'ROUND_CLEAR';
                this.notify([
                    ...events,
                    { type: 'status', kind: 'checkmate' },
                    { type: 'status', kind: 'round-clear' }
                ]);
            }
            else
            {
                this.phase = 'GAME_OVER';
                this.notify([...events, { type: 'status', kind: 'checkmate' }]);
            }

            return true;
        }

        if (status === 'stalemate' || status === 'draw')
        {
            this.winner = 'draw';
            this.phase = 'GAME_OVER';
            this.notify([...events, { type: 'status', kind: status }]);
            return true;
        }

        return false;
    }

    private clearSelection (): void
    {
        this.selectedSquare = null;
        this.legalMoves = [];
    }

    private clearAiTimer (): void
    {
        if (this.aiTimer !== null)
        {
            clearTimeout(this.aiTimer);
            this.aiTimer = null;
        }
    }

    private notify (events: GameEvent[]): void
    {
        this.lastEvents = events;
        const snapshot = this.getSnapshot();
        for (const listener of this.listeners)
        {
            listener(snapshot);
        }
    }
}
