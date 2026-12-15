import type { IPerkDefinition, PerkTier } from '../data/perks.ts';
import {
    PERK_CATALOG,
    getPerkByCode,
    getPerkDefinition
} from '../data/perks.ts';
import type {
    Color,
    IGameState,
    IMove,
    IPiece,
    IPosition,
    PieceType
} from '../data/types.ts';
import {
    cloneState,
    getPieceAt,
    isInsideBoard,
    opponentOf,
    positionsEqual,
    setPieceAt,
    toPosition
} from './state.ts';

export function hasSidePerk (state: IGameState, color: Color, perkId: string): boolean
{
    return state.activePerks.some(
        (p) =>
            p.perkId === perkId &&
            ((p.target.kind === 'side' && p.target.color === color) || p.target.kind === 'game')
    );
}

export function isSquareBannedFor (state: IGameState, pos: IPosition, color: Color): boolean
{
    return state.activePerks.some(
        (p) =>
            p.perkId === 'forbidden-square' &&
            p.target.kind === 'square' &&
            positionsEqual(p.target.position, pos) &&
            p.data.bannedFor === color
    );
}

export function isPieceFrozen (piece: IPiece): boolean
{
    const turns = piece.data.frozenTurns;
    return typeof turns === 'number' && turns > 0;
}

function addMoveIfAbsent (moves: IMove[], candidate: IMove): void
{
    const exists = moves.some(
        (m) =>
            positionsEqual(m.from, candidate.from) &&
            positionsEqual(m.to, candidate.to) &&
            m.promotion === candidate.promotion
    );
    if (!exists)
    {
        moves.push(candidate);
    }
}

function makeSimpleMove (from: IPosition, to: IPosition, piece: IPiece, captured: IPiece | null): IMove
{
    return {
        from,
        to,
        piece: { id: piece.id, type: piece.type, color: piece.color },
        captured: captured ? { id: captured.id, type: captured.type, color: captured.color } : null,
        promotion: null,
        flags: [captured ? 'capture' : 'normal']
    };
}

/**
 * 擬似合法手に対して、発動中パークによる移動候補の追加・制限を適用する。
 */
export function modifyPseudoMovesWithPerks (
    state: IGameState,
    from: IPosition,
    piece: IPiece,
    moves: IMove[]
): IMove[]
{
    if (isPieceFrozen(piece))
    {
        return [];
    }

    if (state.activePerks.length === 0)
    {
        return moves;
    }

    const result = [...moves];
    const color = piece.color;
    const dir = color === 'white' ? 1 : -1;

    // swift-pawn: どの段からでも2マス前が空いていれば前進可能
    if (piece.type === 'pawn' && hasSidePerk(state, color, 'swift-pawn'))
    {
        const r1 = from.rank + dir;
        const r2 = from.rank + dir * 2;
        if (
            isInsideBoard(from.file, r1) &&
            isInsideBoard(from.file, r2) &&
            !state.board[r1][from.file] &&
            !state.board[r2][from.file]
        )
        {
            const promoRank = color === 'white' ? 7 : 0;
            if (r2 !== promoRank)
            {
                addMoveIfAbsent(result, {
                    from,
                    to: toPosition(from.file, r2),
                    piece: { id: piece.id, type: piece.type, color },
                    captured: null,
                    promotion: null,
                    flags: ['double-push']
                });
            }
        }
    }

    // flank-step: ポーンは空きマスへ斜め前1マスにも移動可能
    if (piece.type === 'pawn' && hasSidePerk(state, color, 'flank-step'))
    {
        const promoRank = color === 'white' ? 7 : 0;
        const nr = from.rank + dir;
        for (const df of [-1, 1])
        {
            const nf = from.file + df;
            if (isInsideBoard(nf, nr) && !state.board[nr][nf] && nr !== promoRank)
            {
                addMoveIfAbsent(result, makeSimpleMove(from, toPosition(nf, nr), piece, null));
            }
        }
    }

    // phantom-knight: ナイトは上下左右1マスにも移動可能
    if (piece.type === 'knight' && hasSidePerk(state, color, 'phantom-knight'))
    {
        for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        {
            const nf = from.file + df;
            const nr = from.rank + dr;
            if (!isInsideBoard(nf, nr))
            {
                continue;
            }
            const target = state.board[nr][nf];
            if (!target || target.color !== color)
            {
                addMoveIfAbsent(result, makeSimpleMove(from, toPosition(nf, nr), piece, target));
            }
        }
    }

    // royal-stride: キングは縦横2マス先（途中が空）にも移動可能
    if (piece.type === 'king' && hasSidePerk(state, color, 'royal-stride'))
    {
        for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        {
            const midF = from.file + df;
            const midR = from.rank + dr;
            const endF = from.file + df * 2;
            const endR = from.rank + dr * 2;
            if (
                isInsideBoard(endF, endR) &&
                !state.board[midR][midF]
            )
            {
                const target = state.board[endR][endF];
                if (!target || target.color !== color)
                {
                    addMoveIfAbsent(result, makeSimpleMove(from, toPosition(endF, endR), piece, target));
                }
            }
        }
    }

    // forbidden-square: 敵が封印したマスへは進入できない
    return result.filter((m) => !isSquareBannedFor(state, m.to, color));
}

export interface IAfterMovePerkResult
{
    grantExtraTurn: boolean;
    shieldTriggered: boolean;
}

/**
 * 手の適用直後に発動するパーク効果を nextState へ反映する。
 */
export function applyPerksAfterMove (
    nextState: IGameState,
    move: IMove,
    capturedPiece: IPiece | null
): IAfterMovePerkResult
{
    const result: IAfterMovePerkResult = {
        grantExtraTurn: false,
        shieldTriggered: false
    };

    if (nextState.activePerks.length === 0)
    {
        return result;
    }

    const attackerColor = move.piece.color;

    // iron-shield: 捕獲された非キング駒が初回の捕獲を耐え、攻撃側を元のマスへ押し戻す
    if (
        capturedPiece &&
        capturedPiece.type !== 'king' &&
        hasSidePerk(nextState, capturedPiece.color, 'iron-shield') &&
        !capturedPiece.data.shieldUsed
    )
    {
        const attacker = getPieceAt(nextState.board, move.to);
        if (attacker)
        {
            capturedPiece.data.shieldUsed = true;
            setPieceAt(nextState.board, move.to, capturedPiece);
            setPieceAt(nextState.board, move.from, attacker);
            nextState.captured.pop();
            result.shieldTriggered = true;
        }
    }

    // frost-capture: 捕獲成功時、着地マス周囲1マスの敵駒を1ターン凍結
    if (capturedPiece && !result.shieldTriggered && hasSidePerk(nextState, attackerColor, 'frost-capture'))
    {
        for (let dr = -1; dr <= 1; dr++)
        {
            for (let df = -1; df <= 1; df++)
            {
                if (df === 0 && dr === 0)
                {
                    continue;
                }
                const nf = move.to.file + df;
                const nr = move.to.rank + dr;
                if (!isInsideBoard(nf, nr))
                {
                    continue;
                }
                const adj = nextState.board[nr][nf];
                if (adj && adj.color !== attackerColor)
                {
                    adj.data.frozenTurns = 1;
                }
            }
        }
    }

    // bloodlust: 捕獲成功時に追加ターンを1回付与（連続発動は1回まで）
    if (
        capturedPiece &&
        !result.shieldTriggered &&
        hasSidePerk(nextState, attackerColor, 'bloodlust') &&
        !nextState.data.extraTurnUsed
    )
    {
        nextState.data.extraTurnUsed = true;
        result.grantExtraTurn = true;
    }

    return result;
}

/**
 * ターン終了時に endedColor 側の凍結カウントを1減らす。
 */
export function applyPerksOnTurnEnd (state: IGameState, endedColor: Color): void
{
    for (let rank = 0; rank < 8; rank++)
    {
        for (let file = 0; file < 8; file++)
        {
            const piece = state.board[rank][file];
            if (piece && piece.color === endedColor && isPieceFrozen(piece))
            {
                const current = piece.data.frozenTurns as number;
                piece.data.frozenTurns = Math.max(0, current - 1);
            }
        }
    }
}

/**
 * マス指定型パーク（forbidden-square 等）を発動した新しい状態を返す。
 */
export function activateSquarePerk (
    state: IGameState,
    perkId: string,
    ownerColor: Color,
    target: IPosition
): IGameState | null
{
    if (perkId !== 'forbidden-square')
    {
        return null;
    }

    if (getPieceAt(state.board, target) !== null)
    {
        return null;
    }

    const next = cloneState(state);
    next.activePerks.push({
        perkId,
        target: { kind: 'square', position: target },
        data: {
            bannedFor: opponentOf(ownerColor),
            owner: ownerColor
        }
    });

    return next;
}

function allowedTiersForCapture (capturedType: PieceType): readonly PerkTier[]
{
    switch (capturedType)
    {
        case 'pawn':
            return ['common', 'rare'];
        case 'knight':
        case 'bishop':
            return ['common', 'rare', 'epic'];
        case 'rook':
        case 'queen':
        case 'king':
            return ['rare', 'epic'];
    }
}

/**
 * 捕獲した駒の価値に応じて重複なしのパーク3択を抽選する。
 */
export function drawThreePerks (
    capturedType: PieceType,
    ownedPerkIds: readonly string[],
    rng: () => number = Math.random
): IPerkDefinition[]
{
    const tiers = allowedTiersForCapture(capturedType);
    const ownedSet = new Set(ownedPerkIds);

    let pool = PERK_CATALOG.filter(
        (p) => tiers.includes(p.tier) && (p.stackable || !ownedSet.has(p.id))
    );

    if (pool.length < 3)
    {
        pool = PERK_CATALOG.filter((p) => p.stackable || !ownedSet.has(p.id));
    }

    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--)
    {
        const j = Math.floor(rng() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled.slice(0, 3);
}

/**
 * パークID一覧を数値コード経由で Base64 文字列に圧縮する。
 */
export function encodePerks (perkIds: readonly string[]): string
{
    const codes: number[] = [];
    for (const id of perkIds)
    {
        const def = getPerkDefinition(id);
        if (def)
        {
            codes.push(def.code);
        }
    }

    let binary = '';
    for (const code of codes)
    {
        binary += String.fromCharCode(code);
    }
    return btoa(binary);
}

/**
 * Base64 文字列からパークID一覧へ復元する。
 */
export function decodePerks (encoded: string): string[]
{
    if (!encoded)
    {
        return [];
    }

    const binary = atob(encoded);
    const ids: string[] = [];
    for (let i = 0; i < binary.length; i++)
    {
        const def = getPerkByCode(binary.charCodeAt(i));
        if (def)
        {
            ids.push(def.id);
        }
    }
    return ids;
}
