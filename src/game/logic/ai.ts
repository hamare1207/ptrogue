import type { Color, IGameState, IMove, PieceType } from '../data/types.ts';
import { applyMove, generateLegalMoves } from './moves.ts';
import { opponentOf } from './state.ts';

const PIECE_VALUE: Record<PieceType, number> = {
    pawn: 100,
    knight: 320,
    bishop: 330,
    rook: 500,
    queen: 900,
    king: 20000
};

const MATE_SCORE = 100_000;

function centerBonus (file: number, rank: number): number
{
    const df = Math.abs(3.5 - file);
    const dr = Math.abs(3.5 - rank);
    return Math.round((7 - (df + dr)) * 4);
}

/**
 * perspective 側から見た盤面評価値を返す。
 */
export function evaluateState (state: IGameState, perspective: Color): number
{
    if (state.status === 'checkmate')
    {
        // 手番側がチェックメイトされている = 手番側の負け
        return state.turn === perspective ? -MATE_SCORE : MATE_SCORE;
    }

    if (state.status === 'stalemate' || state.status === 'draw')
    {
        return 0;
    }

    let score = 0;

    for (let rank = 0; rank < 8; rank++)
    {
        for (let file = 0; file < 8; file++)
        {
            const piece = state.board[rank][file];
            if (!piece)
            {
                continue;
            }

            const value = PIECE_VALUE[piece.type] + centerBonus(file, rank);
            score += piece.color === perspective ? value : -value;
        }
    }

    return score;
}

function scoreMoveOrder (move: IMove): number
{
    let score = 0;
    if (move.captured)
    {
        score += 10 * PIECE_VALUE[move.captured.type] - PIECE_VALUE[move.piece.type];
    }
    if (move.promotion)
    {
        score += PIECE_VALUE[move.promotion];
    }
    return score;
}

function orderMoves (moves: IMove[]): IMove[]
{
    return [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

function alphaBeta (
    state: IGameState,
    depth: number,
    alpha: number,
    beta: number,
    maximizing: boolean,
    aiColor: Color
): number
{
    if (
        depth === 0 ||
        state.status === 'checkmate' ||
        state.status === 'stalemate' ||
        state.status === 'draw'
    )
    {
        const base = evaluateState(state, aiColor);
        // 早いチェックメイトを優先する
        if (base === MATE_SCORE)
        {
            return base + depth;
        }
        if (base === -MATE_SCORE)
        {
            return base - depth;
        }
        return base;
    }

    const moves = orderMoves(generateLegalMoves(state, state.turn));
    if (moves.length === 0)
    {
        return evaluateState(state, aiColor);
    }

    if (maximizing)
    {
        let best = -Infinity;
        for (const move of moves)
        {
            const next = applyMove(state, move);
            const score = alphaBeta(next, depth - 1, alpha, beta, false, aiColor);
            if (score > best)
            {
                best = score;
            }
            if (best > alpha)
            {
                alpha = best;
            }
            if (beta <= alpha)
            {
                break;
            }
        }
        return best;
    }

    let best = Infinity;
    for (const move of moves)
    {
        const next = applyMove(state, move);
        const score = alphaBeta(next, depth - 1, alpha, beta, true, aiColor);
        if (score < best)
        {
            best = score;
        }
        if (best < beta)
        {
            beta = best;
        }
        if (beta <= alpha)
        {
            break;
        }
    }
    return best;
}

/**
 * α-β探索で現在手番側の最善手を返す。合法手が無ければ null。
 */
export function findBestMove (state: IGameState, depth: number = 2): IMove | null
{
    const aiColor = state.turn;
    const moves = orderMoves(generateLegalMoves(state, aiColor));
    if (moves.length === 0)
    {
        return null;
    }

    const searchDepth = Math.max(1, depth);
    let bestMove = moves[0];
    let bestScore = -Infinity;

    for (const move of moves)
    {
        const next = applyMove(state, move);
        const isNextMax = next.turn !== opponentOf(aiColor);
        const score = alphaBeta(next, searchDepth - 1, -Infinity, Infinity, isNextMax, aiColor);
        if (score > bestScore)
        {
            bestScore = score;
            bestMove = move;
        }
    }

    return bestMove;
}
